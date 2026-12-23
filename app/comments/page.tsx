import Link from "next/link";
import { Mark } from "@/components/mark";
import { Shell } from "@/components/shell";
import { HideButton, LocalTime, ReplyForm } from "@/components/ui";
import { listAccounts } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { platform } from "@/lib/platforms";
import { listComments, UserError } from "@/lib/posts";
export const maxDuration = 300;
export default async function Page() {
  const user = await requireUser("/comments"), t = await getT();
  const accounts = (await listAccounts(user.id)).filter((a) => platform(a.platform, a.external_id)?.comments);
  const groups = await Promise.all(accounts.map(async (a) => {
    try { return { a, comments: await listComments(user.id, a.id) }; }
    catch (e) { return { a, comments: [], error: e instanceof UserError ? e.message : "Comments could not be loaded." }; }
  }));
  return <Shell at="comments"><div className="column"><h1>{t("Inbox")}</h1>
    {!groups.length && <div className="group blank"><h2>{t("Answer everyone from here")}</h2><p>{t("Connect Bluesky, Mastodon, Instagram, Threads or YouTube to read and answer comments. Other platforms do not share them with apps like this one.")}</p><Link className="btn" href="/accounts">{t("Add an account")}</Link></div>}
    {groups.map(({ a, comments, error }) => <section key={a.id}><h2 className="cap">{t(platform(a.platform)?.name ?? "")} <span className="meta">{a.handle}</span></h2>
      {error ? <p className="alert">{t(error)}</p> : !comments.length && <p className="group">{t("No comments yet.")}</p>}
      {comments.map((c) => <article className="group talk" key={c.id}><div className="who"><Mark id={a.platform} /><div className="name"><h3>{c.author}</h3><span>{c.at && <LocalTime iso={c.at} />} {/^https:\/\/[^\s"<>]+$/.test(c.on) && <a href={c.on} target="_blank" rel="noreferrer">{t("See the post")}</a>}</span></div></div>
        <p className="bubble">{c.text}</p><ReplyForm account={a.id} comment={c.id} />{platform(a.platform, a.external_id)?.hide && <HideButton account={a.id} comment={c.id} />}</article>)}</section>)}
  </div></Shell>;
}
