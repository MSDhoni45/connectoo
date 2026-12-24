import { redirect } from "next/navigation";
import { googleSignIn } from "@/app/actions";
import { GoogleG, Icon, Mark, type IconName } from "@/components/mark";
import { Stage } from "@/components/stage";
import { Still, StillArt } from "@/components/still";
import { Shell } from "@/components/shell";
import { SignIn } from "@/components/ui";
import type { Adapter } from "@/lib/adapters/types";
import { googleReady } from "@/lib/adapters/google";
import { currentUser, safeNext } from "@/lib/auth";
import { openFor } from "@/lib/bridge";
import { getT } from "@/lib/i18n";
import { PLATFORMS } from "@/lib/platforms";
import { loadSettings } from "@/lib/settings";
export default async function Home({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const p = await searchParams, next = safeNext(p.next), t = await getT();
  if (await currentUser()) redirect(next);
  await loadSettings();
  const open = await openFor(null), all = PLATFORMS.filter((x) => x.id !== "demo");
  const verbs = (x: Adapter) => [x.post && ["post", "Post"], x.acts?.like && ["like", "Like"], x.acts?.comment && ["comment", "Comment"], x.acts?.share && ["share", "Share"], x.comments && ["comment", "Answer comments"], x.stats && ["insights", "Insights"]].filter(Boolean) as [IconName, string][];
  const list = (title: string, xs: Adapter[], open = false) => xs.length > 0 && <div><h3 className="cap">{t(title)}</h3><ul className="group rows">{xs.map((x) => <li key={x.id}><Mark id={x.id} /><div className="name"><strong>{x.name}</strong><span className="verbs">{verbs(x).map(([icon, label]) => <span key={label}><Icon name={icon} />{t(label)}</span>)}{!x.post && <span><Icon name="calendar" />{t(x.note)}</span>}</span></div>{open && <a className="btn small quiet" href="/?next=/accounts#join" aria-label={`${t("Connect")} ${x.name}`}>{t("Connect")}</a>}</li>)}</ul></div>;
  return <Shell landing><StillArt />
    <section className="hero"><div className="open"><h1>{t("Post everywhere from one place.")}</h1>
      <div className="enter" id="join"><p className="lead">{t("Write once, or ask your AI. Nothing goes out until you say yes.")}</p>
        {p.problem && <p className="alert" role="alert">{t(String(p.problem).slice(0, 200))}</p>}
        {googleReady() ? <><form action={googleSignIn}><input type="hidden" name="next" value={next} /><button className="btn wide google"><GoogleG />{t("Continue with Google")}</button></form>
          <details className="instead"><summary>{t("Use email instead")}</summary><SignIn next={next} /></details></> : <SignIn next={next} />}
        <p className="fine">{t("By continuing you agree to the terms and privacy policy.")} <a href="/terms">{t("Terms")}</a>, <a href="/privacy">{t("Privacy")}</a></p></div></div>
      <Stage /></section>
    <section className="ai"><div><h2>{t("Ask in the app you already use")}</h2><p className="lead">{t("Paste one link into Claude, ChatGPT or Grok and press Allow. It writes, you decide.")}</p><a className="more" href="/install">{t("See how to add it")}</a></div>
      <div className="chat"><p className="bubble mine">{t("Tell everyone our new colours are here.")}</p><div className="notice"><Still view="60 130 1500 844" /><div><strong>{t("Waiting for your yes")}</strong><p>{t("Fresh colours just landed. Which one is yours?")}</p><span className="btn small">{t("Approve and post")}</span></div></div></div></section>
    <section className="tour"><h2>{t("Everything else is here too")}</h2><div>
      <article className="t-week"><div><h3>{t("Plan your week")}</h3><p>{t("See every post on a calendar, or add it to your queue and it takes the next free time.")}</p></div><div className="week-art" aria-hidden="true">{[["linkedin", "110 200 420 700"], [], ["bluesky", "360 200 420 700"], ["instagram", "650 300 420 640"], [], ["youtube", "900 200 420 700"], ["x", "1170 300 400 640"]].map(([x, view], i) => <i key={i}>{x && <><Still view={view} /><Mark id={x} /></>}</i>)}</div></article>
      <article className="t-crowd"><h3>{t("All your accounts, not just one")}</h3><p>{t("Connect up to 10 accounts on each platform. Put them in groups and choose a whole group with one tap.")}</p><div className="crowd" aria-hidden="true">{["instagram", "instagram", "instagram", "linkedin", "linkedin", "x", "x", "youtube"].map((x, i) => <i key={i}><Mark id={x} /></i>)}</div></article>
      <article className="t-inbox"><h3>{t("Answer everyone")}</h3><p>{t("Read comments from your accounts in one inbox and reply without switching apps.")}</p></article>
      <article className="t-works"><h3>{t("See what works")}</h3><p>{t("Likes, comments and shares for each post, and your best time to post.")}</p><div className="bars" aria-hidden="true">{[34, 48, 41, 66, 52, 78, 100].map((h, i) => <i key={i} style={{ "--h": `${h}%` } as React.CSSProperties} />)}</div></article></div></section>
    <section className="where"><h2>{t("Your platforms")}</h2><p className="lead">{t("Every platform sets its own rules for apps. We offer only what they allow.")}</p>
      <div className="lists">{list("Connect today", all.filter((x) => open(x.id)), true)}{list("Coming soon", all.filter((x) => !open(x.id)))}</div></section>
    <section className="join"><Still view="0 250 1600 680" /><div><h2>{t("Start in a minute")}</h2><p className="lead">{t("All you need is your email.")}</p><a className="btn" href="#join">{t("Start free")}</a></div></section>
  </Shell>;
}
