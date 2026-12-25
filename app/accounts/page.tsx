import Link from "next/link";
import { deleteMe, logout } from "@/app/actions";
import { AccountLists } from "@/components/accounts";
import { LanguagePicker } from "@/components/language";
import { Icon } from "@/components/mark";
import { Shell } from "@/components/shell";
import { listAccounts } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { platform } from "@/lib/platforms";
export default async function Page({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const user = await requireUser("/accounts"), t = await getT(), { problem } = await searchParams, accounts = await listAccounts(user.id);
  return <Shell at="accounts"><h1>{t("Your accounts")}</h1>
    {problem && <p className="alert" role="alert">{t(String(problem).slice(0, 200))}</p>}
    {!accounts.length && <p className="lead">{t("Press Connect beside an account. To look around first, use the practice account.")}</p>}
    <AccountLists accounts={accounts} user={user} />
    {accounts.some((a) => platform(a.platform)?.post && !a.reconnect) && <p style={{ marginBottom: "1.75rem" }}><Link className="btn wide" href="/app">{t("Write a post")}</Link></p>}
    <div className="column start"><section><h2 className="cap">{t("Settings")}</h2><ul className="group rows settings">
      <li><Link href="/ai"><Icon name="ai" /><span>{t("Use with your AI")}</span></Link></li>
      <li><Link href="/install"><Icon name="install" /><span>{t("Install on your phone or computer")}</span></Link></li>
      <li><Icon name="language" /><span>{t("Language")}</span><LanguagePicker /></li>
      {user.is_owner && <li><Link href="/setup"><Icon name="key" /><span>Owner setup</span></Link></li>}</ul></section>
    <section><ul className="group rows settings"><li><Icon name="accounts" /><span>{user.name}</span><form action={logout}><button className="link">{t("Sign out")}</button></form></li>
      <li><details><summary className="danger">{t("Delete my account")}</summary><form action={deleteMe} className="stack"><p>{t("This removes your account, posts and connections here for good. Posts already on other sites stay there.")}</p>
        <label className="check"><span>{t("Yes, delete everything")}</span><input type="checkbox" name="sure" required /></label><button className="btn danger wide">{t("Delete my account")}</button></form></details></li></ul></section>
  </div></Shell>;
}
