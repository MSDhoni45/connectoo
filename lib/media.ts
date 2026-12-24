import { createReadStream, createWriteStream, openAsBlob } from "node:fs";
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { newId } from "./auth";
import { BLOB, MEDIA_DIR, MEDIA_IN_DB, mockApi, VIDEO_MB } from "./config";
import { at } from "./http";
import { goodLink, openPublic } from "./public-file";
import { q, withinLimit } from "./db";
import { msg, UserError } from "./errors";

export type Media = { id: string; user_id: string; mime: string; size: number };
const IMAGE_MAX = 8 * 1024 ** 2, VIDEO_MAX = VIDEO_MB * 1024 ** 2;
const TOO_BIG = msg("That file is too big. Videos can be up to {n} MB.", { n: VIDEO_MB });
const ID = /^med_[0-9a-f]{24}$/, key = (id: string) => `media/${id}`;
/** Ids are made by us and checked here, so a path can never leave the media folder. */
export function mediaPath(id: string) {
  if (!ID.test(id)) throw new Error("bad media id");
  return resolve(MEDIA_DIR, id);
}

/** Brings a file back from the database if the server lost its disk while asleep. */
async function localFile(id: string) {
  const path = mediaPath(id);
  if (!MEDIA_IN_DB || (await stat(path).catch(() => null))) return path;
  const [f] = await q<{ data: Uint8Array }>(`SELECT data FROM media_files WHERE id = $1`, [id]);
  if (!f) throw new UserError("The photo or video is gone. Please add it again.");
  await mkdir(MEDIA_DIR, { recursive: true });
  const part = `${path}.${newId("part")}`;
  await writeFile(part, f.data, { mode: 0o600 }); await rename(part, path);
  return path;
}
const uploadLimit = async (userId: string) => {
  if (MEDIA_IN_DB) {
    const [r] = await q<{ total: string }>(`SELECT COALESCE(sum(m.size), 0) AS total FROM media m JOIN media_files f ON f.id = m.id`);
    if (Number(r.total) > 500 * 1024 ** 2) throw new UserError("Photo and video storage is full right now. Please try later.");
  }
  if (!(await withinLimit(`media:${userId}`, BLOB ? 15 : 40, 86400)) || (BLOB && !(await withinLimit("media-all", 500, 86400)))) throw new UserError("You have uploaded a lot today. Please try tomorrow.");
};
function inspect(head: Buffer, size: number) {
  const mime = head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "image/jpeg"
    : head.toString("latin1", 4, 8) === "ftyp" ? (head.toString("latin1", 8, 10) === "qt" ? "video/quicktime" : "video/mp4") : null;
  if (!mime) throw new UserError("Please choose a photo, or an MP4 or MOV video.");
  if (mime === "image/jpeg" && size > IMAGE_MAX) throw new UserError("That photo is too big. Photos can be up to 8 MB.");
  return mime;
}

