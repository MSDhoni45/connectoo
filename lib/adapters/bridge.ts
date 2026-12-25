import { AsyncLocalStorage } from "node:async_hooks";
import { APP_URL, mockApi } from "../config";
import { signMedia } from "../crypto";
import { msg, PublishError } from "../errors";
import { call } from "../http";
import type { Media } from "../media";
import { instagram } from "./instagram";
import { linkedin } from "./linkedin";
import { facebook } from "./facebook";
import { youtube } from "./google";
import { threads } from "./threads";
import { x } from "./x";
import { pinterest } from "./pinterest";
import { env, type Adapter, type Comment, type Ctx } from "./types";

/** Upload-Post already has approved apps on these platforms. The owner's one key connects them all, until a platform has its own keys.
 * Anyone else can add the key of their own Upload-Post account, which is then used for their accounts and nothing else. */
const API = "https://api.upload-post.com/api";
export const bridgeOn = () => !!env("UPLOADPOST_API_KEY");
export const bridgeForAll = () => bridgeOn() && env("UPLOADPOST_FOR") === "everyone";
const ring = new AsyncLocalStorage<string>();
/** Everything inside fn uses this person's own key. An empty key means the site's key. */
export const withKey = <T>(key: string, fn: () => T) => ring.run(key, fn);
export async function up(path: string, init: Parameters<typeof call>[1] = {}) {
  const own = ring.getStore(), key = own || env("UPLOADPOST_API_KEY");
  if (!key) throw new PublishError("This connection is not working right now. The owner of this site needs to check it.", true);
  try { return await (await call(`${API}${path}`, { ...init, headers: { ...init.headers, Authorization: `Apikey ${key}` } })).json(); }
  // A refused key is the owner's to fix. It says nothing about the person's own account.
  catch (e) { if (e instanceof PublishError && e.reconnect) throw new PublishError(own ? "Your Upload-Post key is not working. Remove it on the Accounts page and add it again." : "This connection is not working right now. The owner of this site needs to check it.", true); throw e; }
}
type Social = { username?: string; handle?: string; display_name?: string; reauth_required?: boolean };
export type Profile = { username: string; blocked?: boolean; social_accounts?: Record<string, Social | "" | null> };
export const profiles = async () => { const r = await up("/uploadposts/users"); return { limit: Number(r.limit) || 0, plan: String(r.plan ?? ""), list: (r.profiles ?? []) as Profile[] }; };
export const linked = (p: Profile, id: string) => { const s = p.social_accounts?.[id]; return s && typeof s === "object" && !s.reauth_required ? s : null; };
export async function usage() {
  const r = await up("/uploadposts/me"), u = r.api_usage ?? {};
  return { plan: String(r.plan ?? ""), unlimited: !!u.unlimited, used: Number(u.used ?? u.count ?? 0), limit: Number(u.limit ?? 0), left: u.unlimited ? Infinity : Number(u.remaining ?? 1), resets: String(u.resets_at ?? "").slice(0, 10) };
}
/** An account made this way is remembered as up:profile, or up:profile/page for a Page or a board. With the person's own key it starts with up:: */
export const viaId = (profile: string, sub = "", own = false) => `up:${own ? ":" : ""}${encodeURIComponent(profile)}${sub ? `/${encodeURIComponent(sub)}` : ""}`;
export const isVia = (externalId?: string | null) => !!externalId?.startsWith("up:");
export const viaOf = (externalId: string) => { const own = externalId.startsWith("up::"), [user, sub = ""] = externalId.slice(own ? 4 : 3).split("/").map(decodeURIComponent); return { user, sub, own }; };

