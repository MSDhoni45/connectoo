import { Shell } from "@/components/shell";
import { HideButton, LocalTime, ReplyForm } from "@/components/ui";
import { listAccounts } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { Mark } from "@/components/mark";
import { platform } from "@/lib/platforms";
import { getT } from "@/lib/i18n";
import { listComments, UserError } from "@/lib/posts";
export const maxDuration = 300;
export default async function Page() {
  const user = await requireUser("/comments"), t = await getT();
  const accounts = (await listAccounts(user.id)).filter((a) => platform(a.platform)?.comments);
  const groups = await Promise.all(accounts.map(async (a) => {
    try { return { a, comments: await listComments(user.id, a.id) }; }
    catch (e) { return { a, comments: [], error: e instanceof UserError ? e.message : "Comments could not be loaded." }; }
  }));
  return <Shell at="comments"><h1>{t("Comments")}</h1>
    {!groups.length && <p className="lead">{t("Connect Instagram or YouTube to read and answer comments. LinkedIn does not share them with apps like this one.")}</p>}
    {groups.map(({ a, comments, error }) => <section key={a.id}><h2 className="with"><Mark id={a.platform} />{t(platform(a.platform)?.name ?? "")}</h2>
      {error ? <p className="error">{t(error)}</p> : !comments.length && <p>{t("No comments yet.")}</p>}
      {comments.map((c) => <article className="panel talk" key={c.id}><h3>{c.author}</h3><p className="content">{c.text}</p>
        <p className="meta">{c.at && <LocalTime iso={c.at} />} {/^https:\/\/www\.(instagram|youtube)\.com\//.test(c.on) && <a href={c.on} target="_blank" rel="noreferrer">{t("See the post")}</a>}</p>
        <ReplyForm account={a.id} comment={c.id} />{platform(a.platform)?.hide && <HideButton account={a.id} comment={c.id} />}</article>)}</section>)}
  </Shell>;
}
