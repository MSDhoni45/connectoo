"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
import { Still } from "@/components/still";
/** One post in the shape each platform gives it. Write, pick a colour, say yes, and the lights come on one by one. */
export function Stage() {
  const { t } = useT(), [text, setText] = useState(t("Fresh colours just landed. Which one is yours?")), [tone, setTone] = useState(0), [phase, setPhase] = useState<"write" | "send" | "done">("write");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined); useEffect(() => () => clearTimeout(timer.current), []);
  const again = () => { clearTimeout(timer.current); setPhase("write"); }, words = text.trim() || "…";
  const did = <span className="did"><Icon name="yes" />{t("Posted")}</span>;
  const head = (id: string, name: string) => <div className="by"><Mark id={id} /><strong dir="ltr">{name}</strong></div>;
  return <form className="stage" data-phase={phase} data-tone={tone} onSubmit={(e) => { e.preventDefault(); if (phase === "done") return again(); setPhase("send"); timer.current = setTimeout(() => setPhase("done"), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1700); }}>
    <div className="bar"><label className="hidden" htmlFor="toy">{t("Try it. Write something.")}</label><input id="toy" maxLength={90} autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); again(); }} />
      <div className="tones" role="group" aria-label={t("Background colour")}>{[0, 1, 2].map((i) => <button type="button" key={i} data-tone={i} aria-pressed={tone === i} aria-label={t("Colour {n}", { n: i + 1 })} onClick={() => { setTone(i); again(); }} />)}</div>
      <button className="btn" disabled={phase === "send" || !text.trim()}>{phase === "done" ? t("Try again") : phase === "send" ? t("Working…") : t("Say yes")}</button></div>
    <div className="frames" aria-hidden="true">
      <article className="f-story" style={{ "--i": 0 } as React.CSSProperties}><Still view="905 200 390 690" />{head("instagram", "@bloom.shop")}<p>{words}</p>{did}</article>
      <article className="f-film" style={{ "--i": 1 } as React.CSSProperties}><Still view="60 130 1500 844" /><i className="play" />{head("youtube", "Bloom Films")}{did}</article>
      <article className="f-square" style={{ "--i": 2 } as React.CSSProperties}><Still view="560 400 520 520" />{head("bluesky", "@bloom.shop")}{did}</article>
      <article className="f-note" style={{ "--i": 3 } as React.CSSProperties}>{head("threads", "@bloom.cafe")}<p>{words}</p>{did}</article>
      <article className="f-page" style={{ "--i": 4 } as React.CSSProperties}>{head("linkedin", "Maya Bloom")}<p>{words}</p><div><Still view="110 200 640 700" /></div>{did}</article>
    </div><p className="fine">{t("This is a demo. Nothing is posted.")}</p><p className="hidden" role="status">{phase === "done" ? t("Posted") : ""}</p></form>;
}
