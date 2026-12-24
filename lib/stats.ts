import { listAccounts, using } from "./accounts";
import type { Stats } from "./adapters/types";
import { q } from "./db";
import { platform } from "./platforms";
export type Result = { id: string; account_id: string; platform: string; handle: string; via: string | null; content: string; external_url: string | null; external_ref: string; published_at: Date; media_id: string | null; stats: Stats | null; stats_at: Date | null };
/** Reads likes and comments for recent posts, at most once an hour, so visits do not use up platform limits. */
export async function results(userId: string) {
  const load = async () => (await q<Result>(`SELECT p.id, p.account_id, a.platform, a.handle, a.external_id AS via, p.content, p.external_url, p.external_ref, p.published_at, p.media_id, p.stats, p.stats_at FROM posts p JOIN accounts a ON a.id = p.account_id
    WHERE p.user_id = $1 AND p.kind = 'post' AND p.status = 'published' AND p.external_ref IS NOT NULL AND p.published_at > now() - interval '90 days' ORDER BY p.published_at DESC LIMIT 100`, [userId])).filter((r) => platform(r.platform, r.via)?.stats);
  const rows = await load(), old = rows.filter((r) => !r.stats_at || Date.now() - +new Date(r.stats_at) > 3600_000), byAccount = new Map<string, Result[]>();
  for (const r of old) byAccount.set(r.account_id, [...(byAccount.get(r.account_id) ?? []), r]);
  let failed = false;
  await Promise.all([...byAccount].map(async ([id, list]) => {
    const read = platform(list[0].platform, list[0].via)?.stats; if (!read) return;
    const some = list.slice(0, 15);
    try { const got = await using(userId, id, (c) => read(some.map((r) => r.external_ref), c)) as Record<string, Stats>;
      for (const r of some) await q(`UPDATE posts SET stats = COALESCE($2::jsonb, stats), stats_at = now() WHERE id = $1`, [r.id, got[r.external_ref] ? JSON.stringify(got[r.external_ref]) : null]);
    } catch { failed = true; }
  }));
  return { rows: old.length ? await load() : rows, failed };
}
export const score = (s: Stats | null) => (s?.likes ?? 0) + (s?.comments ?? 0) * 2 + (s?.shares ?? 0) * 3;

/** Followers, reach and views for each account, read at most once an hour. */
export async function accountInsights(userId: string) {
  return Promise.all((await listAccounts(userId)).filter((a) => !a.reconnect && platform(a.platform, a.external_id)?.insights).map(async (a) => {
    if (a.insights_at && Date.now() - +new Date(a.insights_at) < 3600_000) return a;
    try { a.insights = (await using(userId, a.id, (c) => platform(a.platform, a.external_id)!.insights!(c))) ?? null; } catch {}
    await q(`UPDATE accounts SET insights = $2::jsonb, insights_at = now() WHERE id = $1`, [a.id, a.insights ? JSON.stringify(a.insights) : null]);
    return a;
  }));
}
