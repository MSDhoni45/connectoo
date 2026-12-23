import { PublishError, UserError } from "../errors";
import { call } from "../http";
import { mediaBlob } from "../media";
import type { Adapter } from "./types";
const API = "https://discord.com/api/webhooks";
export const discord: Adapter = {
  id: "discord", name: "Discord", note: "A channel on your server",
  ready: () => true,
  post: { maxText: 2000, media: "optional", accepts: ["image", "video"], photos: 10 },
  form: { help: "In Discord, open your channel’s settings, then Integrations, then Webhooks. Make one and copy its link.", open: "https://discord.com/channels/@me", openLabel: "Open Discord",
    fields: [{ key: "hook", label: "Webhook link", hint: "https://discord.com/api/webhooks/…", secret: true }],
    async connect({ hook }) {
      const m = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{15,25})\/([\w-]{40,100})\/?$/.exec(hook);
      if (!m) throw new UserError("That is not a Discord webhook link. Copy it again from Discord.");
      const w = await call(`${API}/${m[1]}/${m[2]}`).then((r) => r.json(), (e) => { throw e instanceof PublishError && e.rejected ? new UserError("Discord does not know that webhook. Make a new one and try again.") : e; });
      return { access: m[2], externalId: `${w.guild_id ?? "@me"}/${w.channel_id}/${m[1]}`, handle: String(w.name ?? "Discord").slice(0, 80) };
    } },
  async publish({ text, files }, { token, externalId }) {
    const [guild, channel, id] = externalId.split("/"), json = { content: text, allowed_mentions: { parse: [] } }, url = `${API}/${id}/${token}?wait=true`; // never pings a whole server by accident
    let res: Response;
    if (files.length) { const f = new FormData(); f.set("payload_json", JSON.stringify(json)); for (const [i, x] of files.entries()) f.set(`files[${i}]`, await mediaBlob(x), x.mime === "image/jpeg" ? `photo-${i + 1}.jpg` : "video.mp4"); res = await call(url, { method: "POST", body: f, final: true, timeout: 180_000 }); }
    else res = await call(url, { json, final: true });
    return { url: `https://discord.com/channels/${guild}/${channel}/${(await res.json()).id}` };
  },
};
