import "@fontsource-variable/inter";
import "./globals.css";
import { LanguageProvider } from "@/components/language";
import { APP_NAME, BLOB } from "@/lib/config";
import { getLang, getWords } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export const viewport = { viewportFit: "cover" as const, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f2f2f7" }, { media: "(prefers-color-scheme: dark)", color: "#000000" }] };
export const metadata = { title: APP_NAME, description: "Post everywhere from one place, or from the AI app you already use.", appleWebApp: { capable: true, title: APP_NAME }, icons: { icon: "/icon-192.png", apple: "/apple-icon.png" } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}><body><LanguageProvider lang={lang} words={await getWords(lang)} blob={BLOB}>{children}</LanguageProvider></body></html>;
}
