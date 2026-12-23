import { redirect } from "next/navigation";
import { googleSignIn } from "@/app/actions";
import { Icon, Mark, type IconName } from "@/components/mark";
import { Phone } from "@/components/phone";
import { Shell } from "@/components/shell";
import { LoginForm, PasswordForm } from "@/components/ui";
import type { Adapter } from "@/lib/adapters/types";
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
  const google = googleReady(), email = showLoginLink() || !!env("RESEND_API_KEY"), all = PLATFORMS.filter((x) => x.id !== "demo");
  const verbs = (x: Adapter) => [x.post && ["post", "Post"], x.acts?.like && ["like", "Like"], x.acts?.comment && ["comment", "Comment"], x.acts?.share && ["share", "Share"], x.comments && ["comment", "Answer comments"], x.stats && ["insights", "Insights"]].filter(Boolean) as [IconName, string][];
  const list = (title: string, xs: Adapter[]) => xs.length > 0 && <div><h3 className="cap">{t(title)}</h3><ul className="group rows">{xs.map((x) => <li key={x.id}><Mark id={x.id} /><div className="name"><strong>{x.name}</strong><span className="verbs">{verbs(x).map(([icon, label]) => <span key={label}><Icon name={icon} />{t(label)}</span>)}{!x.post && <span><Icon name="calendar" />{t(x.note)}</span>}</span></div></li>)}</ul></div>;
  return <Shell landing>
    <section className="hero"><div><h1>{t("Post everywhere from one place.")}</h1>
      <p className="lead">{t("Write once, or ask your AI. Nothing goes out until you say yes.")}</p>
      <p className="row"><a className="btn" href="#join">{t("Start free")}</a><a className="more" href="/install">{t("Install the app")}</a></p></div>
      <div><Phone /><p className="fine">{t("This is a demo. Nothing is posted.")}</p></div></section>
    <section className="ai"><div><h2>{t("Ask in the app you already use")}</h2><p className="lead">{t("Paste one link into Claude, ChatGPT or Grok and press Allow. It writes, you decide.")}</p><a className="more" href="/install">{t("See how to add it")}</a></div>
      <div className="chat"><p className="bubble mine">{t("Tell everyone our new colours are here.")}</p><div className="notice"><strong>{t("Waiting for your yes")}</strong><p>{t("Fresh colours just landed. Which one is yours?")}</p><span className="btn small">{t("Approve and post")}</span></div></div></section>
    <section className="tour"><h2>{t("Everything else is here too")}</h2><div>
      <article><h3>{t("Plan your week")}</h3><p>{t("See every post on a calendar, or add it to your queue and it takes the next free time.")}</p><div className="week-art" aria-hidden="true">{["linkedin", "", "bluesky", "instagram", "", "youtube", ""].map((x, i) => <i key={i}>{x && <Mark id={x} />}</i>)}</div></article>
      <article><h3>{t("All your accounts, not just one")}</h3><p>{t("Connect up to 10 accounts on each platform. Put them in groups and choose a whole group with one tap.")}</p><div className="crowd" aria-hidden="true">{["instagram", "instagram", "instagram", "linkedin", "linkedin", "x", "x", "youtube"].map((x, i) => <i key={i}><Mark id={x} /></i>)}</div></article>
      <article><h3>{t("Answer everyone")}</h3><p>{t("Read comments from your accounts in one inbox and reply without switching apps.")}</p></article>
      <article><h3>{t("See what works")}</h3><p>{t("Likes, comments and shares for each post, and your best time to post.")}</p></article></div></section>
    <section className="where"><h2>{t("Your platforms")}</h2><p className="lead">{t("Every platform sets its own rules for apps. We offer only what they allow.")}</p>
      <div className="lists">{list("Connect today", all.filter((x) => x.ready()))}{list("Coming soon", all.filter((x) => !x.ready()))}</div></section>
    <section className="join" id="join"><h2>{t("Start in a minute")}</h2><p className="lead">{t("Pick a username and password. No email needed.")}</p>
      <div className="group card">
        {p.problem && <p className="alert" role="alert">{t(String(p.problem).slice(0, 200))}</p>}
        {google && <><form action={googleSignIn}><input type="hidden" name="next" value={next} /><button className="btn quiet wide">{t("Sign in with Google")}</button></form><p className="or">{t("or")}</p></>}
        <PasswordForm key={p.signin} next={next} start={p.signin === undefined ? "signup" : "signin"} />
        {email && <><p className="or">{t("or")}</p><LoginForm next={next} /></>}
        <p className="fine">{t("By continuing you agree to the terms and privacy policy.")} <a href="/terms">{t("Terms")}</a>, <a href="/privacy">{t("Privacy")}</a></p>
      </div></section>
  </Shell>;
}
