import { PublishError } from "../errors";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import { env, type Adapter } from "./types";

/** LinkedIn names its versions by month and keeps each for about a year. */
const rest = () => ({ ...V2, "LinkedIn-Version": env("LINKEDIN_VERSION") || "202611" });
const V2 = { "X-Restli-Protocol-Version": "2.0.0" };
const posted = (res: Response) => { const id = res.headers.get("x-restli-id"); return id ? `https://www.linkedin.com/feed/update/${id}` : undefined; };
export const linkedin: Adapter = {
  id: "linkedin", name: "LinkedIn", note: "Your personal profile",
  ready: () => !!(env("LINKEDIN_CLIENT_ID") && env("LINKEDIN_CLIENT_SECRET")),
  post: { maxText: 3000, media: "optional", accepts: ["image"], photos: 9 },
  auth: {
    url: ({ state, redirect }) => at(`https://www.linkedin.com/oauth/v2/authorization?${new URLSearchParams({ response_type: "code", client_id: env("LINKEDIN_CLIENT_ID"), redirect_uri: redirect, state, scope: "openid profile w_member_social" })}`),
    async exchange({ code, redirect }) {
      const t = await (await call("https://www.linkedin.com/oauth/v2/accessToken", { form: { grant_type: "authorization_code", code, redirect_uri: redirect, client_id: env("LINKEDIN_CLIENT_ID"), client_secret: env("LINKEDIN_CLIENT_SECRET") } })).json();
      const me = await (await call("https://api.linkedin.com/v2/userinfo", { token: t.access_token })).json();
      return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, externalId: me.sub, handle: me.name };
    },
  },
  async publish({ text, files }, { token, externalId }) {
    const owner = `urn:li:person:${externalId}`;
    const assets: string[] = [];
    for (const media of files) {
      const { value } = await (await call("https://api.linkedin.com/v2/assets?action=registerUpload", { token, headers: V2, json: { registerUploadRequest: {
        recipes: ["urn:li:digitalmediaRecipe:feedshare-image"], owner, serviceRelationships: [{ relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" }] } } })).json();
      const url = value.uploadMechanism["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"].uploadUrl as string;
      if (!/^https:\/\/([\w-]+\.)*linkedin\.com\//.test(url)) throw new PublishError("LinkedIn gave an unexpected upload address.", true);
      await call(url, { method: "PUT", token, body: await mediaBlob(media), headers: { "Content-Type": media.mime }, timeout: 120_000 });
      assets.push(value.asset);
    }
    const res = await call("https://api.linkedin.com/v2/ugcPosts", { token, headers: V2, final: true, json: {
      author: owner, lifecycleState: "PUBLISHED",
      specificContent: { "com.linkedin.ugc.ShareContent": { shareCommentary: { text }, shareMediaCategory: assets.length ? "IMAGE" : "NONE", ...(assets.length ? { media: assets.map((media) => ({ status: "READY", media })) } : {}) } },
      visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" } } });
    return { url: posted(res), ref: res.headers.get("x-restli-id") ?? undefined };
  },
  first: async (ref, text, c) => { await linkedin.acts!.comment!.run({ id: ref, url: "" }, text, c); },
  acts: {
    like: { max: 0, async run({ id }, _, { token, externalId }) {
      await call(`https://api.linkedin.com/rest/reactions?actor=${encodeURIComponent(`urn:li:person:${externalId}`)}`, { token, headers: rest(), final: true, json: { root: id, reactionType: "LIKE" } }); } },
    comment: { max: 1250, async run({ id }, text, { token, externalId }) {
      await call(`https://api.linkedin.com/rest/socialActions/${encodeURIComponent(id)}/comments`, { token, headers: rest(), final: true, json: { actor: `urn:li:person:${externalId}`, object: id, message: { text } } }); } },
    // Shares the link in a new post, which LinkedIn documents for every app. It works for any web page.
    share: { max: 3000, async run({ url }, text, { token, externalId }) {
      return { url: posted(await call("https://api.linkedin.com/v2/ugcPosts", { token, headers: V2, final: true, json: { author: `urn:li:person:${externalId}`, lifecycleState: "PUBLISHED",
        specificContent: { "com.linkedin.ugc.ShareContent": { shareCommentary: { text }, shareMediaCategory: "ARTICLE", media: [{ status: "READY", originalUrl: url }] } },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" } } })) }; } },
  },
};
