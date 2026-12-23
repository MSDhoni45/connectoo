import Link from "next/link";
import { ViewTransition } from "react";
import { Island } from "@/components/island";
import { LanguagePicker } from "@/components/language";
import { Icon, Rings, type IconName } from "@/components/mark";
import { APP_NAME } from "@/lib/config";
import { getT } from "@/lib/i18n";
const NAV: [string, string, string, IconName][] = [["app", "/app", "Create", "create"], ["calendar", "/calendar", "Calendar", "calendar"], ["comments", "/comments", "Inbox", "comment"], ["insights", "/insights", "Insights", "insights"], ["accounts", "/accounts", "Accounts", "accounts"]];
export async function Shell({ children, at, landing }: { children: React.ReactNode; at?: "app" | "calendar" | "comments" | "insights" | "accounts"; landing?: boolean }) {
  const t = await getT();
  return <div className={at ? "in" : landing ? "landing" : "out"}><header><div><Link className="brand" href={at ? "/app" : "/"}><Rings />{APP_NAME}</Link>
    {!at && <div className="tools"><LanguagePicker />{landing && <a className="btn small" href="/?signin=1#join">{t("Sign in")}</a>}</div>}</div></header>
    {at && <nav aria-label={t("Main menu")}>{NAV.map(([id, href, label, icon]) => <Link key={id} href={href} aria-current={at === id ? "page" : undefined}><Icon name={icon} /><span>{t(label)}</span></Link>)}</nav>}
    {at && <Island />}<ViewTransition key={at ?? "out"} enter="page" exit="page" default="none"><main>{children}</main></ViewTransition><footer><div><Link href="/install">{t("Install")}</Link><Link href="/privacy">{t("Privacy")}</Link><Link href="/terms">{t("Terms")}</Link><Link href="/data-deletion">{t("Delete your data")}</Link></div></footer></div>;
}
