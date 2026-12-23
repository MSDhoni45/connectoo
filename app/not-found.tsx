import { getT } from "@/lib/i18n";
export default async function Lost() { const t = await getT(); return <main className="lost"><h1>{t("There is no page here")}</h1><p>{t("The link may be old or mistyped.")}</p><p className="row"><a className="btn" href="/app">{t("Go to your posts")}</a></p></main>; }
