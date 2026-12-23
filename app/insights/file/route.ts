import { currentUser } from "@/lib/auth";
import { platform } from "@/lib/platforms";
import { results } from "@/lib/stats";
/** Text that starts like a formula could run in a spreadsheet, so it gets a quote mark in front. */
const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(typeof v === "string" && /^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export async function GET() {
  const user = await currentUser();
  if (!user) return new Response("Please sign in again.", { status: 401 });
  const { rows } = await results(user.id);
  const csv = [["Date", "Platform", "Account", "Post", "Likes", "Comments", "Shares", "Views", "Link"], ...rows.map((r) => [new Date(r.published_at).toISOString(), platform(r.platform)?.name, r.handle, r.content, r.stats?.likes, r.stats?.comments, r.stats?.shares, r.stats?.views, r.external_url])].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(`\ufeff${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="results.csv"', "Cache-Control": "private, no-store" } });
}
