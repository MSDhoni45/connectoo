import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { savedCode } from "@/app/actions";
import { Shell } from "@/components/shell";
import { CopyBox } from "@/components/ui";
import { requireUser, safeNext } from "@/lib/auth";
import { getT } from "@/lib/i18n";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await requireUser();
  const next = safeNext((await searchParams).next), code = (await cookies()).get("recovery")?.value, t = await getT();
  if (!code) redirect(next);
  return <Shell><section className="panel narrow card"><h1>{t("Save your recovery code")}</h1><p>{t("This is the only way back in if you forget your password. We show it once.")}</p>
    <CopyBox value={code} label={t("Recovery code")} />
    <form action={savedCode} className="stack"><input type="hidden" name="next" value={next} /><label className="check"><span>{t("I saved it somewhere safe")}</span><input type="checkbox" required /></label><button className="btn wide">{t("Continue")}</button></form></section></Shell>;
}
