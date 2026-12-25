import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { hash, newId, safeNext, secret } from "./auth";
import { APP_URL } from "./config";
import { seal, unseal } from "./crypto";
import { q } from "./db";
import { msg, PublishError, UserError } from "./errors";
import { platform } from "./platforms";
import { isVia, viaOf } from "./adapters/bridge";
import { ownKey, release, releaseAll } from "./bridge";
import type { Ctx, Insights, Tokens } from "./adapters/types";

export type Account = { id: string; user_id: string; platform: string; handle: string; reconnect: boolean; expires_at: Date | null; external_id: string | null; access_enc: string | null; refresh_enc: string | null; insights: Insights | null; insights_at: Date | null };
export const listAccounts = (userId: string) => q<Account>(`SELECT * FROM accounts WHERE user_id = $1 ORDER BY created_at`, [userId]);

/* ---- The trip to a platform's own permission page and back ---- */
const COOKIE = APP_URL.startsWith("https://") ? "__Host-connect" : "connect";
export async function beginOAuth(purpose: string, userId: string | null, next = "/app", server: string | null = null) {
  const state = secret(), verifier = secret();
  await q(`DELETE FROM oauth_states WHERE expires_at < now()`);
  await q(`INSERT INTO oauth_states (hash, purpose, user_id, verifier, next, expires_at, server) VALUES ($1,$2,$3,$4,$5, now() + interval '10 minutes', $6)`, [hash(state), purpose, userId, verifier, safeNext(next), server]);
  (await cookies()).set(COOKIE, state, { httpOnly: true, secure: APP_URL.startsWith("https://"), sameSite: "lax", path: "/", maxAge: 600 });
  return { state, challenge: createHash("sha256").update(verifier).digest("base64url") };
}
/** The answer must come back to the same browser, for the same purpose, once. */
export async function finishOAuth(purpose: string, state: string | null, userId: string | null) {
  const jar = await cookies(), mine = jar.get(COOKIE)?.value;
  jar.delete(COOKIE);
  if (!state || mine !== state) return null;
  const [s] = await q<{ verifier: string; next: string; user_id: string | null; server: string | null }>(`DELETE FROM oauth_states WHERE hash = $1 AND purpose = $2 AND expires_at > now() RETURNING *`, [hash(state), purpose]);
  return s && s.user_id === userId ? s : null;
}
export const callbackUrl = (id: string) => `${APP_URL}/connect/${id}/callback`;

const expiry = (t: Tokens) => (t.expiresIn ? new Date(Date.now() + t.expiresIn * 1000).toISOString() : null);
/** Nobody needs more than this, and it keeps one person from filling the site. */
export const MAX_PER_PLATFORM = 10, MAX_ACCOUNTS = 40;
type Found = Tokens & { externalId: string; handle: string };
/** One sign-in can bring several accounts, such as every Facebook Page someone runs. Known ones are refreshed, new ones added. */
export async function saveAccount(userId: string, platformId: string, found: Found | Found[]) {
  const mine = await listAccounts(userId), same = mine.filter((a) => a.platform === platformId), name = platform(platformId)?.name ?? "";
  let room = Math.min(MAX_PER_PLATFORM - same.length, MAX_ACCOUNTS - mine.length), saved = 0;
  for (const t of [found].flat()) {
    const old = same.find((a) => a.external_id === t.externalId);
    if (!old && room-- <= 0) continue;
    const id = old?.id ?? newId("acc");
    await q(`INSERT INTO accounts (id, user_id, platform, handle, external_id, access_enc, refresh_enc, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (id) DO UPDATE SET handle = excluded.handle, access_enc = excluded.access_enc, refresh_enc = excluded.refresh_enc,
        expires_at = excluded.expires_at, reconnect = false, checked_at = now(), locked_until = NULL`,
      [id, userId, platformId, t.handle, t.externalId, seal(t.access, id), t.refresh ? seal(t.refresh, id) : null, expiry(t)]);
    saved++;
  }
  if (!saved) throw new UserError(msg("You have the most {p} accounts allowed here. Disconnect one first.", { p: name }));
}
export async function connectDemo(userId: string) {
  await q(`INSERT INTO accounts (id, user_id, platform, handle) VALUES ($1, $2, 'demo', '@practice') ON CONFLICT DO NOTHING`, [newId("acc"), userId]);
}
const tokens = (a: Account) => ({ access: unseal(a.access_enc!, a.id), refresh: a.refresh_enc ? unseal(a.refresh_enc, a.id) : undefined });
/** Permission was withdrawn, so forget the keys straight away. */
export const markReconnect = (id: string) => q(`UPDATE accounts SET reconnect = true, access_enc = NULL, refresh_enc = NULL, checked_at = now(), locked_until = NULL WHERE id = $1`, [id]);

