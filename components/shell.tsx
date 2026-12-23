import Link from "next/link";
import { logout } from "@/app/actions";
import { LanguagePicker } from "@/components/language";
import { Rings } from "@/components/mark";
import { APP_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n";
const NAV = [["app", "/app", "Posts", "M4 20l1-5L16 4l4 4L9 19z"], ["comments", "/comments", "Comments", "M4 5h16v11H11l-5 4v-4H4z"], ["ai", "/ai", "AI", "M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z"], ["install", "/install", "Install", "M12 3v11m-4-4l4 4 4-4M4 20h16"]] as const;
export async function Shell({ children, at, landing }: { children: React.ReactNode; at?: "app" | "comments" | "ai"; landing?: boolean }) {
  const t = await getT();
  return <div className={at ? "in" : landing ? "landing" : "out"}><header><Link className="brand" href={at ? "/app" : "/"}><Rings />{APP_NAME}</Link>
    <div className="tools"><LanguagePicker />{landing && <a className="link" href="/?signin=1#join">{t("Sign in")}</a>}{at && <form action={logout}><button className="link">{t("Sign out")}</button></form>}</div></header>
    {at && <nav aria-label={t("Main menu")}>{NAV.map(([id, href, label, d]) => <Link key={id} href={href} aria-current={at === id ? "page" : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{t(label)}</Link>)}</nav>}
    <main>{children}</main><footer><Link href="/install">{t("Install")}</Link><Link href="/privacy">{t("Privacy")}</Link><Link href="/terms">{t("Terms")}</Link><Link href="/data-deletion">{t("Delete your data")}</Link></footer></div>;
}
