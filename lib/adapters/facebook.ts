import { APP_URL } from "../config";
import { signMedia } from "../crypto";
import { UserError } from "../errors";
import { at, call } from "../http";
import type { Media } from "../media";
import { env, type Adapter } from "./types";

const API = "https://graph.facebook.com/v27.0";
const file = (m: Media) => `${APP_URL}/m/${signMedia(m.id, 3600)}`; // Facebook collects the file from here
/** Pages only. Facebook does not let any app post to a personal profile. */
export const facebook: Adapter = {
  id: "facebook", name: "Facebook", note: "Pages you manage",
  ready: () => !!(env("FACEBOOK_CLIENT_ID") && env("FACEBOOK_CLIENT_SECRET")),
  post: { maxText: 5000, media: "optional", accepts: ["image", "video"], photos: 10 },
  auth: {
    url: ({ state, redirect }) => at(`https://www.facebook.com/v27.0/dialog/oauth?${new URLSearchParams({ client_id: env("FACEBOOK_CLIENT_ID"), redirect_uri: redirect, response_type: "code", state, scope: "pages_show_list,pages_read_engagement,pages_read_user_content,pages_manage_posts,pages_manage_engagement" })}`),
    /** One sign-in connects every Page the person ticks. */
    async exchange({ code, redirect }) {
      const id = { client_id: env("FACEBOOK_CLIENT_ID"), client_secret: env("FACEBOOK_CLIENT_SECRET") }, get = async (q: Record<string, string>) => (await call(`${API}/oauth/access_token?${new URLSearchParams({ ...id, ...q })}`)).json();
      const short = await get({ redirect_uri: redirect, code }), long = await get({ grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
      const { data } = await (await call(`${API}/me/accounts?fields=id,name,access_token&limit=100`, { token: long.access_token })).json();
      if (!data?.length) throw new UserError("No Facebook Page was shared. Make a Page or tick one when Facebook asks, then try again.");
      return data.map((p: any) => ({ access: p.access_token, externalId: p.id, handle: p.name })); // Page keys do not run out
    },
  },
  async publish({ text, files }, { token, externalId }) {
    const send = async (path: string, json: object, final = true) => (await call(`${path.startsWith("https:") ? path : `${API}/${externalId}/${path}`}`, { token, final, json, timeout: 120_000 })).json();
    let r: any;
    if (!files.length) { const link = /https?:\/\/[^\s<>"]+/.exec(text)?.[0]; r = await send("feed", { message: text, ...(link ? { link } : {}) }); }
    else if (!files[0].mime.startsWith("image/")) r = await send(`https://graph-video.facebook.com/v27.0/${externalId}/videos`, { file_url: file(files[0]), description: text });
    else if (files.length === 1) r = await send("photos", { url: file(files[0]), caption: text });
    else { const attached_media = []; for (const f of files) attached_media.push({ media_fbid: (await send("photos", { url: file(f), published: false }, false)).id }); r = await send("feed", { message: text, attached_media }); }
    const ref = String(r.post_id ?? r.id);
    return { url: `https://www.facebook.com/${ref}`, ref };
  },
  async first(ref, message, { token }) { await call(`${API}/${ref}/comments`, { token, final: true, json: { message } }); },
  async stats(refs, { token }) { const out: Record<string, object> = {};
    for (const r of refs.slice(0, 15)) { const p = await (await call(`${API}/${r}?fields=shares,likes.limit(0).summary(true),comments.limit(0).summary(true)`, { token })).json(); out[r] = { likes: p.likes?.summary?.total_count ?? 0, comments: p.comments?.summary?.total_count ?? 0, shares: p.shares?.count ?? 0 }; } return out; },
  async comments({ token, externalId }) {
    const r = await (await call(`${API}/${externalId}/feed?${new URLSearchParams({ fields: "permalink_url,comments.limit(20){id,message,from,created_time}", limit: "10" })}`, { token })).json();
    return (r.data ?? []).flatMap((p: any) => (p.comments?.data ?? []).filter((c: any) => c.message && c.from?.id !== externalId).map((c: any) => ({ id: c.id, author: c.from?.name ?? "Someone", text: c.message, on: p.permalink_url ?? "", at: c.created_time })));
  },
  async reply(id, message, { token }) { await call(`${API}/${encodeURIComponent(id)}/comments`, { token, final: true, json: { message } }); },
  async hide(id, { token }) { await call(`${API}/${encodeURIComponent(id)}`, { token, json: { is_hidden: true } }); },
};
