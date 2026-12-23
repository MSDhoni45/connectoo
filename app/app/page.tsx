import Link from "next/link";
import { Shell } from "@/components/shell";
import { Approval, CancelButton, ConnectButton, KeepFresh, LocalTime, RetryButton } from "@/components/ui";
import { deleteMe, disconnectAccount } from "@/app/actions";
import { listAccounts } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { PLATFORMS, platform, type Post } from "@/lib/platforms";
import { listPosts, missing } from "@/lib/posts";
import { getT } from "@/lib/i18n";
import { Mark } from "@/components/mark";
import { Studio } from "@/components/studio";

const LABEL: Record<Post["status"], string> = { waiting: "Waiting for you", scheduled: "Scheduled", publishing: "Going out now", published: "Posted", failed: "Not posted", check: "Please check", cancelled: "Cancelled" };
const DID: Record<string, string> = { reply: "Reply", like: "Like", comment: "Comment", share: "Share" };
const spec = (id: string, platformId: string, handle: string) => { const p = platform(platformId)!;
  return { id, platform: platformId, handle, max: p.post?.maxText ?? 0, acts: Object.fromEntries(Object.entries(p.acts ?? {}).map(([k, a]) => [k, a.max])), name: p.name, label: `${p.name} (${handle})`, image: !!p.post?.accepts.includes("image"), video: !!p.post?.accepts.includes("video"), required: p.post?.media === "required", details: !!p.post?.video }; };

export const maxDuration = 800;
export default async function Page({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const user = await requireUser(), { problem } = await searchParams, t = await getT();
  const [accounts, posts] = await Promise.all([listAccounts(user.id), listPosts(user.id)]);
  const waiting = await Promise.all(posts.filter((p) => p.status === "waiting").map(async (p) => ({ ...p, timed: !!p.scheduled_at && +new Date(p.scheduled_at) > Date.now(), problem: await missing(p) })));
  const rest = posts.filter((p) => p.status !== "waiting"), usable = accounts.filter((a) => platform(a.platform)?.post && !a.reconnect);
  const moving = rest.some((p) => p.status === "publishing" || (p.status === "scheduled" && +new Date(p.scheduled_at!) < Date.now() + 60_000));
  const real = accounts.length > 0;
  return <Shell at="app">
    {moving && <KeepFresh />}
    {problem && <p className="panel error" role="alert">{t(String(problem).slice(0, 200))}</p>}
    <div className="desk"><div className="work">
      {waiting.length > 0 && <section className="yours"><h2>{t("Waiting for your yes")} <span className="num">{waiting.length}</span></h2>
        {waiting.map((p) => <article className="panel ask" id={p.id} key={p.id}>
          <div className="who"><Mark id={p.platform} /><p className="meta">{p.handle}{DID[p.kind] && <><br /><strong>{t(DID[p.kind])}</strong></>}<br />{t("Written by {name}", { name: p.source === "you" ? t("you") : p.source })}{p.timed && <><br /><LocalTime iso={new Date(p.scheduled_at!).toISOString()} /></>}</p></div>
          {p.target_text && <p className="quote">{p.options.link ? <a href={p.options.link} target="_blank" rel="noreferrer">{p.target_text}</a> : p.target_text}</p>}
          <Approval key={p.version} id={p.id} version={p.version} content={p.content} timed={p.timed} kind={p.kind} spec={spec(p.account_id, p.platform, p.handle)} problem={p.problem} options={{ ...p.options, media: p.media_id }} />
        </article>)}</section>}

      {!real && <section className="start"><h1>{t("Welcome! Let's connect your first account.")}</h1><p className="lead">{t("Press Connect beside an account. To look around first, use the practice account.")}</p></section>}
      {usable.length > 0 && <section><h1>{t("What’s next?")}</h1><Studio key={usable.map((a) => a.id).join()} accounts={usable.map((a) => spec(a.id, a.platform, a.handle))} />
        <p><Link href="/ai">{t("Or let your AI write it")}</Link></p></section>}

      {rest.length > 0 && <section><h2>{t("Your posts")}</h2><ul className="posts">
        {rest.map((p) => { const at = p.published_at ?? (p.status === "scheduled" ? p.scheduled_at : null);
          return <li key={p.id} id={p.id}><Mark id={p.platform} /><div>{p.target_text && <p className="quote">{p.options.link ? <a href={p.options.link} target="_blank" rel="noreferrer">{p.target_text.replace("https://www.", "")}</a> : p.target_text}</p>}<p className="content">{p.options.title && <strong>{p.options.title}<br /></strong>}{p.content}</p>
            <div className="meta"><span className={`tag ${p.status}`}>{t(p.status === "published" && p.kind !== "post" ? "Done" : LABEL[p.status])}</span>{DID[p.kind] && <span>{t(DID[p.kind])}</span>}<span>{t(platform(p.platform)!.name)}</span>{at && <LocalTime iso={new Date(at).toISOString()} />}
              {p.external_url && <a href={p.external_url} target="_blank" rel="noreferrer">{t("View")}</a>}{p.status === "scheduled" && <CancelButton id={p.id} />}{p.status === "failed" && <RetryButton id={p.id} />}</div>
            {p.error && <p className="error">{t(p.error)}</p>}</div></li>; })}
      </ul></section>}
    </div>

    <aside><section><h2>{t("Your accounts")}</h2><ul className="accounts">
      {PLATFORMS.map((p) => { const a = accounts.find((x) => x.platform === p.id), ready = p.ready();
        const ending = a?.expires_at && !p.auth?.refresh && +new Date(a.expires_at) < Date.now() + 7 * 86400_000;
        return <li key={p.id} className={a && !a.reconnect ? "on" : ready || a ? "" : "soon"}><Mark id={p.id} /><div className="name"><strong>{t(p.name)}</strong><span>{!a ? (ready ? t(p.note) : t("Coming soon")) : a.reconnect ? t("Please connect again") : ending ? t("Connect again soon") : a.handle}</span></div>
          <div className="row">{ready && (!a || a.reconnect || ending) && <ConnectButton platform={p.id} label={a ? "Reconnect" : "Connect"} />}
            {a && <form action={disconnectAccount}><input type="hidden" name="id" value={a.id} /><button className="link">{t("Disconnect")}</button></form>}</div></li>; })}
    </ul></section>
    {user.is_owner && <p><Link href="/setup">Owner setup</Link></p>}
    <details><summary>{t("Delete my account")}</summary><form action={deleteMe} className="stack"><p>{t("This removes your account, posts and connections here for good. Posts already on other sites stay there.")}</p>
      <label className="check"><input type="checkbox" name="sure" required /> {t("Yes, delete everything")}</label><button className="btn danger">{t("Delete my account")}</button></form></details></aside></div>
  </Shell>;
}
