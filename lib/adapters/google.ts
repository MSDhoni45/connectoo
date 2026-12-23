import { PublishError, UserError } from "../errors";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import { env, type Adapter } from "./types";

const SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
const API = "https://www.googleapis.com/youtube/v3";
export const googleReady = () => !!(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET"));
const client = () => ({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET") });
const authUrl = (scope: string, a: { state: string; challenge: string; redirect: string }, extra: Record<string, string>) =>
  at(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), redirect_uri: a.redirect, response_type: "code", scope, state: a.state, code_challenge: a.challenge, code_challenge_method: "S256", ...extra })}`);
const exchangeCode = async (a: { code: string; verifier: string; redirect: string }) =>
  (await call("https://oauth2.googleapis.com/token", { form: { ...client(), grant_type: "authorization_code", code: a.code, code_verifier: a.verifier, redirect_uri: a.redirect } })).json();

/** "Sign in with Google". Asks only for the email address. */
export const googleLogin = {
  url: (a: { state: string; challenge: string; redirect: string }) => authUrl("openid email", a, { prompt: "select_account" }),
  async email(a: { code: string; verifier: string; redirect: string }) {
    const t = await exchangeCode(a);
    const me = await (await call("https://openidconnect.googleapis.com/v1/userinfo", { token: t.access_token })).json();
    if (!me.email || me.email_verified !== true) throw new UserError("Google has not confirmed that email address.");
    return String(me.email).toLowerCase();
  },
};

export const youtube: Adapter = {
  id: "youtube", name: "YouTube", note: "Your channel",
  ready: () => googleReady() && env("YOUTUBE_ENABLED") === "true",
  post: { maxText: 5000, media: "required", accepts: ["video"], video: true },
  auth: { picks: true,
    url: (a) => authUrl(SCOPE, a, { access_type: "offline", prompt: "select_account consent" }),
    async exchange(a) {
      const t = await exchangeCode(a);
      if (!String(t.scope).split(" ").includes(SCOPE)) throw new UserError("Please tick the YouTube box when Google asks, then try again.");
      const ch = await (await call(`${API}/channels?part=snippet&mine=true`, { token: t.access_token })).json();
      if (!ch.items?.[0]) throw new UserError("That Google account has no YouTube channel. Create one on YouTube, then try again.");
      return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, externalId: ch.items[0].id, handle: ch.items[0].snippet.title };
    },
  },
  tokens: {
    async refresh({ refresh }) {
      const t = await (await call("https://oauth2.googleapis.com/token", { form: { ...client(), grant_type: "refresh_token", refresh_token: refresh! } })).json();
      return { access: t.access_token, refresh: t.refresh_token ?? refresh, expiresIn: t.expires_in };
    },
    async revoke({ access, refresh }) { await call("https://oauth2.googleapis.com/revoke", { form: { token: refresh ?? access } }); },
    shared: true,
  },
  async publish({ text, options, media }, { token }) {
    const start = await call("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet%2Cstatus", { token,
      headers: { "X-Upload-Content-Length": String(media!.size), "X-Upload-Content-Type": media!.mime },
      json: { snippet: { title: options.title, description: text, categoryId: "22" },
        status: { privacyStatus: options.visibility ?? "private", selfDeclaredMadeForKids: !!options.kids, containsSyntheticMedia: !!options.ai } } });
    const session = start.headers.get("location") ?? "";
    if (!/^https:\/\/([\w-]+\.)*googleapis\.com\//.test(session)) throw new PublishError("YouTube gave an unexpected upload address.", true);
    const v = await (await call(session, { method: "PUT", token, final: true, timeout: 11 * 60_000, body: await mediaBlob(media!), headers: { "Content-Type": media!.mime } })).json();
    return { url: `https://www.youtube.com/watch?v=${v.id}`, ref: v.id };
  },
  first: async (ref, text, c) => { await youtube.acts!.comment!.run({ id: ref, url: "" }, text, c); },
  async stats(refs, { token }) {
    const r = await (await call(`${API}/videos?${new URLSearchParams({ part: "statistics", id: refs.slice(0, 50).join(",") })}`, { token })).json();
    return Object.fromEntries((r.items ?? []).map((v: any) => [v.id, { views: Number(v.statistics.viewCount ?? 0), likes: Number(v.statistics.likeCount ?? 0), comments: Number(v.statistics.commentCount ?? 0) }]));
  },
  async comments({ token, externalId }) {
    const r = await (await call(`${API}/commentThreads?${new URLSearchParams({ part: "snippet", allThreadsRelatedToChannelId: externalId, order: "time", maxResults: "30", textFormat: "plainText" })}`, { token })).json();
    return (r.items ?? []).map((i: any) => { const c = i.snippet.topLevelComment;
      return { id: c.id, author: c.snippet.authorDisplayName, text: c.snippet.textDisplay, on: `https://www.youtube.com/watch?v=${i.snippet.videoId}`, at: c.snippet.publishedAt }; });
  },
  async reply(parentId, textOriginal, { token }) { await call(`${API}/comments?part=snippet`, { token, final: true, json: { snippet: { parentId, textOriginal } } }); },
  async hide(id, { token }) { await call(`${API}/comments/setModerationStatus?${new URLSearchParams({ id, moderationStatus: "rejected" })}`, { method: "POST", token }); },
  async describe(id, { token }) {
    const v = (await (await call(`${API}/videos?${new URLSearchParams({ part: "snippet", id })}`, { token })).json()).items?.[0];
    if (!v) throw new UserError("That video was not found.");
    return `${v.snippet.title} (${v.snippet.channelTitle})`;
  },
  acts: {
    like: { max: 0, async run({ id }, _, { token }) { await call(`${API}/videos/rate?${new URLSearchParams({ id, rating: "like" })}`, { method: "POST", token, final: true }); } },
    comment: { max: 1000, async run({ id }, textOriginal, { token }) { await call(`${API}/commentThreads?part=snippet`, { token, final: true, json: { snippet: { videoId: id, topLevelComment: { snippet: { textOriginal } } } } }); } },
  },
};
