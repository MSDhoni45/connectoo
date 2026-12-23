import { q } from "./db";
import { UserError } from "./errors";
/** The days and times someone likes to post. "Add to queue" takes the next one that is free. */
export type Queue = { tz: string; days: number[]; times: string[] };
const zone = (tz: unknown) => { try { return new Intl.DateTimeFormat("en", { timeZone: String(tz) }).resolvedOptions().timeZone; } catch { return "UTC"; } };
export async function getQueue(userId: string, tz = "UTC"): Promise<Queue> {
  const [u] = await q<{ queue: Queue | null }>(`SELECT queue FROM users WHERE id = $1`, [userId]);
  return u?.queue ?? { tz: zone(tz), days: [0, 1, 2, 3, 4, 5, 6], times: ["09:00", "17:00"] };
}
export async function saveQueue(userId: string, i: { tz: string; days: number[]; times: string[] }) {
  const times = [...new Set(i.times.filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort().slice(0, 12), days = [...new Set(i.days.filter((d) => d >= 0 && d <= 6))];
  if (!times.length || !days.length) throw new UserError("Choose at least one day and one time.");
  await q(`UPDATE users SET queue = $2::jsonb WHERE id = $1`, [userId, JSON.stringify({ tz: zone(i.tz), days, times })]);
}
/** What the clock on the wall says in a time zone, as if it were UTC. */
const wall = (ms: number, tz: string) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
export function slots({ tz, days, times }: Queue, from: number, count = 120) {
  const out: number[] = [], today = new Date(wall(from, tz)); today.setUTCHours(0, 0, 0, 0);
  for (let d = 0; d < 370 && out.length < count; d++) { const day = new Date(+today + d * 86400_000);
    if (days.includes(day.getUTCDay())) for (const t of times) { const [h, m] = t.split(":").map(Number), want = +day + (h * 60 + m) * 60_000;
      let at = want; for (let i = 0; i < 2; i++) at += want - wall(at, tz); // twice, for the nights the clocks change
      if (at > from + 60_000) out.push(at); } }
  return out;
}
export async function nextSlot(userId: string, tz?: string) {
  const taken = new Set((await q<{ at: Date }>(`SELECT scheduled_at AS at FROM posts WHERE user_id = $1 AND status IN ('waiting','scheduled') AND scheduled_at > now()`, [userId])).map((r) => +new Date(r.at)));
  const at = slots(await getQueue(userId, tz), Date.now()).find((s) => !taken.has(s));
  if (!at) throw new UserError("Your queue is full. Add more times on the Calendar page.");
  return new Date(at).toISOString();
}
