"use client";
import { createContext, useContext } from "react";
import { setLanguage } from "@/app/actions";
import { fill, msg } from "@/lib/errors";
import { LANGS, type Words } from "@/lib/languages";
const Ctx = createContext<{ lang: string; words: Words; blob: boolean }>({ lang: "en", words: {}, blob: false });
export const LanguageProvider = ({ lang, words, blob, children }: { lang: string; words: Words; blob: boolean; children: React.ReactNode }) => <Ctx value={{ lang, words, blob }}>{children}</Ctx>;
export function useT() {
  const { lang, words, blob } = useContext(Ctx);
  return { lang, blob, t: (text: string, vars?: Record<string, string | number>) => fill(vars ? msg(text, vars) : text, (k) => words[k] ?? k) };
}
export function LanguagePicker() {
  const { lang, t } = useT();
  return <form action={setLanguage} className="lang"><select key={lang} name="lang" defaultValue={lang} aria-label={t("Language")} onChange={(e) => e.target.form?.requestSubmit()}>
    {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k} lang={k}>{v}</option>)}</select><noscript><button>OK</button></noscript></form>;
}
