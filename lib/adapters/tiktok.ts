import { PublishError } from "../errors";
import { mockApi } from "../config";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import { env, type Adapter } from "./types";

const API = "https://open.tiktokapis.com/v2", CHUNK = 32 * 1024 ** 2;
const token = async (form: Record<string, string>) => {
  const t = await (await call(`${API}/oauth/token/`, { form: { client_key: env("TIKTOK_CLIENT_ID"), client_secret: env("TIKTOK_CLIENT_SECRET"), ...form } })).json();
  if (!t.access_token) throw new PublishError("Please reconnect this account.", true, true);
  return { access: t.access_token as string, refresh: t.refresh_token as string, expiresIn: t.expires_in as number, id: t.open_id as string };
};
/** Sends the video to the person's TikTok inbox. They add the words and press Post there, which is TikTok's own rule for this permission. */
export const tiktok: Adapter = {
  id: "tiktok", name: "TikTok", note: "Sends videos to your TikTok drafts",
  ready: () => !!(env("TIKTOK_CLIENT_ID") && env("TIKTOK_CLIENT_SECRET")),
  post: { maxText: 2200, media: "required", accepts: ["video"] },
  auth: { picks: true,
    url: ({ state, redirect, another }) => at(`https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({ client_key: env("TIKTOK_CLIENT_ID"), response_type: "code", scope: "user.info.basic,video.upload", redirect_uri: redirect, state, ...(another ? { disable_auto_auth: "1" } : {}) })}`),
    async exchange({ code, redirect }) {
      const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirect });
      const { data } = await (await call(`${API}/user/info/?fields=open_id,display_name`, { token: t.access })).json();
      return { ...t, externalId: data.user.open_id, handle: data.user.display_name };
    },
  },
  tokens: {
    refresh: ({ refresh }) => token({ grant_type: "refresh_token", refresh_token: refresh! }),
    async revoke({ access }) { await call(`${API}/oauth/revoke/`, { form: { client_key: env("TIKTOK_CLIENT_ID"), client_secret: env("TIKTOK_CLIENT_SECRET"), token: access } }); },
  },
  async publish({ media }, { token }) {
    const size = media!.size, count = Math.max(1, Math.floor(size / CHUNK)), chunk = count === 1 ? size : CHUNK;
    const { data } = await (await call(`${API}/post/publish/inbox/video/init/`, { token, json: { source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunk, total_chunk_count: count } } })).json();
    if (!/^https:\/\/([\w-]+\.)*tiktokapis\.com\//.test(data?.upload_url)) throw new PublishError("TikTok gave an unexpected upload address.", true);
    const video = await mediaBlob(media!);
    for (let i = 0; i < count; i++) { const from = i * chunk, to = i === count - 1 ? size : from + chunk;
      await call(data.upload_url, { method: "PUT", body: video.slice(from, to), timeout: 5 * 60_000, headers: { "Content-Type": media!.mime, "Content-Range": `bytes ${from}-${to - 1}/${size}` } }); }
    for (let i = 0; i < 60; i++) {
      const s = (await (await call(`${API}/post/publish/status/fetch/`, { token, json: { publish_id: data.publish_id } })).json()).data?.status;
      if (s === "FAILED") throw new PublishError("TikTok could not use that video. Try a different one.", true);
      if (s === "SEND_TO_USER_INBOX" || s === "PUBLISH_COMPLETE") break;
      await new Promise((r) => setTimeout(r, mockApi() ? 50 : 5000));
    }
    return { note: "Your video is in your TikTok inbox. Open TikTok to add your words and post it." };
  },
};
