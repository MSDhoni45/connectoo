import { AiGuides } from "@/components/guides";
import { Shell } from "@/components/shell";
import { CopyBox, InstallApp } from "@/components/ui";
import { APP_NAME, MCP_URL } from "@/lib/config";
import { getT } from "@/lib/i18n";
export const metadata = { title: `Install ${APP_NAME}` };
export default async function Page() { const t = await getT(); return <Shell><h1>{t("Install {name}", { name: APP_NAME })}</h1><p className="lead">{t("It is free, and there is nothing to set up.")}</p>
  <section><h2>{t("On your phone or computer")}</h2><div className="panel"><InstallApp name={APP_NAME} /></div><p><a href="/">{t("Or use it in your browser")}</a></p></section>
  <section><h2>{t("In your AI app")}</h2><p>{t("Copy this link into your AI app, then press Allow.")}</p><CopyBox value={MCP_URL} label={t("Your AI link")} /></section>
  <AiGuides /></Shell>; }
