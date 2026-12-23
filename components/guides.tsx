import { CopyBox } from "@/components/ui";
import { getT } from "@/lib/i18n";
import { APP_NAME, MCP_URL } from "@/lib/config";
export async function AiGuides() { const t = await getT(); return <section className="group rows guides">
  <details open><summary>Claude</summary><p>{t("Open Connectors in the settings. Press Add, then Add custom connector. Paste the link and connect.")}</p></details>
  <details><summary>ChatGPT</summary><p>{t("Open Settings, then Connectors. Turn on Developer mode under Advanced settings, then add the link. Your plan may not include this.")}</p></details>
  <details><summary>Grok</summary><p>{t("Go to grok.com/connectors. Choose New Connector, then Custom, and paste the link. Your plan may not include this.")}</p></details>
  <details><summary>Claude Code</summary><p>{t("Run this, then type /mcp to sign in.")}</p><CopyBox label={t("Claude Code command")} value={`claude mcp add --transport http ${APP_NAME.toLowerCase().replace(/[^a-z0-9]+/g, "-")} ${MCP_URL}`} /></details>
  <details><summary>{t("Another AI app")}</summary><p>{t("If it supports remote MCP servers, add the same link there.")}</p></details>
</section>; }
