"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language";
import { Handset } from "@/components/handset";
import { Icon, Mark } from "@/components/mark";
const SHOTS = ["maker", "vases", "cloth", "drink"], SITES: [string, string][] = [["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["youtube", "YouTube"], ["bluesky", "Bluesky"], ["facebook", "Facebook"]];
/** The app in small: choose a photo, write, choose where, say yes, and the phone tells you it went out. */
export function Stage() {
  const { t } = useT(), [text, setText] = useState(t("Fresh colours just landed. Which one is yours?")), [shot, setShot] = useState(SHOTS[0]), [to, setTo] = useState(["instagram", "linkedin", "bluesky"]), [phase, setPhase] = useState<"write" | "send" | "done">("write");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined); useEffect(() => () => clearTimeout(timer.current), []);
  const again = () => { clearTimeout(timer.current); setPhase("write"); }, first = SITES.find(([id]) => to.includes(id)) ?? SITES[0];
  return <form className="stage" data-phase={phase} onSubmit={(e) => { e.preventDefault(); if (phase === "done") return again(); setPhase("send"); timer.current = setTimeout(() => setPhase("done"), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100); }}>
    <div className="window"><div className="dots" aria-hidden="true"><i /><i /><i /></div>
      <h2>{t("New post")}</h2>
      <div className="write"><label className="hidden" htmlFor="toy">{t("Try it. Write something.")}</label><textarea id="toy" maxLength={110} rows={2} value={text} onChange={(e) => { setText(e.target.value); again(); }} />
        <div className="shots" role="group" aria-label={t("Add a photo")}>{SHOTS.map((x, i) => <button type="button" key={x} aria-pressed={shot === x} aria-label={t("Photo {n}", { n: i + 1 })} onClick={() => { setShot(x); again(); }}><img src={`/p/${x}.webp`} alt="" /></button>)}</div></div>
      <h3>{t("Post to")}</h3>
      <div className="where-to">{SITES.map(([id, name]) => <button type="button" key={id} aria-pressed={to.includes(id)} aria-label={name} onClick={() => { again(); setTo(to.includes(id) ? to.filter((x) => x !== id) : [...to, id]); }}><Mark id={id} /></button>)}</div>
      <button className="btn wide" disabled={phase === "send" || !text.trim() || !to.length}>{phase === "done" ? t("Try again") : phase === "send" ? t("Working…") : t("Say yes")}</button>
      <p className="fine">{t("This is a demo. Nothing is posted.")}</p></div>
    <div aria-hidden="true"><Handset><div className="feed"><div className="by"><Mark id={first[0]} /><strong dir="ltr">@bloom.shop</strong></div><img key={shot} src={`/p/${shot}.webp`} alt="" /><div className="react"><Icon name="heart" /><Icon name="comment" /><Icon name="share" /></div><p>{text.trim() || "…"}</p></div>
      <div className="alerts">{SITES.filter(([id]) => to.includes(id)).map(([id, name], i) => <div key={id} style={{ "--i": i } as React.CSSProperties}><Mark id={id} /><span><strong>{name}</strong>{t("Posted")}</span></div>)}</div></Handset></div>
    <p className="hidden" role="status">{phase === "done" ? t("Posted") : ""}</p></form>;
}
