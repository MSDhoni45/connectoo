"use client";
import { useT } from "@/components/language";
export default function Problem({ reset }: { error: Error; reset: () => void }) { const { t } = useT(); return <main className="lost"><h1>{t("That page did not open")}</h1><p>{t("Nothing was lost. Try again in a moment.")}</p><p className="row"><button className="btn" onClick={() => { reset(); location.reload(); }}>{t("Try again")}</button><a className="more" href="/">{t("Back to start")}</a></p></main>; }
