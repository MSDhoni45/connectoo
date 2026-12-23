import { PublishError, UserError } from "../errors";
import { call } from "../http";
import { mediaBlob } from "../media";
import type { Adapter, Ctx } from "./types";

const API = "https://bsky.social/xrpc";
const session = (s: any) => { let exp = 0; try { exp = JSON.parse(Buffer.from(s.accessJwt.split(".")[1], "base64url").toString()).exp; } catch {}
  return { access: s.accessJwt as string, refresh: s.refreshJwt as string, expiresIn: exp ? Math.max(60, exp - Math.floor(Date.now() / 1000)) : 3600 }; };
const get = async (name: string, params: [string, string][], token: string) => (await call(`${API}/${name}?${new URLSearchParams(params)}`, { token })).json();
const record = async (collection: string, body: object, { token, externalId }: Ctx) =>
  (await call(`${API}/com.atproto.repo.createRecord`, { token, final: true, json: { repo: externalId, collection, record: { $type: collection, createdAt: new Date().toISOString(), ...body } } })).json();
const link = (uri: string, who: string) => `https://bsky.app/profile/${who}/post/${uri.split("/").pop()}`;

/** Bluesky does not find links by itself. It wants the place of each one, counted in bytes. */
export async function facets(text: string, token: string) {
  const out: object[] = [], add = (start: number, part: string, feature: object) => { const byteStart = Buffer.byteLength(text.slice(0, start)); out.push({ index: { byteStart, byteEnd: byteStart + Buffer.byteLength(part) }, features: [feature] }); };
  for (const m of text.matchAll(/https?:\/\/[^\s<>]+[^\s<>.,;:!?'")\]]/g)) add(m.index, m[0], { $type: "app.bsky.richtext.facet#link", uri: m[0] });
  for (const m of text.matchAll(/(?<=^|\s)#([\p{L}\p{N}_]+)/gu)) if (!/^\d+$/.test(m[1])) add(m.index, m[0], { $type: "app.bsky.richtext.facet#tag", tag: m[1] });
  for (const m of text.matchAll(/(?<=^|\s)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) {
    const did = await get("com.atproto.identity.resolveHandle", [["handle", m[1]]], token).then((r) => r.did, () => null); // an unknown name stays plain text
    if (did) add(m.index, m[0], { $type: "app.bsky.richtext.facet#mention", did });
  }
  return out;
}
/** Accepts an at:// address, or "name/post-id" from a pasted link. */
async function find(id: string, token: string) {
  let uri = id;
  if (!id.startsWith("at://")) { const [who, key] = id.split("/"); uri = `at://${who.startsWith("did:") ? who : (await get("com.atproto.identity.resolveHandle", [["handle", who]], token)).did}/app.bsky.feed.post/${key}`; }
  const post = (await get("app.bsky.feed.getPosts", [["uris", uri]], token)).posts?.[0];
  if (!post) throw new UserError("That post was not found.");
  return post;
}
async function answer(id: string, text: string, c: Ctx) {
  const p = await find(id, c.token), parent = { uri: p.uri, cid: p.cid };
  return record("app.bsky.feed.post", { text, facets: await facets(text, c.token), reply: { root: p.record.reply?.root ?? parent, parent } }, c);
}
export const bluesky: Adapter = {
  id: "bluesky", name: "Bluesky", note: "Free and open to everyone",
  ready: () => true,
  post: { maxText: 300, media: "optional", accepts: ["image"], photos: 4 },
  check(text, files) {
    if ([...new Intl.Segmenter().segment(text)].length > 300) return "That is too long for Bluesky. The limit is 300 characters.";
    return files.some((f) => f.size > 2_000_000) ? "That photo is too big for Bluesky. It can be up to 2 MB." : null;
  },
  form: { help: "Bluesky lets you make a separate password just for this. You can delete it there at any time.", open: "https://bsky.app/settings/app-passwords", openLabel: "Make an app password",
    fields: [{ key: "name", label: "Your Bluesky name", hint: "you.bsky.social" }, { key: "password", label: "App password", hint: "xxxx-xxxx-xxxx-xxxx", secret: true }],
    async connect({ name, password }) {
      if (!/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/i.test(password)) throw new UserError("Please use an app password, not your main one. It looks like xxxx-xxxx-xxxx-xxxx.");
      const s = await call(`${API}/com.atproto.server.createSession`, { json: { identifier: name.replace(/^@/, "").toLowerCase(), password } }).then((r) => r.json(), (e) => { throw e instanceof PublishError && e.rejected ? new UserError("That name or app password is not right.") : e; });
      return { ...session(s), externalId: s.did, handle: `@${s.handle}` };
    } },
  tokens: { refresh: async ({ refresh }) => session(await (await call(`${API}/com.atproto.server.refreshSession`, { method: "POST", token: refresh })).json()) },
  async publish({ text, files }, c) {
    const images = [];
    for (const f of files) images.push({ alt: "", image: (await (await call(`${API}/com.atproto.repo.uploadBlob`, { method: "POST", token: c.token, headers: { "Content-Type": f.mime }, body: await mediaBlob(f), timeout: 60_000 })).json()).blob });
    const { uri } = await record("app.bsky.feed.post", { text, facets: await facets(text, c.token), ...(images.length ? { embed: { $type: "app.bsky.embed.images", images } } : {}) }, c);
    return { url: link(uri, c.externalId), ref: uri };
  },
  first: async (ref, text, c) => { await answer(ref, text, c); },
  async comments({ token }) {
    const r = await get("app.bsky.notification.listNotifications", [["reasons", "reply"], ["reasons", "mention"], ["limit", "30"]], token);
    return r.notifications.map((n: any) => ({ id: n.uri, author: `@${n.author.handle}`, text: n.record.text ?? "", on: link(n.uri, n.author.handle), at: n.indexedAt }));
  },
  reply: async (id, text, c) => { await answer(id, text, c); },
  async describe(id, { token }) { const p = await find(id, token); return `@${p.author.handle}: ${p.record.text ?? ""}`; },
  acts: {
    like: { max: 0, async run({ id }, _, c) { const p = await find(id, c.token); await record("app.bsky.feed.like", { subject: { uri: p.uri, cid: p.cid } }, c); } },
    comment: { max: 300, async run({ id }, text, c) { return { url: link((await answer(id, text, c)).uri, c.externalId) }; } },
    share: { max: 0, async run({ id }, _, c) { const p = await find(id, c.token); await record("app.bsky.feed.repost", { subject: { uri: p.uri, cid: p.cid } }, c); } },
  },
  async insights({ token, externalId }) { return { followers: (await get("app.bsky.actor.getProfile", [["actor", externalId]], token)).followersCount }; },
  async recent({ token, externalId }) {
    const { feed } = await get("app.bsky.feed.getAuthorFeed", [["actor", externalId], ["filter", "posts_no_replies"], ["limit", "20"]], token);
    return feed.filter((f: any) => !f.reason).map(({ post: p }: any) => ({ id: p.uri, text: p.record.text ?? "", link: link(p.uri, p.author.handle), at: p.indexedAt, likes: p.likeCount, comments: p.replyCount }));
  },
  async stats(refs, { token }) {
    const { posts } = await get("app.bsky.feed.getPosts", refs.slice(0, 25).map((u) => ["uris", u]), token);
    return Object.fromEntries(posts.map((p: any) => [p.uri, { likes: p.likeCount, comments: p.replyCount, shares: (p.repostCount ?? 0) + (p.quoteCount ?? 0) }]));
  },
};
