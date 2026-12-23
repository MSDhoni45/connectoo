import { nextDue } from "./alarm";
import { env } from "./config";
import { withinLimit } from "./db";
import { loadSettings } from "./settings";
/**
 * Free hosts put a site to sleep after 15 quiet minutes, and a sleeping site cannot send a scheduled post.
 * So while a post is due within two days, the site visits itself every 10 minutes. This uses the host's free hours,
 * which other sites on the same account share, so it stops at 300 hours in 30 days. The owner can change it.
 */
export async function stayAwake() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (!url) return;
  await loadSettings();
  const mode = env("KEEP_AWAKE") || "posts", at = nextDue();
  if (mode === "never" || (mode === "posts" && !(at && at < Date.now() + 48 * 3600_000 && (await withinLimit("awake", 1800, 30 * 86400))))) return;
  await fetch(`${url}/api/ping`, { signal: AbortSignal.timeout(20_000) });
}
