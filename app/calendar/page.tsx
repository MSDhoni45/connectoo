import { Calendar, QueueForm } from "@/components/calendar";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { calendarPosts } from "@/lib/posts";
import { getQueue } from "@/lib/queue";
export default async function Page() {
  const user = await requireUser("/calendar"), t = await getT(), [posts, queue] = await Promise.all([calendarPosts(user.id), getQueue(user.id)]);
  return <Shell at="calendar"><h1>{t("Calendar")}</h1><div className="two"><Calendar posts={posts.map((p) => ({ id: p.id, iso: new Date(p.published_at ?? p.scheduled_at!).toISOString(), text: p.options.title || p.content || p.target_text || "", platform: p.platform, status: p.status }))} />
    <section><h2 className="cap">{t("Your posting times")}</h2><QueueForm days={queue.days} times={queue.times} /></section></div></Shell>;
}
