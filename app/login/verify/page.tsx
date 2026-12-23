import { Shell } from "@/components/shell";
import { getT } from "@/lib/i18n";
import { VerifyForm } from "@/components/ui";
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const t = await getT();
  return <Shell><section className="panel narrow"><h1>{t("Almost there")}</h1><p>{t("Press the button to finish signing in.")}</p>
    <VerifyForm token={String((await searchParams).token ?? "")} /></section></Shell>;
}
