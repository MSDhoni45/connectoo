"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { setQueue, type State } from "@/app/actions";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
import { Err } from "@/components/ui";
const SAYS: Record<string, string> = { published: "Posted", waiting: "Waiting for you", scheduled: "Scheduled", publishing: "Going out now", failed: "Not posted" };
type Item = { id: string; iso: string; text: string; platform: string; status: string };
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** 4 January 1970 was a Sunday. */
const dayName = (lang: string, d: number, style: "narrow" | "short" | "long") => new Intl.DateTimeFormat(lang, { weekday: style, timeZone: "UTC" }).format(Date.UTC(1970, 0, 4 + d));
export function Calendar({ posts }: { posts: Item[] }) {
  const { t, lang } = useT(), [now, setNow] = useState<Date | null>(null), [month, setMonth] = useState(0), [day, setDay] = useState("");
  useEffect(() => { const d = new Date(); setNow(d); setDay(key(d)); }, []); // the visitor's own clock, not the server's
  if (!now) return <section className="group month" aria-busy="true" />;
  const first = new Date(now.getFullYear(), now.getMonth() + month, 1), start = lang === "ar" ? 6 : lang === "en" || lang === "hi" || lang === "pt" ? 0 : 1, lead = (first.getDay() - start + 7) % 7;
  const total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), by = new Map<string, Item[]>();
  for (const p of posts) { const k = key(new Date(p.iso)); by.set(k, [...(by.get(k) ?? []), p]); }
  const list = by.get(day) ?? [], picked = new Date(`${day}T12:00`);
  return <section><div className="group month"><div className="between"><h2>{first.toLocaleDateString(lang, { month: "long", year: "numeric" })}</h2>
      <div className="row"><button className="round back" aria-label={t("Month before")} onClick={() => setMonth(month - 1)} /><button className="round next" aria-label={t("Next month")} onClick={() => setMonth(month + 1)} /></div></div>
      <div className="days" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i}>{dayName(lang, (i + start) % 7, "short")}</span>)}</div>
      <div className="days">{Array.from({ length: lead }, (_, i) => <i key={`x${i}`} />)}{Array.from({ length: total }, (_, i) => { const d = new Date(first.getFullYear(), first.getMonth(), i + 1), k = key(d), has = by.get(k) ?? [];
        return <button key={k} aria-pressed={k === day} className={k === key(now) ? "today" : ""} onClick={() => setDay(k)} aria-label={`${d.toLocaleDateString(lang, { day: "numeric", month: "long" })}, ${t("{n} posts", { n: has.length })}`}><b>{(i + 1).toLocaleString(lang)}</b><span>{has.slice(0, 3).map((p) => <em key={p.id} data-p={p.platform}>{p.text}</em>)}{has.length > 3 && <small>+{has.length - 3}</small>}</span></button>; })}</div></div>
    <h2 className="cap">{picked.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" })}</h2>
    <ul className="group rows agenda">{list.map((p) => <li key={p.id}><Link href={`/app#${p.id}`}><Mark id={p.platform} /><span className="name"><strong className="clip">{p.text}</strong><span>{new Date(p.iso).toLocaleTimeString(lang, { timeStyle: "short" })} {t(SAYS[p.status] ?? "Please check")}</span></span></Link></li>)}
      {day >= key(now) ? <li><Link className="add" href={`/app?on=${day}`}><Icon name="plus" /><span>{t("Write for this day")}</span></Link></li> : !list.length && <li className="empty">{t("Nothing went out on this day.")}</li>}</ul></section>;
}
export function QueueForm({ days, times }: { days: number[]; times: string[] }) {
  const { t, lang } = useT(), [s, act, busy] = useActionState(setQueue, {} as State), [list, setList] = useState(times), [tz, setTz] = useState("UTC");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return <form action={act}><input type="hidden" name="tz" value={tz} /><div className="group rows"><fieldset className="week"><legend className="hidden">{t("Days")}</legend>{[1, 2, 3, 4, 5, 6, 0].map((d) => <label key={d}><input type="checkbox" name="day" value={d} defaultChecked={days.includes(d)} aria-label={dayName(lang, d, "long")} /><span aria-hidden="true">{dayName(lang, d, "narrow")}</span></label>)}</fieldset>
      {list.map((v, i) => <div className="time" key={i}><input type="time" name="time" aria-label={t("Time")} required value={v} onChange={(e) => setList(list.map((x, n) => (n === i ? e.target.value : x)))} />{list.length > 1 && <button type="button" className="link" onClick={() => setList(list.filter((_, n) => n !== i))}>{t("Remove")}</button>}</div>)}
      {list.length < 12 && <button type="button" className="add" onClick={() => setList([...list, "12:00"])}><Icon name="plus" /><span>{t("Add a time")}</span></button>}</div>
    <p className="fine">{t("Add to queue puts a post in the next free time.")}</p><button className="btn wide" disabled={busy}>{busy ? t("Working…") : t("Save times")}</button><Err s={s} />{s.ok && <p className="sent" role="status">{t("Saved.")}</p>}</form>;
}
export function BestTime({ items }: { items: { iso: string; score: number }[] }) {
  const { t, lang } = useT(), [best, set] = useState("");
  useEffect(() => { const by = new Map<string, number[]>();
    for (const x of items) { const d = new Date(x.iso), k = `${d.getDay()} ${Math.floor(d.getHours() / 3) * 3}`; by.set(k, [...(by.get(k) ?? []), x.score]); }
    const top = [...by].map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length] as const).sort((a, b) => b[1] - a[1])[0];
    if (items.length < 5 || !top?.[1]) return set(""); const [d, h] = top[0].split(" ").map(Number), hour = (n: number) => new Date(2000, 0, 1, n).toLocaleTimeString(lang, { hour: "numeric" });
    set(`${dayName(lang, d, "long")}, ${hour(h)} – ${hour(h + 3)}`); }, [items, lang]);
  return <p className="best">{best ? <><small>{t("Your best time so far")}</small><strong>{best}</strong></> : <small>{t("Once five of your posts have results, your best time shows here.")}</small>}</p>;
}
