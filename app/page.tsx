import { redirect } from "next/navigation";
import { googleSignIn } from "@/app/actions";
import { Icon, Mark } from "@/components/mark";
import { Shell } from "@/components/shell";
import { Switchboard } from "@/components/switchboard";
import type { Adapter } from "@/lib/adapters/types";
import { LoginForm, PasswordForm } from "@/components/ui";
import { googleReady } from "@/lib/adapters/google";
import { currentUser, safeNext } from "@/lib/auth";
import { env, showLoginLink } from "@/lib/config";
import { getT } from "@/lib/i18n";
import { PLATFORMS } from "@/lib/platforms";
import { loadSettings } from "@/lib/settings";
export default async function Home({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string; signin?: string }> }) {
  const p = await searchParams, next = safeNext(p.next), t = await getT();
  if (await currentUser()) redirect(next);
  await loadSettings();
  const google = googleReady(), email = showLoginLink() || !!env("RESEND_API_KEY");
  const verbs = (x: Adapter) => [x.post && ["post", "Post"], x.acts?.like && ["like", "Like"], x.acts?.comment && ["comment", "Comment"], x.acts?.share && ["share", "Share"], x.comments && ["comment", "Answer comments"], x.hide && ["hide", "Hide comments"]].filter(Boolean) as [Parameters<typeof Icon>[0]["name"], string][];
  return <Shell landing>
    <section className="hero"><div className="pitch"><h1>{t("Post everywhere by asking your AI.")}</h1>
        <div><p className="lead">{t("Connect your accounts once. Then tell Claude, ChatGPT or Grok what to post. Nothing goes out until you say yes.")}</p>
        <a className="btn dark" href="#join">{t("Start free")}</a></div></div>
      <Switchboard /></section>
    <section className="chat"><div><h2>{t("Ask in the app you already use")}</h2><p className="lead">{t("Paste one link into your AI app and press Allow. It writes, you decide.")}</p><a className="btn sun" href="/install">{t("See how to add it")}</a></div>
      <div className="talkie"><p className="bubble"><small>{t("You, in your AI app")}</small>{t("Tell everyone our new colours are here.")}</p>
        <div className="ticket"><small>{t("Waiting for your yes")}</small><p>{t("Fresh colours just landed. Which one is yours?")}</p><span className="fake"><Icon name="yes" />{t("Approve and post")}</span></div></div></section>
    <section className="can-do"><h2>{t("What you can do on each platform")}</h2><p className="lead">{t("Every platform sets its own rules for apps. We offer only what they allow.")}</p>
      <ul>{PLATFORMS.filter((x) => x.id !== "demo").map((x) => <li key={x.id} data-p={x.id}><Mark id={x.id} /><div><h3>{x.name}</h3><small>{x.ready() ? t("Ready") : t("Coming soon")}</small></div>
        <p>{verbs(x).map(([icon, label]) => <span key={label}><Icon name={icon} />{t(label)}</span>)}{!x.post && <span><Icon name="clock" />{t(x.note)}</span>}</p></li>)}</ul></section>
    <section className="join" id="join"><div><h2>{t("Three steps, then you are done")}</h2>
        <ol><li><strong>{t("Create an account")}</strong><p>{t("Pick a username and password. No email needed.")}</p></li><li><strong>{t("Press Connect")}</strong><p>{t("You sign in on the platform's own page. We never see that password.")}</p></li><li><strong>{t("Say yes to your posts")}</strong><p>{t("Write them here or let your AI do it. You approve each one.")}</p></li></ol></div>
      <div className="panel card">
        {p.problem && <p className="error" role="alert">{t(String(p.problem).slice(0, 200))}</p>}
        {google && <><form action={googleSignIn}><input type="hidden" name="next" value={next} /><button className="btn quiet wide">{t("Sign in with Google")}</button></form><p className="or">{t("or")}</p></>}
        <PasswordForm key={p.signin} next={next} start={p.signin === undefined ? "signup" : "signin"} />
        {email && <><p className="or">{t("or")}</p><LoginForm next={next} /></>}
        <p className="fine">{t("By continuing you agree to the terms and privacy policy.")} <a href="/terms">{t("Terms")}</a>, <a href="/privacy">{t("Privacy")}</a></p>
      </div></section>
  </Shell>;
}
