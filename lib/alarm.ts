import { BLOB } from "./config";
import { q } from "./db";
/**
 * Remembers when the next post is due, so the database is only woken when there is work.
 * Checking it all day would use up a free database plan. As a safety net it is also opened every 30 minutes.
 * An always-on server keeps the time in memory. On Vercel, where nothing stays in memory, it is a small file.
 */
const FILE = "state/next.txt", SWEEP = 30 * 60_000;
const memory = ((globalThis as unknown as { __alarm?: { next: number; checked: number; set: number } }).__alarm ??= { next: 0, checked: 0, set: 0 });
export const nextDue = () => memory.next;
export async function setAlarm() {
  const mine = ++memory.set;
  const [r] = await q<{ at: Date | null }>(`SELECT min(scheduled_at) AS at FROM posts WHERE status = 'scheduled'`);
  const at = r.at ? +new Date(r.at) : 0;
  if (!BLOB) { if (mine === memory.set) memory.next = at; return; } // a newer check knows better
  const { put } = await import("@vercel/blob");
  await put(FILE, String(at), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "text/plain", cacheControlMaxAge: 60 });
}
export async function alarmDue() {
  if (!BLOB) {
    const due = memory.next > 0 && memory.next <= Date.now(), sweep = Date.now() - memory.checked > SWEEP;
    if (due || sweep) memory.checked = Date.now();
    return due || sweep;
  }
  if (new Date().getMinutes() % 30 === 0) return true;
  try {
    const { get } = await import("@vercel/blob");
    const file = await get(FILE, { access: "private", useCache: false });
    if (!file?.stream) return true;
    const at = Number(await new Response(file.stream).text());
    return at > 0 && at <= Date.now();
  } catch { return true; }
}
