import { BRIDGE, isVia } from "./adapters/bridge";
import { bluesky } from "./adapters/bluesky";
import { calendly } from "./adapters/calendly";
import { discord } from "./adapters/discord";
import { facebook } from "./adapters/facebook";
import { pinterest } from "./adapters/pinterest";
import { tiktok } from "./adapters/tiktok";
import { youtube } from "./adapters/google";
import { instagram } from "./adapters/instagram";
import { linkedin } from "./adapters/linkedin";
import { mastodon } from "./adapters/mastodon";
import { telegram } from "./adapters/telegram";
import { threads } from "./adapters/threads";
import { x } from "./adapters/x";
import type { Adapter, Options } from "./adapters/types";
import { q } from "./db";
import type { Act } from "./links";

export type Post = {
  id: string; user_id: string; account_id: string; kind: "post" | "reply" | Act; content: string; options: Options; media_id: string | null;
  target_id: string | null; target_text: string | null; scheduled_at: Date | null; external_url: string | null; external_ref: string | null;
  status: "waiting" | "scheduled" | "publishing" | "published" | "failed" | "check" | "cancelled";
  version: number; source: string; error: string | null; published_at: Date | null; platform: string; handle: string; via: string | null;
};
const demo: Adapter = {
  id: "demo", name: "Practice account", note: "Try things out. Nothing goes on the internet.", ready: () => true,
  post: { maxText: 3000, media: "optional", accepts: ["image", "video"], photos: 10 },
  publish: async ({ id, text }) => { await q(`INSERT INTO demo_feed (post_id, content) VALUES ($1, $2)`, [id, text]); return { ref: id }; },
  comments: async () => [{ id: "practice", author: "Sam", text: "Hello! This is a practice comment.", on: "" }], reply: async () => {}, hide: async () => {},
  first: async () => {},
  acts: { like: { max: 0, run: async () => {} }, comment: { max: 1000, run: async () => {} }, share: { max: 3000, run: async () => {} } },
};
export const PLATFORMS: Adapter[] = [instagram, linkedin, facebook, youtube, threads, tiktok, x, pinterest, bluesky, mastodon, telegram, discord, calendly, demo];
/** `via` is the account's saved id. It shows whether the account goes through the platform itself or through the one key. */
export const platform = (id: string, via?: string | null) => (isVia(via) && BRIDGE[id]) || PLATFORMS.find((p) => p.id === id);
