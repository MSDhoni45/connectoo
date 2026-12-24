import { platform } from "@/lib/platforms";
import Link from "next/link";
import { BestTime } from "@/components/calendar";
import { Mark } from "@/components/mark";
import { Shell } from "@/components/shell";
import { LocalTime, Shot } from "@/components/ui";
import type { Stats } from "@/lib/adapters/types";
import { requireUser } from "@/lib/auth";
import { getLang, getT } from "@/lib/i18n";
import { accountInsights, results, score } from "@/lib/stats";
const WHOLE = [["followers", "Followers"], ["reach", "People reached"], ["views", "Views"], ["likes", "Likes"], ["comments", "Comments"], ["shares", "Shares"]] as const;
const KINDS: [keyof Stats, string][] = [["likes", "Likes"], ["comments", "Comments"], ["shares", "Shares"], ["views", "Views"]];
export const maxDuration = 120;
export default async function Page() {
  const user = await requireUser("/insights"), t = await getT(), lang = await getLang(), [{ rows, failed }, all] = await Promise.all([results(user.id), accountInsights(user.id)]), whole = all.filter((a) => WHOLE.some(([k]) => typeof a.insights?.[k] === "number")), n = (v: number) => v.toLocaleString(lang);
  const known = rows.filter((r) => r.stats), top = [...known].sort((a, b) => score(b.stats) - score(a.stats)).slice(0, 20);
  /** The last twelve posts, oldest first. The tallest bar is the best one. */
  const bars = (k: keyof Stats) => { const last = [...known].sort((a, b) => +new Date(a.published_at) - +new Date(b.published_at)).slice(-12).map((r) => r.stats![k] ?? 0), most = Math.max(1, ...last); return last.map((v, i) => <i key={i} style={{ "--h": `${Math.max(4, (v / most) * 100)}%` } as React.CSSProperties} />); };
  return <Shell at="insights"><h1>{t("Insights")}</h1>
    {whole.length > 0 && <section><h2 className="cap">{t("Your accounts")}</h2><div className="asks">{whole.map((a) => <div className="group" key={a.id}><div className="who"><Mark id={a.platform} /><div className="name"><strong>{a.handle}</strong><span>{t(platform(a.platform)?.name ?? "")}</span></div></div>
      <dl className="totals whole">{WHOLE.filter(([k]) => typeof a.insights![k] === "number").map(([k, label]) => <div key={k}><dt>{t(label)}</dt><dd>{n(a.insights![k]!)}</dd></div>)}</dl></div>)}</div><p className="fine">{t("Everything except followers covers about the last 30 days.")}</p></section>}
    {!known.length ? <div className="group blank"><h2>{t("Your results will show here")}</h2><p>{t("Post to Bluesky, Mastodon, Instagram, Threads or YouTube, then come back. Other platforms do not share these numbers with apps like this one.")}</p><Link className="btn" href="/app">{t("Write a post")}</Link></div> : <>
      <p className="lead">{t("Your posts from the last 90 days.")}</p>
      <dl className="group totals">{KINDS.map(([k, label]) => <div key={k}><dt>{t(label)}</dt><dd>{n(known.reduce((a, r) => a + (r.stats![k] ?? 0), 0))}</dd><dd className="bars" aria-hidden="true">{bars(k)}</dd></div>)}</dl>
      <div className="group"><BestTime items={known.map((r) => ({ iso: new Date(r.published_at).toISOString(), score: score(r.stats) }))} /></div>
      <h2 className="cap">{t("Best posts first")}</h2><ul className="posts wall">{top.map((r) => <li key={r.id}><div className={r.media_id ? "face" : "face type"} data-p={r.platform}>{r.media_id ? <Shot id={r.media_id} or={<p className="content">{r.content || t(platform(r.platform)?.name ?? "")}</p>} /> : <p className="content">{r.content || t(platform(r.platform)?.name ?? "")}</p>}<Mark id={r.platform} /></div><div className="name">{r.media_id && r.content && <p className="content">{r.content}</p>}
        <p className="meta">{KINDS.filter(([k]) => r.stats![k] !== undefined).map(([k, label]) => <span key={k}><b>{n(r.stats![k]!)}</b> {t(label)}</span>)}</p>
        <p className="meta"><span>{r.handle}</span><LocalTime iso={new Date(r.published_at).toISOString()} /></p><p className="meta does">{r.external_url && <a href={r.external_url} target="_blank" rel="noreferrer">{t("View")}</a>}<Link href={`/app?again=${r.id}`}>{t("Use again")}</Link></p></div></li>)}</ul><p><a className="btn quiet wide" href="/insights/file" download>{t("Download as a table")}</a></p></>}
    {failed && <p className="fine">{t("Some numbers could not be updated just now.")}</p>}
  </Shell>;
}
