import "./globals.css";
import { Bricolage_Grotesque } from "next/font/google";
import { LanguageProvider } from "@/components/language";
import { APP_NAME, BLOB } from "@/lib/config";
import { getLang, getWords } from "@/lib/i18n";
export const dynamic = "force-dynamic";
const display = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--display" });
export const viewport = { themeColor: "#2440c8" };
export const metadata = { title: APP_NAME, description: "Connect your accounts once. Post from the AI app you already use.", appleWebApp: { capable: true, title: APP_NAME }, icons: { icon: "/icon-192.png", apple: "/apple-icon.png" } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={display.variable}><body><LanguageProvider lang={lang} words={await getWords(lang)} blob={BLOB}>{children}</LanguageProvider></body></html>;
}