async function refreshAccount(a: Account): Promise<string> {
  // Some platforms accept a refresh key only once, so only one refresh may run at a time.
  const [lock] = await q<Account>(`UPDATE accounts SET locked_until = now() + interval '60 seconds' WHERE id = $1 AND (locked_until IS NULL OR locked_until < now()) RETURNING *`, [a.id]);
  if (!lock) {
    await new Promise((r) => setTimeout(r, 1500));
    const [now] = await q<Account>(`SELECT * FROM accounts WHERE id = $1`, [a.id]);
    if (now?.access_enc && now.access_enc !== a.access_enc) return tokens(now).access;
    throw new PublishError("This account is busy. Please try again in a minute.", true);
  }
  if (lock.access_enc !== a.access_enc && lock.access_enc) { await q(`UPDATE accounts SET locked_until = NULL WHERE id = $1`, [a.id]); return tokens(lock).access; }
  try {
    const t = await platform(a.platform, a.external_id)!.tokens!.refresh!(tokens(lock));
    await q(`UPDATE accounts SET access_enc = $2, refresh_enc = $3, expires_at = $4, checked_at = now(), locked_until = NULL WHERE id = $1`,
      [a.id, seal(t.access, a.id), t.refresh ? seal(t.refresh, a.id) : null, expiry(t)]);
    return t.access;
  } catch (e) {
    await q(`UPDATE accounts SET locked_until = NULL WHERE id = $1`, [a.id]);
    if (e instanceof PublishError && e.rejected) { await markReconnect(a.id); throw new PublishError("Please reconnect this account.", true, true); }
    throw e;
  }
}
const canRefresh = (a: Account) => !!platform(a.platform, a.external_id)?.tokens?.refresh && (!!platform(a.platform, a.external_id)!.tokens!.own || !!a.refresh_enc);

export async function context(userId: string, accountId: string): Promise<Ctx & { account: Account }> {
  const [a] = await q<Account>(`SELECT * FROM accounts WHERE id = $1 AND user_id = $2`, [accountId, userId]);
  if (!a) throw new UserError("Connect an account first.");
  if (a.platform === "demo") return { token: "", externalId: "", account: a };
  const left = a.expires_at ? +new Date(a.expires_at) - Date.now() : Infinity;
  if (a.reconnect || !a.access_enc) throw new PublishError("Please reconnect this account.", true, true);
  if (isVia(a.external_id) && viaOf(a.external_id!).own) { const key = await ownKey(userId); if (!key) throw new PublishError("Please reconnect this account.", true, true); return { token: key, externalId: a.external_id!, account: a }; }
  let token: string;
  if (left < 5 * 60_000 && canRefresh(a) && !(platform(a.platform, a.external_id)!.tokens!.own && left <= 0)) token = await refreshAccount(a);
  else if (left <= 0) { await markReconnect(a.id); throw new PublishError("Please reconnect this account.", true, true); }
  else token = tokens(a).access;
  return { token, externalId: a.external_id!, account: a };
}
/** Runs a platform call, and asks the person to reconnect if the platform no longer accepts us. */
export async function using<T>(userId: string, accountId: string, fn: (c: Ctx & { account: Account }) => Promise<T>) {
  const c = await context(userId, accountId);
  try { return await fn(c); } catch (e) { if (e instanceof PublishError && e.reconnect) await markReconnect(accountId); throw e; }
}
async function revoke(a: Account) {
  try { if (isVia(a.external_id)) await release(a); else if (a.access_enc) await platform(a.platform, a.external_id)?.tokens?.revoke?.(tokens(a), a.external_id ?? ""); } catch { console.error("revoke failed", a.platform); }
}
export async function disconnect(userId: string, accountId: string) {
  const [a] = await q<Account>(`SELECT * FROM accounts WHERE id = $1 AND user_id = $2`, [accountId, userId]);
  if (!a) return;
  // Google cancels everything a person allowed at once, so wait until their last channel here is disconnected.
  const shared = platform(a.platform, a.external_id)?.tokens?.shared && (await listAccounts(userId)).some((x) => x.id !== a.id && x.platform === a.platform && !x.reconnect);
  if (!shared) await revoke(a);
  await q(`DELETE FROM accounts WHERE id = $1`, [a.id]);
}
export async function deleteUser(userId: string) {
  await Promise.all((await listAccounts(userId)).map(revoke));
  await releaseAll(userId);
  await q(`DELETE FROM users WHERE id = $1`, [userId]);
}
/** Keeps long-lived keys fresh, and notices within a week if someone withdrew permission. */
export async function maintainAccounts() {
  const due = await q<Account>(`SELECT * FROM accounts WHERE platform <> 'demo' AND NOT reconnect AND checked_at < now() - interval '7 days' LIMIT 50`);
  for (const a of due) if (canRefresh(a)) await refreshAccount(a).catch(() => {});
}
