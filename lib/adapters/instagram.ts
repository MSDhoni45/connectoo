import { APP_URL, mockApi } from "../config";
import { signMedia } from "../crypto";
import { PublishError } from "../errors";
import { at, call } from "../http";
import type { Media } from "../media";
import { env, type Adapter } from "./types";

const API = "https://graph.instagram.com/v27.0";
const wait = (ms: number) => new Promise((r) => setTimeout(r, mockApi() ? 50 : ms));
export const instagram: Adapter = {
  id: "instagram", name: "Instagram", note: "Needs a free Business or Creator account",
  ready: () => !!(env("INSTAGRAM_CLIENT_ID") && env("INSTAGRAM_CLIENT_SECRET")),
  post: { maxText: 2200, media: "required", accepts: ["image", "video"], photos: 10 },
  auth: { picks: true,
    url: ({ state, redirect, another }) => at(`https://www.instagram.com/oauth/authorize?${new URLSearchParams({ client_id: env("INSTAGRAM_CLIENT_ID"), redirect_uri: redirect, response_type: "code", state, scope: "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_comments", ...(another ? { force_reauth: "true" } : {}) })}`),
    async exchange({ code, redirect }) {
      const r = await (await call("https://api.instagram.com/oauth/access_token", { form: { client_id: env("INSTAGRAM_CLIENT_ID"), client_secret: env("INSTAGRAM_CLIENT_SECRET"), grant_type: "authorization_code", redirect_uri: redirect, code: code.replace(/#_$/, "") } })).json();
      const short = (r.data?.[0] ?? r).access_token as string;
      const t = await (await call(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: env("INSTAGRAM_CLIENT_SECRET"), access_token: short })}`)).json();
      const me = await (await call(`${API}/me?fields=user_id,username`, { token: t.access_token })).json();
      const who = me.data?.[0] ?? me;
      return { access: t.access_token, expiresIn: t.expires_in, externalId: String(who.user_id), handle: `@${who.username}` };
    },
  },
  tokens: {
    async refresh({ access }) {
      const t = await (await call(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: access })}`)).json();
      return { access: t.access_token, expiresIn: t.expires_in };
    },
    own: true,
  },
  async publish({ text, options, files }, { token, externalId }) {
    const limit = await (await call(`${API}/${externalId}/content_publishing_limit?fields=quota_usage,config`, { token })).json();
    const l = limit.data?.[0];
    if (l?.config?.quota_total && l.quota_usage >= l.config.quota_total) throw new PublishError("Instagram's daily limit is reached. Try again tomorrow.", true);
    const file = (m: Media) => { const link = `${APP_URL}/m/${signMedia(m.id, 3600)}`; return m.mime === "image/jpeg" ? { image_url: link } : { video_url: link }; }; // Instagram collects the file from here
    const make = async (json: object) => {
      const { id } = await (await call(`${API}/${externalId}/media`, { token, json })).json();
      for (let i = 0; ; i++) {
        const { status_code } = await (await call(`${API}/${id}?fields=status_code`, { token })).json();
        if (status_code === "FINISHED") return id as string;
        if (status_code === "ERROR" || status_code === "EXPIRED") throw new PublishError("Instagram could not use that photo or video. Try a different one.", true);
        if (i >= 40) throw new PublishError("Instagram took too long to prepare the video. Please try again.", true);
        await wait(15_000);
      }
    };
    const ai = options.ai ? { is_ai_generated: true } : {}, one = files[0];
    let id: string;
    if (options.story) id = await make({ media_type: "STORIES", ...file(one), ...ai });
    else if (files.length > 1) { const kids = []; for (const f of files) kids.push(await make({ ...file(f), is_carousel_item: true })); id = await make({ media_type: "CAROUSEL", children: kids.join(","), caption: text, ...ai }); }
    else id = await make({ caption: text, ...file(one), ...(one.mime === "image/jpeg" ? {} : { media_type: "REELS" }), ...ai });
    const done = await (await call(`${API}/${externalId}/media_publish`, { token, final: true, json: { creation_id: id } })).json();
    const info = await call(`${API}/${done.id}?fields=permalink`, { token }).then((r) => r.json()).catch(() => ({})); // the post is live even if this fails
    return { url: /^https:\/\/www\.instagram\.com\//.test(info.permalink) ? info.permalink : undefined, ref: done.id };
  },
  async first(ref, message, { token }) { await call(`${API}/${ref}/comments`, { token, final: true, json: { message } }); },
  async insights({ token }) { return { followers: (await (await call(`${API}/me?fields=followers_count`, { token })).json()).followers_count }; },
  async recent({ token }) {
    const r = await (await call(`${API}/me/media?fields=id,caption,permalink,timestamp,media_type,like_count,comments_count&limit=20`, { token })).json();
    return (r.data ?? []).map((m: any) => ({ id: m.id, text: m.caption ?? "", link: m.permalink, at: m.timestamp, type: m.media_type?.toLowerCase(), likes: m.like_count, comments: m.comments_count }));
  },
  async stats(refs, { token }) { const out: Record<string, object> = {};
    for (const r of refs.slice(0, 15)) { const m = await (await call(`${API}/${r}?fields=like_count,comments_count`, { token })).json(); out[r] = { likes: m.like_count, comments: m.comments_count }; } return out; },
  async comments({ token }) {
    const r = await (await call(`${API}/me/media?${new URLSearchParams({ fields: "permalink,comments.limit(20){id,text,username,timestamp}", limit: "10" })}`, { token })).json();
    return (r.data ?? []).flatMap((m: any) => (m.comments?.data ?? []).map((c: any) => ({ id: c.id, author: c.username ? `@${c.username}` : "Someone", text: c.text, on: m.permalink, at: c.timestamp })));
  },
  async reply(id, message, { token }) { await call(`${API}/${encodeURIComponent(id)}/replies`, { token, final: true, json: { message } }); },
  async hide(id, { token }) { await call(`${API}/${encodeURIComponent(id)}?hide=true`, { method: "POST", token }); },
};
