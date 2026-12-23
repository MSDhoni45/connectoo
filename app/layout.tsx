import "@fontsource-variable/baloo-2";
import "@fontsource-variable/baloo-bhaijaan-2";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import "./globals.css";
import { LanguageProvider } from "@/components/language";
import { APP_NAME, BLOB } from "@/lib/config";
import { getLang, getWords } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export const viewport = { themeColor: "#ffb71b" };
export const metadata = { title: APP_NAME, description: "Connect your accounts once. Post, comment and share from the AI app you already use.", appleWebApp: { capable: true, title: APP_NAME }, icons: { icon: "/icon-192.png", apple: "/apple-icon.png" } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}><body><LanguageProvider lang={lang} words={await getWords(lang)} blob={BLOB}>{children}</LanguageProvider></body></html>;
}