const wait = (ms: number) => new Promise((r) => setTimeout(r, mockApi() ? 50 : ms)), UNSURE = "We could not confirm this went out. Check the account before posting again.";
const query = (v: Record<string, string>) => new URLSearchParams(Object.entries(v).filter(([, x]) => x));
const link = (m: Media) => `${APP_URL}/m/${signMedia(m.id, 3600)}`, web = (u: unknown) => (typeof u === "string" && /^https:\/\/[^\s"<>]+$/.test(u) ? u : undefined);
async function send(id: string, user: string, files: Media[], fields: Record<string, string>) {
  const plan = await usage(), full = new PublishError(msg("The posts included for this month are used up. They start again on {date}.", { date: plan.resets }), true);
  if (plan.left <= 0) throw full;
  const form = new FormData(), video = files.length === 1 && files[0].mime !== "image/jpeg";
  for (const [k, v] of Object.entries({ user, "platform[]": id, async_upload: "true", ...fields })) if (v) form.append(k, v);
  if (video) form.append("video", link(files[0])); else for (const f of files) form.append("photos[]", link(f)); // it collects the files from here
  const r = await up(video ? "/upload" : files.length ? "/upload_photos" : "/upload_text", { method: "POST", body: form, final: true, timeout: 120_000 });
  let done: any = r.results?.[id];
  for (let i = 0; !done && r.request_id && i < 150; i++) {
    await wait(i < 10 ? 3000 : 6000);
    const s = await up(`/uploadposts/status?${query({ request_id: r.request_id })}`).catch(() => null);
    done = (Array.isArray(s?.results) ? s.results : []).find((x: any) => x.platform === id);
    if (!done && ["failed", "retryable", "rejected", "expired", "withdrawn"].includes(s?.status)) done = { success: false };
    else if (!done && ["completed", "pending_approval", "draft"].includes(s?.status)) break;
  }
  if (!done || (!done.success && /unknown|timeout|timed_out/i.test(done.error_code ?? ""))) throw new PublishError(UNSURE, false);
  if (!done.success) {
    if (done.error_code === "monthly_limit_reached") throw full;
    const s = (await profiles().catch(() => null))?.list.find((p) => p.username === user)?.social_accounts?.[id];
    if (s && s.reauth_required) throw new PublishError("Please reconnect this account.", true, true);
    throw new PublishError("The platform did not accept this. Check the text, photo or video and your account permissions.", true);
  }
  const ref = done.platform_post_id ?? done.post_id;
  return { url: web(done.post_url) ?? web(done.url), ref: ref ? String(ref) : undefined };
}
const recent = async (id: string, c: Ctx, limit: number) => {
  const { user, sub } = viaOf(c.externalId);
  const r = await up(`/uploadposts/media?${query({ platform: id, user, limit: String(limit), ...(id === "linkedin" ? { page_urn: sub || "me" } : {}) })}`);
  // Someone can run several Pages; Facebook post ids start with the Page they are on.
  return ((r.media ?? []) as any[]).filter((m) => id !== "facebook" || !String(m.id).includes("_") || String(m.id).startsWith(`${sub}_`))
    .map((m) => ({ id: String(m.id), text: String(m.caption ?? ""), link: web(m.permalink), at: m.timestamp as string | undefined, type: String(m.media_type ?? "").toLowerCase() }));
};
const say = (c: any): Omit<Comment, "on"> => { const s = c.snippet?.topLevelComment?.snippet ?? c.snippet, who = c.username ?? c.user?.username;
  return { id: String(c.id), author: who ? `@${who}` : c.from?.name ?? s?.authorDisplayName ?? c.author?.name ?? "Someone", text: String(c.text ?? c.message ?? s?.textDisplay ?? ""), at: c.timestamp ?? c.created_time ?? s?.publishedAt }; };
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : undefined), yes = (v: unknown) => (v ? "true" : "");
const short = (t: string) => { const l = t.trim().split("\n")[0]; return l.length > 95 ? `${l.slice(0, 94)}…` : l; };

const make = (own: Adapter, more: { inbox?: boolean; hides?: boolean; first?: boolean; note?: string; post?: Adapter["post"]; acts?: Adapter["acts"] }, fields: (text: string, o: any, files: Media[], sub: string) => Record<string, string>): Adapter => {
  const { inbox, hides, first, ...extra } = more, id = own.id;
  return { id, name: own.name, note: own.note, post: own.post, check: own.check, ready: () => true, ...extra,
    async publish({ text, options, files }, c) { const { user, sub } = viaOf(c.externalId);
      return send(id, user, files, { title: text, is_ai_generated: yes(options.ai), first_comment: first && !options.story ? options.first ?? "" : "", ...fields(text, options, files, sub) }); },
    ...(first ? { first: async () => {} } : {}), // sent together with the post
    async stats(refs, c) {
      const out: Record<string, object> = {}, { user } = viaOf(c.externalId);
      for (const ref of refs.slice(0, 15)) {
        const m = await up(`/uploadposts/post-analytics?${query({ platform_post_id: ref, platform: id, user })}`).then((r) => r.platforms?.[id]?.post_metrics, () => null);
        if (m) out[ref] = { likes: num(m.likes), comments: num(m.comments), shares: num(m.shares), views: num(m.views) ?? num(m.impressions) };
      }
      return out;
    },
    recent: (c) => recent(id, c, 20),
    async insights(c) {
      const { user, sub } = viaOf(c.externalId);
      if (id === "linkedin" && !sub) return null; // LinkedIn shares these numbers for company pages only
      const m = (await up(`/analytics/${encodeURIComponent(user)}?${query({ platforms: id, ...(id === "facebook" ? { page_id: sub } : id === "linkedin" ? { page_urn: sub } : {}) })}`))[id];
      return m && m.success !== false ? { followers: num(m.followers), reach: num(m.reach), views: num(m.views) ?? num(m.impressions), likes: num(m.likes), comments: num(m.comments), shares: num(m.shares), saves: num(m.saves) } : null;
    },
    ...(inbox ? {
      async comments(c: Ctx) {
        const { user } = viaOf(c.externalId), posts = await recent(id, c, 8);
        return (await Promise.all(posts.map(async (p) => ((await up(`/uploadposts/comments?${query({ platform: id, user, post_id: p.id, limit: "20" })}`).catch(() => ({}))).comments ?? []).map((x: any) => ({ ...say(x), on: p.link ?? "" }))))).flat();
      },
      async reply(comment_id: string, message: string, c: Ctx) { await up("/uploadposts/comments/create", { final: true, json: { platform: id, user: viaOf(c.externalId).user, comment_id, message } }); },
    } : {}),
    ...(hides ? { async hide(comment_id: string, c: Ctx) { await up("/uploadposts/comments/action", { json: { platform: id, user: viaOf(c.externalId).user, comment_id, action: "hide" } }); } } : {}),
  };
};
/** Picks the key by the account itself, so one person's accounts can never be reached with somebody else's. */
function keyed(a: Adapter): Adapter {
  const wrap = (fn: any) => fn && ((...args: any[]) => { const c = args.at(-1) as Ctx, { own } = viaOf(c.externalId);
    if (own && !c.token) throw new PublishError("Please reconnect this account.", true, true);
    return withKey(own ? c.token : "", () => fn(...args)); });
  const out: any = { ...a };
  for (const k of ["publish", "stats", "recent", "insights", "comments", "reply", "hide"]) if (out[k]) out[k] = wrap(out[k]);
  if (a.acts?.comment) out.acts = { ...a.acts, comment: { ...a.acts.comment, run: wrap(a.acts.comment.run) } };
  return out;
}
const all = { inbox: true, hides: true, first: true }, isVideo = (f: Media[]) => f.length === 1 && f[0].mime !== "image/jpeg";
export const BRIDGE: Record<string, Adapter> = Object.fromEntries([
  make(instagram, all, (_, o, f) => ({ media_type: o.story ? "STORIES" : isVideo(f) ? "REELS" : "IMAGE" })),
  make(linkedin, { first: true, note: "Your profile and company pages", post: { ...linkedin.post!, accepts: ["image", "video"] } }, (text, _, f, sub) => ({ target_linkedin_page_id: sub || "personal", ...(isVideo(f) ? { title: short(text), description: text } : {}) })),
  make(facebook, all, (text, _, f, sub) => ({ facebook_page_id: sub, ...(isVideo(f) ? { facebook_media_type: "VIDEO", title: short(text), facebook_description: text } : {}) })),
  make(youtube, { ...all, acts: { comment: { max: 1000, async run({ id }, message, c) { await up("/uploadposts/comments/create", { final: true, json: { platform: "youtube", user: viaOf(c.externalId).user, post_id: id, message } }); } } } },
    (text, o) => ({ title: o.title ?? "", youtube_description: text || " ", privacyStatus: o.visibility ?? "private", selfDeclaredMadeForKids: String(!!o.kids), containsSyntheticMedia: String(!!o.ai) })),
  make(threads, all, () => ({})),
  make(x, { post: { ...x.post!, accepts: ["image", "video"] } }, () => ({})),
  make(pinterest, {}, (text, _, __, sub) => ({ title: short(text) || "Pin", pinterest_description: text, pinterest_board_id: sub, pinterest_link: /https?:\/\/[^\s<>"]+/.exec(text)?.[0] ?? "" })),
].map((a) => [a.id, keyed(a)]));
