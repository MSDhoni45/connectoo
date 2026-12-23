"use client";
import { useEffect, useState } from "react";
import { Icon, Mark } from "@/components/mark";
type Note = { text: string; marks: string[]; at: number };
export const island = (text: string, marks: string[] = []) => dispatchEvent(new CustomEvent("island", { detail: { text, marks, at: Date.now() } }));
/** A short answer at the top of the screen when something happened. Screen readers get theirs from the form itself. */
export function Island() {
  const [note, set] = useState<Note | null>(null), [on, show] = useState(false);
  useEffect(() => { let t: ReturnType<typeof setTimeout>;
    const hear = (e: Event) => { clearTimeout(t); set((e as CustomEvent<Note>).detail); show(true); t = setTimeout(() => show(false), 3200); };
    addEventListener("island", hear); return () => { removeEventListener("island", hear); clearTimeout(t); }; }, []);
  return <div className="island" data-on={on} aria-hidden="true">{note && <div key={note.at}><span className="fan">{[...new Set(note.marks)].slice(0, 5).map((m, i) => <i key={m} style={{ "--i": i } as React.CSSProperties}><Mark id={m} /></i>)}</span><strong>{note.text}</strong><Icon name="yes" /></div>}</div>;
}
/** Keeps installed apps friendly while the server wakes up. */
export function Helper() { useEffect(() => { navigator.serviceWorker?.register("/sw.js").catch(() => {}); }, []); return null; }
