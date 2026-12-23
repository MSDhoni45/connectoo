import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { APP_NAME } from "@/lib/config";
import { checkAuthRequest } from "@/lib/oauth";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT(), p = Object.fromEntries(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const auth = await checkAuthRequest(p);
  if (!auth) return <Shell><section className="panel narrow"><h1>{t("That link did not work")}</h1><p>{t("Go back to your AI app and try connecting again.")}</p></section></Shell>;
  const user = await requireUser(`/oauth/authorize?${new URLSearchParams(p)}`);
  return <Shell><section className="panel narrow"><h1>{t("Let {app} use {name}?", { app: auth.client.name, name: APP_NAME })}</h1>
    <p>{t("Signed in as {name}", { name: user.name })}</p>
    <ul className="can"><li>{t("It can see your accounts and posts, and write drafts.")}</li><li>{t("It can edit or cancel posts that have not gone out.")}</li><li>{t("It cannot post. You approve each one here.")}</li></ul>
    <p className="meta">{t("You will go back to {site}. The app chose its own name, so only continue if you started this.", { site: new URL(auth.redirect_uri).host })}</p>
    <form method="post" action="/oauth/decision" className="row">
      {Object.entries(p).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className="btn" name="decision" value="allow">{t("Allow")}</button><button className="btn quiet" name="decision" value="deny">{t("No thanks")}</button></form>
  </section></Shell>;
}
