"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
const APPS = [["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["youtube", "YouTube"], ["bluesky", "Bluesky"]] as const;
/** The product itself, on a phone, and it works: write, choose where, say yes. */
export function Phone() {
  const { t } = useT(), [text, setText] = useState(t("Fresh colours just landed. Which one is yours?"));
  const [on, setOn] = useState<string[]>(APPS.map(([id]) => id)), [phase, setPhase] = useState<"write" | "send" | "done">("write");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const again = () => { clearTimeout(timer.current); setPhase("write"); };
  return <div className="phone"><form className="screen" data-phase={phase} onSubmit={(e) => { e.preventDefault(); if (phase === "done") return again(); setPhase("send"); timer.current = setTimeout(() => setPhase("done"), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1000); }}>
    <p className="title">{t("New post")}</p>
    <div className="group"><label className="hidden" htmlFor="toy">{t("Try it. Write something.")}</label><textarea id="toy" rows={3} maxLength={110} value={text} onChange={(e) => { setText(e.target.value); again(); }} />
      <div className="swatches" aria-hidden="true"><i /><i /><i /><i /></div></div>
    <ul className="group rows">{APPS.map(([id, name], i) => { const is = on.includes(id);
      return <li key={id} style={{ "--i": i } as React.CSSProperties}><label><Mark id={id} /><span>{name}</span>{phase === "done" && is ? <span className="did"><Icon name="yes" />{t("Posted")}</span> : <input type="checkbox" role="switch" checked={is} disabled={phase === "send"} onChange={() => { setOn(is ? on.filter((x) => x !== id) : [...on, id]); again(); }} />}</label></li>; })}</ul>
    <button className="btn wide" disabled={phase === "send" || !on.length || !text.trim()}>{phase === "done" ? t("Try again") : phase === "send" ? t("Working…") : t("Say yes")}</button>
    <p className="hidden" role="status">{phase === "done" ? t("Posted") : ""}</p></form></div>;
}
