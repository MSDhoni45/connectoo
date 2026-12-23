import { PublishError } from "../errors";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import { env, type Adapter } from "./types";

const V2 = { "X-Restli-Protocol-Version": "2.0.0" };
export const linkedin: Adapter = {
  id: "linkedin", name: "LinkedIn", note: "Your personal profile",
  ready: () => !!(env("LINKEDIN_CLIENT_ID") && env("LINKEDIN_CLIENT_SECRET")),
  post: { maxText: 3000, media: "optional", accepts: ["image"] },
  auth: {
    url: ({ state, redirect }) => at(`https://www.linkedin.com/oauth/v2/authorization?${new URLSearchParams({ response_type: "code", client_id: env("LINKEDIN_CLIENT_ID"), redirect_uri: redirect, state, scope: "openid profile w_member_social" })}`),
    async exchange({ code, redirect }) {
      const t = await (await call("https://www.linkedin.com/oauth/v2/accessToken", { form: { grant_type: "authorization_code", code, redirect_uri: redirect, client_id: env("LINKEDIN_CLIENT_ID"), client_secret: env("LINKEDIN_CLIENT_SECRET") } })).json();
      const me = await (await call("https://api.linkedin.com/v2/userinfo", { token: t.access_token })).json();
      return { access: t.access_token, refresh: t.refresh_token, expiresIn: t.expires_in, externalId: me.sub, handle: me.name };
    },
  },
  async publish({ text, media }, { token, externalId }) {
    const owner = `urn:li:person:${externalId}`;
    let asset: string | undefined;
    if (media) {
      const { value } = await (await call("https://api.linkedin.com/v2/assets?action=registerUpload", { token, headers: V2, json: { registerUploadRequest: {
        recipes: ["urn:li:digitalmediaRecipe:feedshare-image"], owner, serviceRelationships: [{ relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" }] } } })).json();
      const url = value.uploadMechanism["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"].uploadUrl as string;
      if (!/^https:\/\/([\w-]+\.)*linkedin\.com\//.test(url)) throw new PublishError("LinkedIn gave an unexpected upload address.", true);
      await call(url, { method: "PUT", token, body: await mediaBlob(media), headers: { "Content-Type": media.mime }, timeout: 120_000 });
      asset = value.asset;
    }
    const res = await call("https://api.linkedin.com/v2/ugcPosts", { token, headers: V2, final: true, json: {
      author: owner, lifecycleState: "PUBLISHED",
      specificContent: { "com.linkedin.ugc.ShareContent": { shareCommentary: { text }, shareMediaCategory: asset ? "IMAGE" : "NONE", ...(asset ? { media: [{ status: "READY", media: asset }] } : {}) } },
      visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" } } });
    const id = res.headers.get("x-restli-id");
    return { url: id ? `https://www.linkedin.com/feed/update/${id}` : undefined };
  },
};
