import { APP_URL, mockApi } from "../config";
import { signMedia } from "../crypto";
import { PublishError } from "../errors";
import { at, call } from "../http";
import type { Media } from "../media";
import { env, type Adapter, type Ctx } from "./types";
const HOST = "https://graph.threads.com", API = `${HOST}/v1.0`, keys = () => ({ client_id: env("THREADS_CLIENT_ID"), client_secret: env("THREADS_CLIENT_SECRET") });
const wait = (ms: number) => new Promise((r) => setTimeout(r, mockApi() ? 50 : ms));
const file = (m: Media) => { const u = `${APP_URL}/m/${signMedia(m.id, 3600)}`; return m.mime === "image/jpeg" ? { media_type: "IMAGE", image_url: u } : { media_type: "VIDEO", video_url: u }; };
async function container(json: object, { token, externalId }: Ctx) {
  const { id } = await (await call(`${API}/${externalId}/threads`, { token, json })).json();
  for (let i = 0; ; i++) {
    const { status } = await (await call(`${API}/${id}?fields=status`, { token })).json();
    if (status === "FINISHED") return id as string;
    if (status === "ERROR" || status === "EXPIRED") throw new PublishError("Threads could not use that photo or video. Try a different one.", true);
    if (i >= 60) throw new PublishError("Threads took too long to prepare this. Please try again.", true);
    await wait(5000);
  }
}
const send = async (json: object, c: Ctx) => (await (await call(`${API}/${c.externalId}/threads_publish`, { token: c.token, final: true, json: { creation_id: await container(json, c) } })).json()).id as string;
export const threads: Adapter = {
  id: "threads", name: "Threads", note: "Short posts, photos and video",
  ready: () => !!(keys().client_id && keys().client_secret),
  post: { maxText: 500, media: "optional", accepts: ["image", "video"], photos: 10 },
  auth: {
    url: ({ state, redirect }) => at(`https://threads.com/oauth/authorize?${new URLSearchParams({ client_id: keys().client_id, redirect_uri: redirect, response_type: "code", state, scope: "threads_basic,threads_content_publish,threads_read_replies,threads_manage_replies,threads_manage_insights" })}`),
    async exchange({ code, redirect }) {
      const s = await (await call(`${HOST}/oauth/access_token`, { form: { ...keys(), code: code.replace(/#_$/, ""), grant_type: "authorization_code", redirect_uri: redirect } })).json();
      const t = await (await call(`${HOST}/access_token?${new URLSearchParams({ grant_type: "th_exchange_token", client_secret: keys().client_secret, access_token: s.access_token })}`)).json();
      const me = await (await call(`${API}/me?fields=id,username`, { token: t.access_token })).json();
      return { access: t.access_token, expiresIn: t.expires_in, externalId: String(me.id), handle: `@${me.username}` };
    },
  },
  tokens: { async refresh({ access }) { const t = await (await call(`${HOST}/refresh_access_token?${new URLSearchParams({ grant_type: "th_refresh_token", access_token: access })}`)).json(); return { access: t.access_token, expiresIn: t.expires_in }; }, own: true },
  async publish({ text, files }, c) {
    let body: object = { media_type: "TEXT", text };
    if (files.length === 1) body = { ...file(files[0]), text };
    if (files.length > 1) { const kids = []; for (const f of files) kids.push(await container({ ...file(f), is_carousel_item: true }, c)); body = { media_type: "CAROUSEL", children: kids.join(","), text }; }
    const id = await send(body, c), info = await call(`${API}/${id}?fields=permalink`, { token: c.token }).then((r) => r.json()).catch(() => ({}));
    return { ref: id, url: /^https:\/\/www\.threads\.(com|net)\//.test(info.permalink) ? info.permalink : undefined };
  },
  first: async (ref, text, c) => { await send({ media_type: "TEXT", text, reply_to_id: ref }, c); },
  async comments({ token }) {
    const mine = (await (await call(`${API}/me/threads?fields=id,permalink&limit=6`, { token })).json()).data ?? [];
    return (await Promise.all(mine.map(async (m: any) => ((await (await call(`${API}/${m.id}/replies?fields=id,text,username,timestamp`, { token })).json()).data ?? []).map((r: any) => ({ id: r.id, author: `@${r.username}`, text: r.text ?? "", on: m.permalink ?? "", at: r.timestamp }))))).flat();
  },
  reply: async (id, text, c) => { await send({ media_type: "TEXT", text, reply_to_id: id }, c); },
  async hide(id, { token }) { await call(`${API}/${encodeURIComponent(id)}/manage_reply`, { token, json: { hide: true } }); },
  async stats(refs, { token }) { const out: Record<string, object> = {};
    for (const r of refs.slice(0, 15)) { const { data } = await (await call(`${API}/${r}/insights?metric=views,likes,replies,reposts,quotes`, { token })).json(), v = Object.fromEntries((data ?? []).map((d: any) => [d.name, d.values?.[0]?.value ?? 0]));
      out[r] = { views: v.views, likes: v.likes, comments: v.replies, shares: (v.reposts ?? 0) + (v.quotes ?? 0) }; } return out; },
};
