import { getMedia, mediaBlob, saveMedia, type Media } from "./media";
import { BLOB } from "./config";
import { q, withinLimit } from "./db";
import { UserError } from "./errors";

/** Shapes every platform accepts, Instagram included. */
export const SHAPES = { square: [1080, 1080], tall: [1080, 1350], wide: [1200, 630] } as const;
export type Shape = keyof typeof SHAPES;
/** How many photos go in each row. */
const ROWS: Record<number, number[]> = { 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 4, 3] };
export function layout(n: number, shape: Shape, border: boolean) {
  const [W, H] = SHAPES[shape], gap = border ? 16 : 0;
  const rows = shape === "tall" && n === 2 ? [1, 1] : shape === "tall" && n === 6 ? [2, 2, 2] : shape === "wide" && n === 3 ? [3] : ROWS[n];
  // Cut each row and column from the edges, so rounding never leaves a thin line.
  const cut = (total: number, parts: number, i: number) => { const room = total - gap * (parts + 1), a = Math.round((room * i) / parts), b = Math.round((room * (i + 1)) / parts); return [a + gap * (i + 1), b - a]; };
  return { W, H, cells: rows.flatMap((k, r) => Array.from({ length: k }, (_, c) => { const [top, height] = cut(H, rows.length, r), [left, width] = cut(W, k, c); return { left, top, width, height }; })) };
}
let line: Promise<unknown> = Promise.resolve();
/** Joins 2 to 10 of a person's photos into one picture. The first photo goes top left. `old` is the collage this one replaces. */
export async function makeCollage(userId: string, ids: string[], shape: Shape = "square", border = true, old?: string) {
  if (BLOB) throw new UserError("Collages are not available on this site.");
  if (!Object.hasOwn(SHAPES, shape)) shape = "square";
  const files: Media[] = [];
  if (ids.length >= 2 && ids.length <= 10) for (const id of ids) { const m = await getMedia(id, userId); if (!m) throw new UserError("That photo or video was not found."); files.push(m); }
  if (!files.length || files.some((m) => !m.mime.startsWith("image/"))) throw new UserError("Choose 2 to 10 photos for a collage.");
  if (!(await withinLimit(`collage:${userId}`, 150, 86400))) throw new UserError("You have uploaded a lot today. Please try tomorrow.");
  // One at a time, because the server is small.
  const job = line.then(async () => {
    const sharp = (await import("sharp")).default, { W, H, cells } = layout(files.length, shape, border), parts = [];
    for (const [i, m] of files.entries()) { const { left, top, width, height } = cells[i];
      parts.push({ left, top, input: await sharp(Buffer.from(await (await mediaBlob(m)).arrayBuffer()), { limitInputPixels: 60_000_000 }).rotate().resize(width, height, { fit: "cover", position: "attention" }).flatten({ background: "#fff" }).toBuffer() }); }
    return sharp({ create: { width: W, height: H, channels: 3, background: "#fff" } }).composite(parts).jpeg({ quality: 90 }).toBuffer();
  });
  line = job.catch(() => {});
  let picture: Buffer;
  try { picture = await job; } catch (e) { if (e instanceof UserError) throw e; throw new UserError("That photo could not be opened."); }
  const made = await saveMedia(userId, new Response(new Uint8Array(picture)).body!, false);
  if (old && !ids.includes(old)) await q(`DELETE FROM media m WHERE id = $1 AND user_id = $2 AND NOT EXISTS (SELECT 1 FROM posts p WHERE p.media_id = m.id OR p.options->'more' @> to_jsonb(m.id))`, [old, userId]);
  return made;
}
