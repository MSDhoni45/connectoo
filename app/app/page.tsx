import Link from "next/link";
import { AccountLists } from "@/components/accounts";
import { Icon, Mark } from "@/components/mark";
import { Shell } from "@/components/shell";
import { Studio } from "@/components/studio";
import { Approval, CancelButton, KeepFresh, LocalTime, RetryButton, Shot } from "@/components/ui";
import { listAccounts } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { platform, type Post } from "@/lib/platforms";
import { getPost, listPosts, missing } from "@/lib/posts";
import { listSaved } from "@/lib/saved";
import { spec } from "@/lib/spec";

const LABEL: Record<Post["status"], string> = { waiting: "Waiting for you", scheduled: "Scheduled", publishing: "Going out now", published: "Posted", failed: "Not posted", check: "Please check", cancelled: "Cancelled" };
const DID: Record<string, string> = { reply: "Reply", like: "Like", comment: "Comment", share: "Share" };
export const maxDuration = 800;
export default async function Page({ searchParams }: { searchParams: Promise<{ problem?: string; on?: string; again?: string }> }) {
  const user = await requireUser(), { problem, on, again } = await searchParams, t = await getT();
  const [accounts, posts, saved, old] = await Promise.all([listAccounts(user.id), listPosts(user.id), listSaved(user.id), again ? getPost(user.id, String(again)).catch(() => null) : null]);
  const waiting = await Promise.all(posts.filter((p) => p.status === "waiting").map(async (p) => ({ ...p, timed: !!p.scheduled_at && +new Date(p.scheduled_at) > Date.now(), problem: await missing(p) })));
  const rest = posts.filter((p) => p.status !== "waiting"), usable = accounts.filter((a) => platform(a.platform)?.post && !a.reconnect);
  const moving = rest.some((p) => p.status === "publishing" || (p.status === "scheduled" && +new Date(p.scheduled_at!) < Date.now() + 60_000));
  const day = /^\d{4}-\d\d-\d\d$/.test(on ?? "") ? `${on}T09:00` : "";
  const ask = (title: string, list: typeof waiting) => list.length > 0 && <section><h2 className="cap">{t(title)} <span className="num">{list.length}</span></h2><div className="asks">
    {list.map((p) => <article className="group ask" id={p.id} key={p.id}>
      <div className="who"><Mark id={p.platform} /><div className="name"><strong>{DID[p.kind] ? t(DID[p.kind]) : p.handle}</strong><span>{DID[p.kind] && <>{p.handle}<br /></>}{t("Written by {name}", { name: p.source === "you" ? t("you") : p.source })}{p.timed && <><br /><LocalTime iso={new Date(p.scheduled_at!).toISOString()} /></>}</span></div></div>
      {p.target_text && <p className="quote">{p.options.link ? <a href={p.options.link} target="_blank" rel="noreferrer">{p.target_text}</a> : p.target_text}</p>}
      <Approval key={p.version} id={p.id} version={p.version} content={p.content} mine={p.source === "you"} timed={p.timed} when={p.timed ? new Date(p.scheduled_at!).toISOString() : ""} kind={p.kind} spec={spec(p.account_id, p.platform, p.handle, p.via)} problem={p.problem} options={{ ...p.options, media: p.media_id }} />
    </article>)}</div></section>;
  return <Shell at="app">{moving && <KeepFresh />}
    {!accounts.length ? <div className="column"><h1>{t("Welcome! Let's connect your first account.")}</h1>{problem && <p className="alert" role="alert">{t(String(problem).slice(0, 200))}</p>}
      <p className="lead">{t("Press Connect beside an account. To look around first, use the practice account.")}</p><AccountLists accounts={accounts} user={user} /></div>
    : <><h1>{t("Create")}</h1>{problem && <p className="alert" role="alert">{t(String(problem).slice(0, 200))}</p>}
      {ask("Waiting for your yes", waiting.filter((p) => p.source !== "you"))}
      {usable.length > 0 ? <><Studio key={usable.map((a) => a.id).join() + (old?.id ?? "") + day} accounts={usable.map((a) => spec(a.id, a.platform, a.handle, a.external_id))} saved={saved} start={{ content: old?.content ?? "", local: day }} />
        <p className="fine"><Link href="/ai">{t("Or let your AI write it")}</Link></p></> : <AccountLists accounts={accounts} user={user} />}
      {ask("Drafts", waiting.filter((p) => p.source === "you"))}
      {rest.length > 0 && <section className="sent-list"><h2 className="cap">{t("Your posts")}</h2><ul className="posts wall">
        {rest.map((p) => { const at = p.published_at ?? (p.status === "scheduled" ? p.scheduled_at : null), said = <p className="content">{p.options.title && <strong>{p.options.title}<br /></strong>}{p.content}</p>;
          return <li key={p.id} id={p.id}><div className={p.media_id ? "face" : "face type"} data-p={p.platform}>{p.media_id ? <Shot id={p.media_id} or={p.content ? said : <Icon name="photo" />} /> : p.content ? said : <Icon name={p.kind === "post" || p.kind === "reply" ? "comment" : p.kind} />}<Mark id={p.platform} /></div>
            <div className="name">{p.target_text && <p className="quote">{p.options.link ? <a href={p.options.link} target="_blank" rel="noreferrer">{p.target_text.replace("https://www.", "")}</a> : p.target_text}</p>}{p.media_id && said}
            <div className="meta"><span className={`tag ${p.status}`}>{t(p.status === "published" && p.kind !== "post" ? "Done" : LABEL[p.status])}</span>{DID[p.kind] && <span>{t(DID[p.kind])}</span>}{at && <LocalTime iso={new Date(at).toISOString()} />}<span>{p.handle}</span></div>
            <div className="meta does">{p.external_url && <a href={p.external_url} target="_blank" rel="noreferrer">{t("View")}</a>}{p.status === "published" && p.kind === "post" && p.content && <Link href={`/app?again=${p.id}`}>{t("Use again")}</Link>}{p.status === "scheduled" && <><RetryButton id={p.id} label="Edit" /><CancelButton id={p.id} /></>}{p.status === "failed" && <RetryButton id={p.id} />}</div>
            {p.error && <p className={p.status === "published" ? "todo" : "error"}>{t(p.error)}</p>}</div></li>; })}</ul></section>}</>}
  </Shell>;
}
