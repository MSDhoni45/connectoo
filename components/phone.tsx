"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
const APPS = [["ig1", "instagram", "Instagram", "@bloom.shop"], ["ig2", "instagram", "Instagram", "@bloom.cafe"], ["li", "linkedin", "LinkedIn", "Maya Bloom"], ["bs", "bluesky", "Bluesky", "@bloom.shop"]] as const;
/** Every platform rides the edge of the phone. Spaces are even, so the ring never bunches up. */
const RING = ["instagram", "linkedin", "youtube", "bluesky", "x", "tiktok", "mastodon", "facebook", "telegram", "pinterest", "discord", "threads"];
/** The product itself, on a phone, and it works: write, choose where, say yes. */
export function Phone() {
  const { t } = useT(), [text, setText] = useState(t("Fresh colours just landed. Which one is yours?"));
  const [on, setOn] = useState<string[]>(APPS.map(([id]) => id)), [phase, setPhase] = useState<"write" | "send" | "done">("write"), [laps, setLaps] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), ring = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = requestAnimationFrame(() => setLaps(1)); return () => { cancelAnimationFrame(f); clearTimeout(timer.current); }; }, []);
  /** The path is drawn from the ring's real size, because it changes with the screen. */
  useEffect(() => { const e = ring.current; if (!e) return;
    const fit = () => { const w = e.clientWidth, h = e.clientHeight, r = Math.min(w, h) * 0.2; e.style.setProperty("--path", `path("M ${w / 2} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z")`); };
    fit(); const o = new ResizeObserver(fit); o.observe(e); return () => o.disconnect(); }, []);
  const again = () => { clearTimeout(timer.current); setPhase("write"); }, chosen = APPS.filter(([id]) => on.includes(id));
  return <div className="stage" data-phase={phase}><div className="ring" ref={ring} aria-hidden="true">{RING.map((id, i) => <i key={id} style={{ "--at": `${((i + 0.5) / RING.length + laps - 1) * 100}%`, "--i": i } as React.CSSProperties}><Mark id={id} /></i>)}</div>
    <div className="phone"><form className="screen" onSubmit={(e) => { e.preventDefault(); if (phase === "done") return again(); setPhase("send"); setLaps((l) => l + 1); timer.current = setTimeout(() => setPhase("done"), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1300); }}>
    <div className="isle" aria-hidden="true"><span>{chosen.map(([id, app]) => <Mark key={id} id={app} />)}</span><b>{t("Posted")}</b><Icon name="yes" /></div>
    <p className="title">{t("New post")}</p>
    <div className="group"><label className="hidden" htmlFor="toy">{t("Try it. Write something.")}</label><textarea id="toy" rows={3} maxLength={110} value={text} onChange={(e) => { setText(e.target.value); again(); }} />
      <div className="swatches" aria-hidden="true"><i /><i /><i /><i /></div></div>
    <ul className="group rows">{APPS.map(([id, app, name, handle], i) => { const is = on.includes(id);
      return <li key={id} style={{ "--i": i } as React.CSSProperties}><label><Mark id={app} /><span>{name}<small dir="ltr">{handle}</small></span>{phase === "done" && is ? <span className="did"><Icon name="yes" /><em>{t("Posted")}</em></span> : <input type="checkbox" role="switch" checked={is} disabled={phase === "send"} onChange={() => { setOn(is ? on.filter((x) => x !== id) : [...on, id]); again(); }} />}</label></li>; })}</ul>
    <button className="btn wide" disabled={phase === "send" || !on.length || !text.trim()}>{phase === "done" ? t("Try again") : phase === "send" ? t("Working…") : t("Say yes")}</button>
    <p className="hidden" role="status">{phase === "done" ? t("Posted") : ""}</p></form></div></div>;
}
