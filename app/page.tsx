import { redirect } from "next/navigation";
import { googleSignIn } from "@/app/actions";
import { GoogleG, Mark, type IconName } from "@/components/mark";
import { Stage } from "@/components/stage";
import { Shell } from "@/components/shell";
import { SignIn } from "@/components/ui";
import type { Adapter } from "@/lib/adapters/types";
import { googleReady } from "@/lib/adapters/google";
import { currentUser, safeNext } from "@/lib/auth";
import { BRIDGE } from "@/lib/adapters/bridge";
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
  const list = (title: string, xs: Adapter[], open = false) => xs.length > 0 && <div><h3 className="cap">{t(title)}</h3><ul className={open ? "sites" : "sites soon-sites"}>{xs.map((x) => <li key={x.id}><Mark id={x.id} /><strong>{x.name}</strong><span className="verbs">{x.post ? verbs(x).map(([, label]) => t(label)).join(", ") : t(x.note)}</span>{open && <a className="btn small quiet" href="/?next=/accounts#join" aria-label={`${t("Connect")} ${x.name}`}>{t("Connect")}</a>}</li>)}</ul></div>;
  const photo = (id: string) => <img src={`/p/${id}.webp`} alt="" loading="lazy" />;
  return <Shell landing>
    <section className="hero"><div className="open"><h1>{t("Post everywhere from one place.")}</h1>
      <div className="enter" id="join"><p className="lead">{t("Write once, or ask your AI. Nothing goes out until you say yes.")}</p>
        {p.problem && <p className="alert" role="alert">{t(String(p.problem).slice(0, 200))}</p>}
        {googleReady() ? <><form action={googleSignIn}><input type="hidden" name="next" value={next} /><button className="btn wide google"><GoogleG />{t("Continue with Google")}</button></form>
          <details className="instead"><summary>{t("Use email instead")}</summary><SignIn next={next} /></details></> : <SignIn next={next} />}
        <p className="fine">{t("By continuing you agree to the terms and privacy policy.")} <a href="/terms">{t("Terms")}</a>, <a href="/privacy">{t("Privacy")}</a></p></div></div>
      <Stage /></section>
    <section className="makers"><h2>{t("For whatever you make")}</h2><ul aria-hidden="true">{[["dancer", "youtube"], ["baker", "facebook"], ["cloth", "pinterest"], ["lake", "instagram"], ["vases", "bluesky"], ["drink", "tiktok"]].map(([x, site]) => <li key={x}>{photo(x)}<Mark id={site} /></li>)}</ul></section>
    <section className="ai"><div className="shopkeeper">{photo("florist")}<div className="notice" aria-hidden="true"><Mark id="demo" /><div><strong>{t("Waiting for your yes")}</strong><p>{t("Fresh colours just landed. Which one is yours?")}</p></div></div></div>
      <div><h2>{t("Ask in the app you already use")}</h2><p className="lead">{t("Paste one link into Claude, ChatGPT or Grok and press Allow. It writes, you decide.")}</p><p className="bubble mine">{t("Tell everyone our new colours are here.")}</p><a className="more" href="/install">{t("See how to add it")}</a></div></section>
    <section className="tour"><h2>{t("Everything else is here too")}</h2><div>
      <article className="t-week"><h3>{t("Plan your week")}</h3><p>{t("See every post on a calendar, or add it to your queue and it takes the next free time.")}</p><div className="week-art" aria-hidden="true">{[["vases", "instagram"], [], ["lake", "youtube"], ["baker", "facebook"], [], ["cloth", "pinterest"], ["drink", "bluesky"]].map(([x, site], i) => <i key={i}><b>{12 + i}</b>{x && <>{photo(x)}<Mark id={site} /></>}</i>)}</div></article>
      <article className="t-crowd"><h3>{t("All your accounts, not just one")}</h3><p>{t("Connect up to 10 accounts on each platform. Put them in groups and choose a whole group with one tap.")}</p><div className="crowd" aria-hidden="true">{["instagram", "linkedin", "youtube", "x", "facebook", "tiktok", "bluesky", "pinterest", "threads", "telegram", "mastodon", "discord"].map((x) => <Mark key={x} id={x} />)}</div></article>
      <article className="t-inbox"><h3>{t("Answer everyone")}</h3><p>{t("Read comments from your accounts in one inbox and reply without switching apps.")}</p><div className="talks" aria-hidden="true"><span className="bubble">{t("Is it open today?")}</span><span className="bubble mine">{t("Yes, until six. See you soon!")}</span></div></article>
      <article className="t-works"><h3>{t("See what works")}</h3><p>{t("Likes, comments and shares for each post, and your best time to post.")}</p><div className="bars" aria-hidden="true">{[34, 48, 41, 66, 52, 78, 100].map((h, i) => <i key={i} style={{ "--h": `${h}%` } as React.CSSProperties} />)}</div></article></div></section>
    <section className="where"><h2>{t("Your platforms")}</h2><p className="lead">{t("Every platform sets its own rules for apps. We offer only what they allow.")}</p>
      <div className="lists">{list("Connect today", all.filter((x) => open(x.id)), true)}{list("With your own free Upload-Post account", all.filter((x) => !open(x.id) && x.id in BRIDGE), true)}{list("Coming soon", all.filter((x) => !open(x.id) && !(x.id in BRIDGE)))}</div></section>
    <section className="join">{photo("wheel")}<div><h2>{t("Start in a minute")}</h2><p className="lead">{t("All you need is your email.")}</p><a className="btn" href="#join">{t("Start free")}</a></div></section>
  </Shell>;
}