/* ---- Private Blob storage: the browser uploads straight to it, then we inspect the file before it can be used. ---- */
export const blobLimit = VIDEO_MAX;
export async function reserveBlob(userId: string, pathname: string) {
  const id = pathname.replace(/^media\//, "");
  if (pathname !== key(id) || !ID.test(id)) throw new UserError("Choose a file first.");
  await uploadLimit(userId);
  const [row] = await q(`INSERT INTO media (id, user_id, mime, size) VALUES ($1,$2,'pending',0) ON CONFLICT DO NOTHING RETURNING id`, [id, userId]);
  if (!row) throw new UserError("Choose a file first.");
}
async function blobFetch(id: string, range?: string) {
  const { head } = await import("@vercel/blob");
  const info = await head(key(id));
  return { size: info.size, res: await fetch(info.url, { headers: { Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`, ...(range ? { Range: range } : {}) } }) };
}
export async function finishBlob(userId: string, id: string) {
  const [row] = await q(`SELECT id FROM media WHERE id = $1 AND user_id = $2 AND mime = 'pending'`, [id, userId]);
  if (!row) throw new UserError("Choose a file first.");
  try {
    const { size, res } = await blobFetch(id, "bytes=0-11");
    if (!res.ok || !res.body) throw new Error("blob read failed");
    const reader = res.body.getReader(); let first = Buffer.alloc(0);
    while (first.length < 12) { const { value, done } = await reader.read(); if (done) break; first = Buffer.concat([first, value]); }
    await reader.cancel();
    const mime = inspect(first.subarray(0, 12), size);
    await q(`UPDATE media SET mime = $2, size = $3 WHERE id = $1`, [id, mime, size]);
    return { id, mime, size };
  } catch (e) { await (await import("@vercel/blob")).del(key(id)).catch(() => {}); await q(`DELETE FROM media WHERE id = $1`, [id]); throw e; }
}
export async function mediaBlob(m: Media): Promise<Blob> {
  if (!BLOB) return openAsBlob(await localFile(m.id));
  const { res } = await blobFetch(m.id);
  if (!res.ok) throw new UserError("The photo or video is gone. Please add it again.");
  return res.blob();
}

export async function saveMedia(userId: string, body: ReadableStream<Uint8Array>, counted = true) {
  if (counted) await uploadLimit(userId);
  await mkdir(MEDIA_DIR, { recursive: true });
  const id = newId("med"), path = mediaPath(id);
  let size = 0;
  const cap = new Transform({ transform(chunk, _, done) { size += chunk.length; done(size > VIDEO_MAX ? new UserError(TOO_BIG) : null, chunk); } });
  try {
    await pipeline(Readable.fromWeb(body as any), cap, createWriteStream(path, { mode: 0o600 }));
    const f = await open(path), head = Buffer.alloc(12);
    await f.read(head, 0, 12, 0); await f.close();
    // Look at the file itself. The name and type sent by the browser are not trusted.
    const mime = inspect(head, size);
    await q(`INSERT INTO media (id, user_id, mime, size) VALUES ($1,$2,$3,$4)`, [id, userId, mime, size]);
    if (MEDIA_IN_DB) await q(`INSERT INTO media_files VALUES ($1,$2)`, [id, await readFile(path)]).catch(async (e) => { await q(`DELETE FROM media WHERE id = $1`, [id]); throw e; });
    return { id, mime, size };
  } catch (e) { await rm(path, { force: true }); throw e; }
}
/** Fetches a photo or video from a web link, for AI apps, which cannot upload files here. */
export async function mediaFromLink(userId: string, url: string) {
  const bad = new UserError("That link does not lead to a photo or video we can use. Give a direct https link to a JPEG, PNG or MP4 file.");
  if (!goodLink(url)) throw bad;
  if (BLOB) throw new UserError("Please add the photo or video on the website.");
  if (!(await withinLimit(`link:${userId}`, 60, 3600))) throw new UserError("You have uploaded a lot today. Please try tomorrow.");
  let body: Readable;
  try { body = mockApi() ? Readable.fromWeb((await fetch(at(url), { redirect: "error" })).body as any) : await openPublic(url); } catch { throw bad; }
  const chunks: Buffer[] = []; let size = 0;
  try { for await (const c of body) { size += c.length; if (size > VIDEO_MAX) throw new UserError(TOO_BIG); chunks.push(c); } } catch (e) { body.destroy(); throw e instanceof UserError ? e : bad; }
  let file: Buffer = Buffer.concat(chunks);
  const png = file.subarray(1, 4).toString("latin1") === "PNG", webp = file.toString("latin1", 8, 12) === "WEBP";
  if (png || webp) try { file = await (await import("sharp")).default(file, { limitInputPixels: 40_000_000 }).rotate().flatten({ background: "#fff" }).jpeg({ quality: 90 }).toBuffer(); } catch { throw bad; }
  return saveMedia(userId, new Response(new Uint8Array(file)).body!);
}
export async function getMedia(id: string | null, userId?: string) {
  if (!id) return null;
  const [m] = await q<Media>(`SELECT * FROM media WHERE id = $1 AND mime <> 'pending' AND ($2::text IS NULL OR user_id = $2)`, [id, userId ?? null]);
  return m ? { ...m, size: Number(m.size) } : null;
}
export async function mediaResponse(m: Media, req: Request) {
  const size = BLOB ? m.size : (await stat(await localFile(m.id))).size;
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") ?? "");
  const start = r ? Number(r[1]) : 0, end = r?.[2] ? Math.min(Number(r[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const body = BLOB ? (await blobFetch(m.id, `bytes=${start}-${end}`)).res.body : (Readable.toWeb(createReadStream(mediaPath(m.id), { start, end })) as any);
  return new Response(body, { status: r ? 206 : 200, headers: {
    "Content-Type": m.mime, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes", "Cache-Control": "private, no-store",
    ...(r ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}) } });
}
/** Removes files a day after upload if unused, a week after their post is finished, and at once if the owner is gone. */
export async function cleanMedia() {
  await q(`DELETE FROM media m WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = m.user_id)
    OR (m.created_at < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM posts p WHERE (p.media_id = m.id OR p.options->'more' @> to_jsonb(m.id))
        AND (p.status NOT IN ('published','cancelled') OR p.updated_at > now() - interval '7 days')))`);
  if (BLOB) {
    const { list, del } = await import("@vercel/blob");
    const { blobs } = await list({ prefix: "media/", limit: 1000 }), rows = new Set((await q<{ id: string }>(`SELECT id FROM media`)).map((m) => key(m.id)));
    const old = blobs.filter((b) => !rows.has(b.pathname) && Date.now() - +b.uploadedAt > 3600_000).map((b) => b.pathname);
    if (old.length) await del(old);
    return;
  }
  const keep = new Set((await q<{ id: string }>(`SELECT id FROM media`)).map((m) => m.id));
  for (const f of await readdir(MEDIA_DIR).catch(() => [] as string[])) {
    if (!f.startsWith("med_") || keep.has(f)) continue;
    const p = join(MEDIA_DIR, f), s = await stat(p).catch(() => null);
    if (s && Date.now() - s.mtimeMs > 3600_000) await rm(p, { force: true }); // leave uploads in progress alone
  }
}
