"use client";
import { useActionState, useEffect, useState } from "react";
import { addMany, type State } from "@/app/actions";
import { island } from "@/components/island";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
import { Err, LocalTime, type Spec } from "@/components/ui";
import { readMany } from "@/lib/many";
/** Fill a whole month in one go. */
export function Many({ accounts }: { accounts: Spec[] }) {
  const { t } = useT(), [s, act, busy] = useActionState(addMany, {} as State), [raw, setRaw] = useState(""), [picked, pick] = useState<string[]>(accounts.length === 1 ? [accounts[0].id] : []), [tz, setTz] = useState("UTC"), [seen, see] = useState<State>({});
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  useEffect(() => { if (s.ok) { island(t("Scheduled"), accounts.filter((a) => picked.includes(a.id)).map((a) => a.platform)); setRaw(""); } }, [s.ok]); // eslint-disable-line
  const lines = readMany(raw), bad = lines.filter((l) => l.bad).length, total = lines.length * picked.length;
  return <details className="group many"><summary><Icon name="plus" /><span>{t("Add many posts at once")}</span></summary><form action={act} className="stack">
    <p className="meta">{t("Leave an empty line between posts and each takes your next free time. Or paste a table from Excel or Google Sheets with a date, a time and the text.")}</p>
    <textarea aria-label={t("Your posts")} rows={6} value={raw} onChange={(e) => { setRaw(e.target.value); see(s); }} placeholder={"2027-02-01\t09:00\t…"} dir="auto" />
    <label className="add file"><Icon name="share" /><span>{t("Open a CSV file")}</span><input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && f.size < 500_000) { setRaw(await f.text()); see(s); } }} /></label>
    <fieldset><legend>{t("Post to")}</legend><div className="apps">{accounts.map((a) => <label key={a.id}><input type="checkbox" name="account" value={a.id} checked={picked.includes(a.id)} onChange={(e) => pick(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} /><Mark id={a.platform} /><strong>{t(a.name)}</strong><small>{a.handle}</small></label>)}</div></fieldset>
    {lines.length > 0 && <ol className="preview">{lines.slice(0, 50).map((l, i) => <li key={i} className={l.bad ? "error" : ""}><span className="meta">{l.bad ? t("Check the date and text") : l.when ? <LocalTime iso={new Date(l.when).toISOString()} /> : t("Next free time")}</span><span className="clip">{l.text}</span></li>)}</ol>}
    <input type="hidden" name="posts" value={JSON.stringify(lines.map((l) => ({ text: l.text, when: l.when ? new Date(l.when).toISOString() : null })))} /><input type="hidden" name="tz" value={tz} />
    {total > 50 && <p className="error">{t("You can add up to 50 posts at a time, counting each account.")}</p>}
    <button className="btn wide" disabled={busy || !total || total > 50 || bad > 0}>{busy ? t("Working…") : t("Schedule {n} posts", { n: total })}</button>
    {s !== seen && <Err s={s} />}{s.ok && !raw && <p className="sent" role="status">{t("Done. You can see them on the calendar.")}</p>}</form></details>;
}
