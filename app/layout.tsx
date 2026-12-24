import "@fontsource-variable/inter";
import "./globals.css";
import { Helper } from "@/components/island";
import { LanguageProvider } from "@/components/language";
import { APP_NAME, APP_URL, BLOB } from "@/lib/config";
import { getLang, getWords } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export const viewport = { viewportFit: "cover" as const, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eaf0f7" }, { media: "(prefers-color-scheme: dark)", color: "#070b18" }] };
export const metadata = { metadataBase: new URL(APP_URL), openGraph: { title: APP_NAME, description: "Post everywhere from one place, or from the AI app you already use.", siteName: APP_NAME, type: "website", images: [{ url: "/share.png", width: 1200, height: 630 }] }, twitter: { card: "summary_large_image" }, title: APP_NAME, description: "Post everywhere from one place, or from the AI app you already use.", appleWebApp: { capable: true, title: APP_NAME }, icons: { icon: "/icon-192.png", apple: "/apple-icon.png" } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}><body><LanguageProvider lang={lang} words={await getWords(lang)} blob={BLOB}><Helper />{children}</LanguageProvider></body></html>;
}
