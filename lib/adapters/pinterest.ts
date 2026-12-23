import { UserError } from "../errors";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import { env, type Adapter } from "./types";

const API = "https://api.pinterest.com/v5";
/** Each board is its own place to post. Boards share one key, which lasts 30 days, so people reconnect monthly. */
export const pinterest: Adapter = {
  id: "pinterest", name: "Pinterest", note: "Pins on your boards",
  ready: () => !!(env("PINTEREST_CLIENT_ID") && env("PINTEREST_CLIENT_SECRET")),
  post: { maxText: 500, media: "required", accepts: ["image"], photos: 5 },
  auth: {
    url: ({ state, redirect }) => at(`https://www.pinterest.com/oauth/?${new URLSearchParams({ client_id: env("PINTEREST_CLIENT_ID"), redirect_uri: redirect, response_type: "code", state, scope: "user_accounts:read,boards:read,boards:write,pins:read,pins:write" })}`),
    async exchange({ code, redirect }) {
      const t = await (await call(`${API}/oauth/token`, { headers: { Authorization: `Basic ${Buffer.from(`${env("PINTEREST_CLIENT_ID")}:${env("PINTEREST_CLIENT_SECRET")}`).toString("base64")}` }, form: { grant_type: "authorization_code", code, redirect_uri: redirect } })).json();
      const me = await (await call(`${API}/user_account`, { token: t.access_token })).json(), { items } = await (await call(`${API}/boards?page_size=25`, { token: t.access_token })).json();
      if (!items?.length) throw new UserError("Make a board on Pinterest first, then try again.");
      return items.map((b: any) => ({ access: t.access_token, expiresIn: t.expires_in, externalId: `${me.username}/${b.id}`, handle: `${b.name} (${me.username})` }));
    },
  },
  async publish({ text, files }, { token, externalId }) {
    const items = await Promise.all(files.map(async (f) => ({ content_type: "image/jpeg", data: Buffer.from(await (await mediaBlob(f)).arrayBuffer()).toString("base64") })));
    const link = /https?:\/\/[^\s<>"]+/.exec(text)?.[0];
    const pin = await (await call(`${API}/pins`, { token, final: true, timeout: 120_000, json: { board_id: externalId.split("/")[1], description: text, ...(link ? { link } : {}),
      media_source: items.length > 1 ? { source_type: "multiple_image_base64", items } : { source_type: "image_base64", ...items[0] } } })).json();
    return { url: `https://www.pinterest.com/pin/${pin.id}/`, ref: pin.id };
  },
};
