import { withinLimit } from "../db";
import { PublishError } from "../errors";
import { at, call } from "../http";
import { mediaBlob } from "../media";
import { env, type Adapter } from "./types";

const basic = () => ({ Authorization: `Basic ${Buffer.from(`${env("X_CLIENT_ID")}:${env("X_CLIENT_SECRET")}`).toString("base64")}` });
const token = async (form: Record<string, string>) => {
  const t = await (await call("https://api.x.com/2/oauth2/token", { headers: basic(), form })).json();
  return { access: t.access_token as string, refresh: t.refresh_token as string | undefined, expiresIn: t.expires_in as number };
};
/** X charges the site owner for every post, so nothing is sent beyond this many a month. 0 turns X off. */
const monthly = () => Math.max(0, Math.floor(Number(env("X_MONTHLY_POSTS") || 200)) || 0);
/** Emoji and letters outside the Latin range count as two. Counting high is safe: X would refuse a longer post. */
export const xLength = (t: string) => [...t.normalize("NFC")].reduce((n, c) => { const p = c.codePointAt(0)!; return n + (p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2); }, 0);
/** X turns even a bare "example.com" into a link, and posts with links cost over ten times more. */
export const hasLink = (t: string) => /https?:\/\/|(^|[^\w@.])([a-z0-9-]+\.)+[a-z]{2,}(?![\w.])/i.test(t);

async function budget(externalId: string) {
  if (!(await withinLimit(`x-user:${externalId}`, 3, 86400))) throw new PublishError("You can post to X 3 times a day here. Please try again tomorrow.", true);
  return async () => { if (!(await withinLimit("x-month", monthly(), 30 * 86400))) throw new PublishError("This month's free posts to X are used up. Please try again later.", true); };
}
export const x: Adapter = {
  id: "x", name: "X", note: "Short posts, without links",
  ready: () => !!(env("X_CLIENT_ID") && env("X_CLIENT_SECRET")) && monthly() > 0,
  post: { maxText: 280, media: "optional", accepts: ["image"], photos: 4 },
  check(text, files) {
    if (xLength(text) > 280) return "That is too long for X. Emoji and some letters count as two.";
    if (hasLink(text)) return "Posts to X cannot include links here, because X charges much more for them.";
    if (files.some((f) => f.size > 5 * 1024 ** 2)) return "That photo is too big for X. It can be up to 5 MB.";
    return null;
  },
  auth: {
    url: ({ state, challenge, redirect }) => at(`https://x.com/i/oauth2/authorize?${new URLSearchParams({ response_type: "code", client_id: env("X_CLIENT_ID"), redirect_uri: redirect, state, code_challenge: challenge, code_challenge_method: "S256", scope: "tweet.read tweet.write users.read media offline.access" })}`),
    async exchange({ code, verifier, redirect }) {
      const t = await token({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect });
      const { data } = await (await call("https://api.x.com/2/users/me", { token: t.access })).json();
      return { ...t, externalId: data.id, handle: `@${data.username}` };
    },
  },
  tokens: {
    refresh: ({ refresh }) => token({ grant_type: "refresh_token", refresh_token: refresh! }),
    async revoke({ access, refresh }) { await call("https://api.x.com/2/oauth2/revoke", { headers: basic(), form: { token: refresh ?? access } }); },
  },
  async publish({ text, options, files }, { token, externalId }) {
    const spend = await budget(externalId);
    const ids: string[] = [];
    for (const media of files) ids.push((await (await call("https://api.x.com/2/media/upload", { token, timeout: 120_000, json: { media: Buffer.from(await (await mediaBlob(media)).arrayBuffer()).toString("base64"), media_category: "tweet_image" } })).json()).data.id);
    await spend();
    const { data } = await (await call("https://api.x.com/2/tweets", { token, final: true, json: { text, ...(ids.length ? { media: { media_ids: ids } } : {}), ...(options.ai && ids.length ? { made_with_ai: true } : {}) } })).json();
    return { url: `https://x.com/i/status/${data.id}` };
  },
  // X no longer lets apps on its normal plans like posts, quote them, or answer people who did not mention you first.
  acts: { share: { max: 0, async run({ id }, _, { token, externalId }) {
    await (await budget(externalId))();
    await call(`https://api.x.com/2/users/${externalId}/retweets`, { token, final: true, json: { tweet_id: id } }); } } },
};
