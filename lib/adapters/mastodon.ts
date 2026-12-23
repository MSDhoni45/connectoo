import { APP_NAME, APP_URL } from "../config";
import { seal, unseal } from "../crypto";
import { q } from "../db";
import { PublishError, UserError } from "../errors";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import type { Adapter, Ctx } from "./types";

/** Only well-known servers. Letting people type any address would let them point this server at private machines. */
export const SERVERS = ["mastodon.social", "mastodon.online", "mstdn.social", "mastodon.world", "mas.to", "masto.ai", "fosstodon.org", "hachyderm.io", "techhub.social", "infosec.exchange", "mastodon.art", "mamot.fr", "mastodon.uno", "mstdn.jp", "social.vivaldi.net"];
const SCOPE = "read:accounts read:statuses read:notifications read:search write:statuses write:media write:favourites";
const REDIRECT = () => `${APP_URL}/connect/mastodon/callback`;
/** Each server gives this site its own keys, once, without anyone's approval. */
async function client(server: string) {
  if (!SERVERS.includes(server)) throw new UserError("Choose your server from the list.");
  const place = `${server} ${new URL(APP_URL).host}`; // the keys only work for one address of this site
  const saved = async () => { const [r] = await q(`SELECT * FROM app_servers WHERE host = $1`, [place]); return r && { client_id: r.client_id as string, client_secret: unseal(r.secret_enc, `server:${server}`) }; };
  const old = await saved();
  if (old) return old;
  const a = await (await call(`https://${server}/api/v1/apps`, { form: { client_name: APP_NAME, redirect_uris: REDIRECT(), scopes: SCOPE, website: APP_URL } })).json();
  await q(`INSERT INTO app_servers VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [place, a.client_id, seal(a.client_secret, `server:${server}`)]);
  return (await saved())!;
}
const home = (externalId: string) => { const s = externalId.split("/")[0]; if (!SERVERS.includes(s)) throw new Error("bad server"); return `https://${s}`; };
const plain = (html: string) => html.replace(/<br\s*\/?>|<\/p>\s*<p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const say = async (c: Ctx, form: Record<string, string>, media: string[] = [], key?: string) => {
  const body = new URLSearchParams(form); for (const m of media) body.append("media_ids[]", m);
  return (await call(`${home(c.externalId)}/api/v1/statuses`, { method: "POST", token: c.token, final: true, body, headers: key ? { "Idempotency-Key": key } : {} })).json();
};
/** Asks the person's own server to look up a post by its link. */
async function find(url: string, { token, externalId }: Ctx) {
  const s = (await (await call(`${home(externalId)}/api/v2/search?${new URLSearchParams({ q: url, type: "statuses", resolve: "true", limit: "1" })}`, { token })).json()).statuses?.[0];
  if (!s) throw new UserError("That post was not found.");
  return s;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const mastodon: Adapter = {
  id: "mastodon", name: "Mastodon", note: "Free and open to everyone",
  ready: () => true, servers: SERVERS,
  post: { maxText: 500, media: "optional", accepts: ["image", "video"], photos: 4 },
  auth: { picks: true,
    async url({ state, challenge, redirect, server, another }) { const { client_id } = await client(server ?? ""); return at(`https://${server}/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id, redirect_uri: redirect, scope: SCOPE, state, code_challenge: challenge, code_challenge_method: "S256", ...(another ? { force_login: "true" } : {}) })}`); },
    async exchange({ code, verifier, redirect, server }) {
      const t = await (await call(`https://${server}/oauth/token`, { form: { ...(await client(server ?? "")), grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect } })).json();
      const me = await (await call(`https://${server}/api/v1/accounts/verify_credentials`, { token: t.access_token })).json();
      return { access: t.access_token, externalId: `${server}/${me.id}`, handle: `@${me.username}@${server}` };
    },
  },
  tokens: { async revoke({ access }, externalId) { const s = externalId.split("/")[0]; await call(`${home(externalId)}/oauth/revoke`, { form: { ...(await client(s)), token: access } }); } },
  async publish({ id, text, files }, c) {
    const media: string[] = [];
    for (const f of files) {
      const form = new FormData(); form.set("file", await mediaBlob(f), f.mime === "image/jpeg" ? "photo.jpg" : "video.mp4");
      const res = await call(`${home(c.externalId)}/api/v2/media`, { method: "POST", token: c.token, body: form, timeout: 180_000 }), m = await res.json();
      for (let i = 0, st = res.status; st !== 200; i++) {
        if (i > 60) throw new PublishError("Mastodon took too long to prepare the video. Please try again.", true);
        await wait(3000); st = (await call(`${home(c.externalId)}/api/v1/media/${m.id}`, { token: c.token })).status;
      }
      media.push(m.id);
    }
    const s = await say(c, { status: text }, media, id);
    return { url: s.url, ref: s.id };
  },
  first: async (ref, text, c) => { await say(c, { status: text, in_reply_to_id: ref }); },
  async comments({ token, externalId }) {
    const r = await (await call(`${home(externalId)}/api/v1/notifications?${new URLSearchParams([["types[]", "mention"], ["limit", "30"]])}`, { token })).json();
    return r.filter((n: any) => n.status).map((n: any) => ({ id: n.status.id, author: `@${n.account.acct}`, text: plain(n.status.content), on: n.status.url ?? "", at: n.created_at }));
  },
  /** A Mastodon reply only reaches someone if it names them. */
  async reply(id, text, c) { const s = await (await call(`${home(c.externalId)}/api/v1/statuses/${encodeURIComponent(id)}`, { token: c.token })).json(); await say(c, { status: text.includes(`@${s.account.acct}`) ? text : `@${s.account.acct} ${text}`, in_reply_to_id: id, visibility: s.visibility }); },
  async describe(url, c) { const s = await find(url, c); return `@${s.account.acct}: ${plain(s.content)}`; },
  acts: {
    like: { max: 0, async run({ url }, _, c) { const s = await find(url, c); await call(`${home(c.externalId)}/api/v1/statuses/${s.id}/favourite`, { method: "POST", token: c.token, final: true }); } },
    comment: { max: 450, async run({ url }, text, c) { const s = await find(url, c); return { url: (await say(c, { status: text.includes(`@${s.account.acct}`) ? text : `@${s.account.acct} ${text}`, in_reply_to_id: s.id })).url }; } },
    share: { max: 0, async run({ url }, _, c) { const s = await find(url, c); await call(`${home(c.externalId)}/api/v1/statuses/${s.id}/reblog`, { method: "POST", token: c.token, final: true }); } },
  },
  async insights({ token, externalId }) { return { followers: (await (await call(`${home(externalId)}/api/v1/accounts/verify_credentials`, { token })).json()).followers_count }; },
  async recent({ token, externalId }) {
    const r = await (await call(`${home(externalId)}/api/v1/accounts/${encodeURIComponent(externalId.split("/")[1])}/statuses?exclude_reblogs=true&exclude_replies=true&limit=20`, { token })).json();
    return r.map((s: any) => ({ id: s.id, text: plain(s.content), link: s.url ?? undefined, at: s.created_at, likes: s.favourites_count, comments: s.replies_count }));
  },
  async stats(refs, c) { const out: Record<string, object> = {};
    for (const r of refs.slice(0, 20)) { const s = await (await call(`${home(c.externalId)}/api/v1/statuses/${r}`, { token: c.token })).json(); out[r] = { likes: s.favourites_count, comments: s.replies_count, shares: s.reblogs_count }; } return out; },
};
