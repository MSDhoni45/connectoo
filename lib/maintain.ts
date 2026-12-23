import { maintainAccounts } from "./accounts";
import { q, withinLimit } from "./db";
import { cleanMedia } from "./media";
export async function maintain() {
  if (!(await withinLimit("maintain", 1, 3600))) return;
  await maintainAccounts();
  await cleanMedia();
  for (const t of ["login_links", "login_codes", "sessions", "oauth_codes", "oauth_tokens", "oauth_states"]) await q(`DELETE FROM ${t} WHERE expires_at < now()`);
  await q(`DELETE FROM rate_limits WHERE resets_at < now()`);
}
