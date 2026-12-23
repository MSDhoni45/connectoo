import { redirect } from "next/navigation";
import { googleSignIn } from "@/app/actions";
import { Mark, Rings } from "@/components/mark";
import { Shell } from "@/components/shell";
import { Story } from "@/components/story";
import { LoginForm, PasswordForm } from "@/components/ui";
import { googleReady } from "@/lib/adapters/google";
import { currentUser, safeNext } from "@/lib/auth";
import { env, showLoginLink } from "@/lib/config";
import { getT } from "@/lib/i18n";
import { PLATFORMS } from "@/lib/platforms";
import { loadSettings } from "@/lib/settings";
export default async function Home({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const p = await searchParams, next = safeNext(p.next), t = await getT();
  if (await currentUser()) redirect(next);
  await loadSettings();
  const google = googleReady(), email = showLoginLink() || !!env("RESEND_API_KEY");
  return <Shell landing>
    <section className="hero"><Rings className="big" />
      <div><h1>{t("Post everywhere by asking your AI.")}</h1>
        <p className="lead">{t("Connect your accounts once. Then tell Claude, ChatGPT or Grok what to post. Nothing goes out until you say yes.")}</p>
        <a className="btn sun" href="#join">{t("Start free")}</a></div>
      <Story /></section>
    <section className="join" id="join"><div><h2>{t("Three steps, then you are done")}</h2>
        <ol><li><strong>{t("Create an account")}</strong><p>{t("Pick a username and password. No email needed.")}</p></li><li><strong>{t("Press Connect")}</strong><p>{t("You sign in on the platform's own page. We never see that password.")}</p></li><li><strong>{t("Say yes to your posts")}</strong><p>{t("Write them here or let your AI do it. You approve each one.")}</p></li></ol></div>
      <div className="panel card">
        {p.problem && <p className="error" role="alert">{t(String(p.problem).slice(0, 200))}</p>}
        {google && <><form action={googleSignIn}><input type="hidden" name="next" value={next} /><button className="btn quiet wide">{t("Sign in with Google")}</button></form><p className="or">{t("or")}</p></>}
        <PasswordForm next={next} />
        {email && <><p className="or">{t("or")}</p><LoginForm next={next} /></>}
        <p className="fine">{t("By continuing you agree to the terms and privacy policy.")} <a href="/terms">{t("Terms")}</a> · <a href="/privacy">{t("Privacy")}</a></p>
      </div></section>
    <section><h2>{t("Works with")}</h2><ul className="works">{PLATFORMS.filter((x) => x.id !== "demo").map((x) => <li key={x.id}><Mark id={x.id} /><strong>{x.name}</strong><span>{x.ready() ? t("Ready") : t("Coming soon")}</span></li>)}</ul></section>
  </Shell>;
}
