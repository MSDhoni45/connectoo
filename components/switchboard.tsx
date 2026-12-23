"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
const JACKS = [["linkedin", "LinkedIn"], ["instagram", "Instagram"], ["x", "X"], ["youtube", "YouTube"]] as const;
/** The whole product in one toy: write, choose where, say yes. A cord that is not plugged in hangs loose. */
export function Switchboard() {
  const { t } = useT(), [text, setText] = useState(t("Fresh colours just landed. Which one is yours?"));
  const [on, setOn] = useState<string[]>(JACKS.map(([id]) => id)), [phase, setPhase] = useState<"write" | "send" | "done">("write");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const again = () => { clearTimeout(timer.current); setPhase("write"); };
  const cord = (i: number, plugged: boolean, tall: boolean) => { const y = 12.5 + 25 * i;
    return tall ? (plugged ? `M50 0C50 55 ${y} 40 ${y} 100` : `M50 0C50 45 ${y - 6} 30 ${y - 4} 62`) : plugged ? `M0 50C55 50 40 ${y} 100 ${y}` : `M0 50C40 50 34 ${y} 58 ${y + 9}`; };
  return <div className="board" data-phase={phase}>
    <form className="slip" onSubmit={(e) => { e.preventDefault(); if (phase === "done") return again(); setPhase("send"); timer.current = setTimeout(() => setPhase("done"), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100); }}>
      <label htmlFor="toy">{t("Try it. Write something.")}</label>
      <textarea id="toy" rows={3} maxLength={120} value={text} onChange={(e) => { setText(e.target.value); again(); }} />
      <div className="swatches" aria-hidden="true"><i /><i /><i /><i /></div>
      <button className="btn yes" disabled={phase === "send" || !on.length || !text.trim()}>{phase === "done" ? t("Try again") : <><Icon name="yes" />{t("Say yes")}</>}</button>
      <p className="fine">{t("This is a demo. Nothing is posted.")}</p>
    </form>
    {[false, true].map((tall) => <svg key={String(tall)} className={tall ? "cords tall" : "cords"} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {JACKS.map(([id], i) => <g key={id} data-p={id}><path className="cord" pathLength={100} d={cord(i, on.includes(id), tall)} />{on.includes(id) && <path className="pulse" pathLength={100} d={cord(i, true, tall)} />}</g>)}</svg>)}
    <ul className="jacks">{JACKS.map(([id, name]) => { const is = on.includes(id);
      return <li key={id}><button type="button" aria-pressed={is} data-p={id} onClick={() => { setOn(is ? on.filter((x) => x !== id) : [...on, id]); again(); }}><Mark id={id} /><span><strong>{name}</strong><small>{!is ? t("Unplugged") : phase === "done" ? t("Posted") : t("Plugged in")}</small></span></button></li>; })}</ul>
    <p className="hidden" role="status">{phase === "done" ? t("Posted") : ""}</p>
  </div>;
}
