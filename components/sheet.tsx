"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { removeItem, saveItem, type State } from "@/app/actions";
import { useT } from "@/components/language";
import { Icon } from "@/components/mark";
import { Err } from "@/components/ui";
import type { Group, Words } from "@/lib/saved";
/** A card that slides up. Tap outside or press Escape to close it. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { t } = useT(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="sheet"><div className="who"><h2>{title}</h2><button type="button" className="round drop" aria-label={t("Close")} onClick={onClose} /></div>{children}</div></dialog>;
}
const Drop = ({ id }: { id: string }) => { const { t } = useT(); return <form action={removeItem}><input type="hidden" name="id" value={id} /><button className="link">{t("Remove")}</button></form>; };
export function GroupSheet({ open, onClose, groups, picked, names }: { open: boolean; onClose: () => void; groups: Group[]; picked: string[]; names: string }) {
  const { t } = useT(), [s, act, busy] = useActionState(saveItem, {} as State);
  return <Sheet open={open} onClose={onClose} title={t("Account groups")}><p>{t("Save the accounts you often post to together, then choose them with one tap.")}</p>
    {groups.length > 0 && <ul className="group rows plain">{groups.map((g) => <li key={g.id}><div className="name"><strong>{g.name}</strong><span>{t("{n} accounts", { n: g.ids.length })}</span></div><Drop id={g.id} /></li>)}</ul>}
    {picked.length > 0 ? <form action={act} className="stack" key={s.ok}><input type="hidden" name="kind" value="group" />{picked.map((id) => <input type="hidden" key={id} name="account" value={id} />)}
      <label htmlFor="group-name">{t("Name for a new group")}</label><input id="group-name" name="name" required maxLength={40} /><p className="meta">{names}</p><button className="btn wide" disabled={busy}>{t("Save group")}</button><Err s={s} /></form> : <p>{t("Choose at least one account.")}</p>}</Sheet>;
}
export function WordsSheet({ open, onClose, texts, content, onUse }: { open: boolean; onClose: () => void; texts: Words[]; content: string; onUse: (text: string) => void }) {
  const { t } = useT(), [s, act, busy] = useActionState(saveItem, {} as State);
  return <Sheet open={open} onClose={onClose} title={t("Saved texts")}>
    {texts.length > 0 ? <ul className="group rows plain">{texts.map((x) => <li key={x.id}><button type="button" className="use" onClick={() => { onUse(x.text); onClose(); }}><span className="clip">{x.text}</span></button><Drop id={x.id} /></li>)}</ul> : <p>{t("Keep hashtags, links or a sign-off here and add them to any post.")}</p>}
    {content.trim() && <form action={act}><input type="hidden" name="kind" value="text" /><input type="hidden" name="text" value={content} /><button className="btn wide" disabled={busy}><Icon name="plus" />{t("Save what I wrote")}</button><Err s={s} />{s.ok && <p className="sent" role="status">{t("Saved.")}</p>}</form>}</Sheet>;
}
