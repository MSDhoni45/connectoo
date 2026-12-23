import { PublishError, UserError } from "../errors";
import { call } from "../http";
import { mediaBlob } from "../media";
import type { Adapter } from "./types";
const bot = async (token: string, method: string, body: object | FormData, final = false) =>
  (await (await call(`https://api.telegram.org/bot${token}/${method}`, body instanceof FormData ? { method: "POST", body, final, timeout: 180_000 } : { json: body, final })).json()).result;
export const telegram: Adapter = {
  id: "telegram", name: "Telegram", note: "Your channel or group",
  ready: () => true,
  post: { maxText: 4096, media: "optional", accepts: ["image", "video"], photos: 10 },
  check: (text, files) => (files.length && text.length > 1024 ? "With a photo or video, Telegram allows up to 1024 characters." : null),
  form: { help: "Ask BotFather in Telegram for a new bot. Then add that bot to your channel as an admin.", open: "https://t.me/BotFather", openLabel: "Open BotFather",
    fields: [{ key: "bot", label: "Bot token", hint: "123456:ABC-DEF…", secret: true }, { key: "chat", label: "Channel name", hint: "@yourchannel" }],
    async connect({ bot: token, chat }) {
      if (!/^\d{5,15}:[\w-]{30,60}$/.test(token)) throw new UserError("That does not look like a bot token. Copy it again from BotFather.");
      const chat_id = /^-?\d+$/.test(chat) ? chat : `@${chat.replace(/^(https:\/\/)?(t\.me\/|@)/, "")}`;
      try {
        const me = await bot(token, "getMe", {}), c = await bot(token, "getChat", { chat_id }), who = await bot(token, "getChatMember", { chat_id, user_id: me.id });
        if (!["administrator", "creator"].includes(who.status)) throw new UserError("Add your bot to the channel as an admin, then try again.");
        return { access: token, externalId: `${c.id}/${c.username ?? ""}`, handle: c.username ? `@${c.username}` : String(c.title).slice(0, 80) };
      } catch (e) { if (e instanceof PublishError && e.rejected) throw new UserError("Telegram did not find that bot or channel. Check both, and that the bot is an admin."); throw e; }
    } },
  async publish({ text, files }, { token, externalId }) {
    const [chat_id, name] = externalId.split("/");
    let r: any;
    if (!files.length) r = await bot(token, "sendMessage", { chat_id, text }, true);
    else {
      const f = new FormData(); f.set("chat_id", chat_id);
      if (files.length === 1) { const photo = files[0].mime === "image/jpeg"; if (text) f.set("caption", text); f.set(photo ? "photo" : "video", await mediaBlob(files[0]), photo ? "photo.jpg" : "video.mp4"); r = await bot(token, photo ? "sendPhoto" : "sendVideo", f, true); }
      else { f.set("media", JSON.stringify(files.map((_, i) => ({ type: "photo", media: `attach://f${i}`, ...(i ? {} : { caption: text }) })))); for (const [i, x] of files.entries()) f.set(`f${i}`, await mediaBlob(x), `${i}.jpg`); r = (await bot(token, "sendMediaGroup", f, true))[0]; }
    }
    return { url: name ? `https://t.me/${name}/${r.message_id}` : undefined };
  },
};
