import Link from "next/link";
import { Shell } from "@/components/shell";
import { CopyBox } from "@/components/ui";
import { disconnectApp } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { AiGuides } from "@/components/guides";
import { getT } from "@/lib/i18n";
import { MCP_URL } from "@/lib/config";
import { connectedApps } from "@/lib/oauth";
export default async function Page() {
  const user = await requireUser("/ai"), t = await getT();
  const apps = await connectedApps(user.id);
  return <Shell at="accounts"><div className="column"><p><Link className="more back" href="/accounts">{t("Accounts")}</Link></p><section><h1>{t("Use with your AI")}</h1><p className="lead">{t("Copy this link into your AI app, then press Allow.")}</p><CopyBox value={MCP_URL} label={t("Your AI link")} /></section>
    <AiGuides />
    <section><h2 className="cap">{t("Then try saying")}</h2><p className="bubble mine">{t("“Write a short post about my new project and send it to me to approve.”")}</p></section>
    {apps.length > 0 && <section><h2 className="cap">{t("Connected apps")}</h2><ul className="group rows accounts">{apps.map((a) => <li key={a.id}><strong className="name">{a.name}</strong><form action={disconnectApp}><input type="hidden" name="id" value={a.id} /><button className="link">{t("Disconnect")}</button></form></li>)}</ul></section>}
  </div></Shell>;
}
