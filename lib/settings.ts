import { timingSafeEqual } from "node:crypto";
import { settings } from "./config";
import { seal, unseal } from "./crypto";
import { q, withinLimit } from "./db";
import { UserError } from "./errors";
import { createHash } from "node:crypto";

/** Everything the owner can change on the setup page. Values are encrypted in the database. */
export const FIELDS = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "YOUTUBE_ENABLED", "LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET", "INSTAGRAM_CLIENT_ID", "INSTAGRAM_CLIENT_SECRET", "FACEBOOK_CLIENT_ID", "FACEBOOK_CLIENT_SECRET", "PINTEREST_CLIENT_ID", "PINTEREST_CLIENT_SECRET", "TIKTOK_CLIENT_ID", "TIKTOK_CLIENT_SECRET", "THREADS_CLIENT_ID", "THREADS_CLIENT_SECRET", "CALENDLY_CLIENT_ID", "CALENDLY_CLIENT_SECRET",
  "UPLOADPOST_API_KEY", "UPLOADPOST_FOR", "X_CLIENT_ID", "X_CLIENT_SECRET", "X_MONTHLY_POSTS", "BREVO_API_KEY", "RESEND_API_KEY", "EMAIL_FROM", "LEGAL_NAME", "CONTACT_EMAIL", "POSTING_PAUSED", "KEEP_AWAKE", "INSTAGRAM_OPEN", "FACEBOOK_OPEN", "THREADS_OPEN", "YOUTUBE_OPEN", "TIKTOK_OPEN", "PINTEREST_OPEN"];
/** Other copies of the server notice a change within 15 seconds. */
export async function loadSettings(force = false) {
  if (!force && Date.now() - settings.at < 15_000) return;
  const rows = await q<{ key: string; value_enc: string }>(`SELECT * FROM settings`);
  settings.values = Object.fromEntries(rows.map((r) => [r.key, unseal(r.value_enc, `setting:${r.key}`)]));
  settings.at = Date.now();
}
export async function saveSettings(values: Record<string, string>, clear = false) {
  for (const [k, v] of Object.entries(values)) {
    if (clear) await q(`DELETE FROM settings WHERE key = $1`, [k]);
    else if (v) await q(`INSERT INTO settings VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value_enc = excluded.value_enc`, [k, seal(v.slice(0, 1000), `setting:${k}`)]);
  }
  await loadSettings(true);
}
export const hasOwner = async () => (await q(`SELECT 1 FROM users WHERE is_owner`)).length > 0;
const sha = (v: string) => createHash("sha256").update(v).digest();
export async function claimOwner(userId: string, code: string) {
  if (!(await withinLimit("owner-code", 20, 3600))) throw new UserError("Too many tries. Please wait an hour.");
  const right = process.env.SETUP_CODE;
  if (!right || (await hasOwner()) || !timingSafeEqual(sha(code.trim()), sha(right))) throw new UserError("That code is not right, or it was already used.");
  await q(`UPDATE users SET is_owner = true WHERE id = $1`, [userId]);
}
