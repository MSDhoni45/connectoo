export const LANGS = { en: "English", hi: "हिन्दी", es: "Español", pt: "Português", fr: "Français", ar: "العربية", id: "Bahasa Indonesia" };
export type Lang = keyof typeof LANGS;
export type Words = Record<string, string>;
