"use client";
import { useActionState, useEffect, useState } from "react";
import { engage, type State } from "@/app/actions";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
import { Composer, Err, type Spec } from "@/components/ui";
import type { Group, Words } from "@/lib/saved";
import { fits, readLink, type Act } from "@/lib/links";
const ACTS: [Act, string][] = [["like", "Like"], ["comment", "Comment"], ["share", "Share"]];

/** One desk for both jobs: write something new, or answer something out there. */
export function Studio({ accounts, saved, start }: { accounts: Spec[]; saved: { groups: Group[]; texts: Words[] }; start: { content: string; local: string } }) {
  const { t } = useT(), [mode, setMode] = useState<"write" | "engage">("write");
  return <div className="studio"><div className="switch" role="group" aria-label={t("What do you want to do?")}>
      <button type="button" aria-pressed={mode === "write"} onClick={() => setMode("write")}>{t("New post")}</button>
      <button type="button" aria-pressed={mode === "engage"} onClick={() => setMode("engage")}>{t("Like, comment, share")}</button></div>
    <div hidden={mode !== "write"}><Composer accounts={accounts} saved={saved} start={start} /></div>
    <div hidden={mode !== "engage"}><Engage accounts={accounts} /></div></div>;
}
function Engage({ accounts }: { accounts: Spec[] }) {
  const { t } = useT(), [s, act, busy] = useActionState(engage, {} as State);
  const [link, setLink] = useState(""), [text, setText] = useState(""), [who, setWho] = useState(""), [seen, see] = useState<State>({});
  useEffect(() => { if (s.ok) { setLink(""); setText(""); } }, [s.ok]);
  const target = readLink(link), can = (a: Spec) => ACTS.filter(([k]) => a.acts[k] !== undefined && fits(a.platform, k, link));
  const able = target ? accounts.filter((a) => can(a).length) : [], one = able.find((a) => a.id === who) ?? able.find((a) => a.platform === target?.site) ?? able[0];
  const acts = one ? can(one) : [], max = one ? Math.max(0, ...acts.map(([k]) => one.acts[k]!)) : 0;
  return <form action={act} className="stack group">
    <label htmlFor="link">{t("Link to the post or video")}</label>
    <input id="link" name="link" type="url" inputMode="url" dir="ltr" autoComplete="off" placeholder="https://" value={link} required onChange={(e) => { setLink(e.target.value); see(s); }} />
    {!link && <p className="fine">{t("Press Share on the post, copy its link and paste it here.")}</p>}
    {link && !target && <p className="fine">{t("That is not a full link yet. It starts with https://")}</p>}
    {target && !one && <div className="note"><p>{t("None of your accounts can do this from here. You can still open it and do it there.")}</p><a className="btn quiet" href={target.url} target="_blank" rel="noreferrer">{t("Open the post")}</a></div>}
    {one && <><fieldset><legend>{t("As")}</legend><div className="apps">{able.map((a) => <label key={a.id}><input type="radio" name="account" value={a.id} checked={a.id === one.id} onChange={() => setWho(a.id)} /><Mark id={a.platform} /><strong>{t(a.name)}</strong><small>{a.handle}</small></label>)}</div></fieldset>
      {max > 0 && <><label htmlFor="say">{t("Your words")}</label><textarea id="say" name="content" rows={3} maxLength={max} value={text} onChange={(e) => { setText(e.target.value); see(s); }} />
        <p className="fine">{t("Needed for a comment. Optional when you share.")}</p></>}
      <div className="acts">{acts.map(([k, label]) => <button key={k} className="btn" name="act" value={k} disabled={busy || (k === "comment" && !text.trim())}><Icon name={k} />{t(label)}</button>)}</div></>}
    {s !== seen && <Err s={s} />}{s.ok && !link && <p className="sent" role="status">{t("Sent. You can see it under Your posts.")}</p>}
  </form>;
}
