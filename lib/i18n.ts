import { cookies, headers } from "next/headers";
import { fill, msg } from "./errors";
import { LANGS, type Lang, type Words } from "./languages";
const LOAD: Record<Lang, () => Promise<{ default: Words }>> = { en: async () => ({ default: {} }), hi: () => import("./locales/hi.json"), es: () => import("./locales/es.json"), pt: () => import("./locales/pt.json"), fr: () => import("./locales/fr.json"), ar: () => import("./locales/ar.json"), id: () => import("./locales/id.json") };
/** The language someone picked, or else the first one their browser asks for that we have. */
export async function getLang(): Promise<Lang> {
  const picked = (await cookies()).get("lang")?.value;
  if (picked && picked in LANGS) return picked as Lang;
  const wanted = ((await headers()).get("accept-language") ?? "").split(",").map((x) => x.trim().slice(0, 2).toLowerCase());
  return (wanted.find((x) => x in LANGS) as Lang) ?? "en";
}
export const getWords = async (lang: Lang) => (await LOAD[lang]()).default;
/** The English text is the key, so a missing translation falls back to English. */
export async function getT() {
  const words = await getWords(await getLang());
  return (text: string, vars?: Record<string, string | number>) => fill(vars ? msg(text, vars) : text, (k) => words[k] ?? k);
}
