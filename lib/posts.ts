import { context, using } from "./accounts";
import type { Comment, Options } from "./adapters/types";
import { newId } from "./auth";
import { DAILY_POST_LIMIT, postingPaused } from "./config";
import { q, withinLimit } from "./db";
import { msg, PublishError, UserError } from "./errors";
import { setAlarm } from "./alarm";
import { loadSettings } from "./settings";
import { getMedia, type Media } from "./media";
import { readLink, fits, type Act } from "./links";
import { isVia } from "./adapters/bridge";
import { platform, type Post } from "./platforms";
export { UserError };

const SELECT = `SELECT p.*, a.platform, a.handle, a.external_id AS via FROM posts p JOIN accounts a ON a.id = p.account_id`;
export const listPosts = (userId: string) => q<Post>(`${SELECT} WHERE p.user_id = $1 ORDER BY p.created_at DESC LIMIT 50`, [userId]);
export async function getPost(userId: string, id: string) {
  const [p] = await q<Post>(`${SELECT} WHERE p.id = $1 AND p.user_id = $2`, [id, userId]);
  if (!p) throw new UserError("That post was not found.");
  return p;
}

function checkTime(when?: string | null) {
  if (!when) return null;
  const d = new Date(when);
  if (isNaN(+d)) throw new UserError("That date was not understood.");
  if (+d < Date.now() - 60_000) throw new UserError("That time is in the past.");
  if (+d > Date.now() + 366 * 86400_000) throw new UserError("Posts can be scheduled up to a year ahead.");
  return d.toISOString();
}
function checkText(text: string, platformId: string, kind: Post["kind"], via?: string | null) {
  const t = text.trim(), act = kind === "post" || kind === "reply" ? null : platform(platformId, via)?.acts?.[kind];
  if (act?.max === 0) return "";
  const max = kind === "reply" ? 1000 : kind === "post" ? platform(platformId, via)?.post?.maxText ?? 0 : act?.max ?? 0;
  if (!max) throw new UserError("This account cannot take posts.");
  if (t.length > max) throw new UserError(msg("That is too long for {p}. The limit is {n} characters.", { p: platform(platformId, via)!.name, n: max }));
  if (platformId === "youtube" && kind === "post" && /[<>]/.test(t)) throw new UserError("YouTube does not allow < or >.");
  return t;
}
function checkOptions(o: Options = {}, platformId = "", via?: string | null): Options {
  const title = o.title?.trim() || undefined;
  if (title && (title.length > 100 || /[<>]/.test(title))) throw new UserError("The title can have up to 100 characters, without < or >.");
  if (o.visibility && !["private", "unlisted", "public"].includes(o.visibility)) throw new UserError("Choose who can see the video.");
  return { title, visibility: o.visibility, kids: !!o.kids, ai: !!o.ai, link: o.link, more: Array.isArray(o.more) && o.more.length ? [...new Set(o.more)].slice(0, 9) : undefined, first: (platform(platformId, via)?.first && o.first?.trim().slice(0, 1000)) || undefined, story: (platformId === "instagram" && o.story) || undefined };
}
/** What still has to be fixed before this can go out, or null. */
export async function missing(p: Post): Promise<string | null> {
  const spec = platform(p.platform, p.via), m = await getMedia(p.media_id, p.user_id);
  if (!spec?.ready()) return msg("{p} is not available right now.", { p: spec?.name ?? p.platform });
  if (p.kind === "reply") return p.content ? null : "Write something first.";
  if (p.kind !== "post") return !spec.acts?.[p.kind] ? msg("{p} does not let apps do that.", { p: spec.name }) : p.kind === "comment" && !p.content ? "Write something first." : null;
  if (!spec.post) return "This account cannot take posts.";
  if (p.media_id && !m) return "The photo or video is gone. Please add it again.";
  if (spec.post.media === "required" && !m) return msg(spec.post.accepts.length > 1 ? "{p} needs a photo or video." : "{p} needs a video.", { p: spec.name });
  if (m && !spec.post.accepts.includes(m.mime.startsWith("image/") ? "image" : "video")) return msg(m.mime.startsWith("image/") ? "{p} posts here cannot include a photo." : "{p} posts here cannot include a video.", { p: spec.name });
  if (spec.post.video && !p.options.title) return "YouTube needs a title.";
  if (!p.content && !m) return "Write something first.";
  const files = [m, ...(await Promise.all((p.options.more ?? []).map((id) => getMedia(id, p.user_id))))];
  if (m && files.some((f) => !f)) return "The photo or video is gone. Please add it again.";
  if (files.length > 1 && files.some((f) => !f!.mime.startsWith("image/"))) return "Add several photos, or one video.";
  if (files.length > (spec.post.photos ?? 1)) return msg("{p} allows up to {n} photos.", { p: spec.name, n: spec.post.photos ?? 1 });
  if (p.options.first && spec.first && spec.acts?.comment && p.options.first.length > spec.acts.comment.max) return msg("That is too long for {p}. The limit is {n} characters.", { p: spec.name, n: spec.acts.comment.max });
  if (p.options.story && files.length > 1) return "A story can have one photo or video.";
  const rule = spec.check?.(p.content, m ? (files as Media[]) : []);
  if (rule) return rule;
  if (p.platform === "instagram" && ((p.content.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0) > 30 || (p.content.match(/@[\w.]+/g)?.length ?? 0) > 20)) return "Instagram allows up to 30 hashtags and 20 mentions.";
  return null;
}

type Input = { accountId: string; content: string; when?: string | null; source: string; options?: Options; mediaId?: string | null; reply?: Comment; act?: { kind: Act; id: string; about: string } };
export async function createPost(userId: string, i: Input) {
  const [acc] = await q(`SELECT platform, external_id FROM accounts WHERE id = $1 AND user_id = $2`, [i.accountId, userId]);
  if (!acc) throw new UserError("Connect an account first.");
  const kind = i.act?.kind ?? (i.reply ? "reply" : "post"), content = checkText(i.content, acc.platform, kind, acc.external_id), when = checkTime(i.when), options = checkOptions(i.options, acc.platform, acc.external_id);
  for (const id of [i.mediaId, ...(i.options?.more ?? [])]) if (id && !(await getMedia(id, userId))) throw new UserError("That photo or video was not found.");
  if (!(await withinLimit(`draft:${userId}`, 300, 86400))) throw new UserError("You have made a lot of drafts today. Please try tomorrow.");
  const id = newId("post");
  await q(`INSERT INTO posts (id, user_id, account_id, content, scheduled_at, source, options, media_id, kind, target_id, target_text) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)`,
    [id, userId, i.accountId, content, when, i.source, JSON.stringify(options), i.mediaId ?? null, kind, i.act?.id ?? i.reply?.id ?? null, (i.act?.about ?? (i.reply ? `${i.reply.author}: ${i.reply.text}` : null))?.slice(0, 1000) ?? null]);
  return getPost(userId, id);
}
/** Any edit sends the post back to "waiting", which cancels an earlier approval. */
export async function editPost(userId: string, id: string, i: { content?: string; when?: string | null; options?: Options; mediaId?: string | null }) {
  const p = await getPost(userId, id);
  for (const id of [i.mediaId, ...(i.options?.more ?? [])]) if (id && !(await getMedia(id, userId))) throw new UserError("That photo or video was not found.");
  const rows = await q(
    `UPDATE posts SET content = $3, scheduled_at = $4, options = $5::jsonb, media_id = $6, status = 'waiting', error = NULL, version = version + 1, updated_at = now()
     WHERE id = $1 AND user_id = $2 AND version = $7 AND status IN ('waiting','scheduled','failed') RETURNING id`,
    [id, userId, i.content === undefined ? p.content : checkText(i.content, p.platform, p.kind, p.via), i.when !== undefined ? checkTime(i.when) : p.scheduled_at && +new Date(p.scheduled_at) > Date.now() ? p.scheduled_at : null, // a time that has passed no longer counts
      JSON.stringify(i.options ? checkOptions({ ...p.options, ...i.options }, p.platform, p.via) : p.options), i.mediaId === undefined ? p.media_id : i.mediaId, p.version]);
  if (!rows.length) throw new UserError("This post can no longer be changed.");
  return getPost(userId, id);
}
export async function cancelPost(userId: string, id: string) {
  const rows = await q(`UPDATE posts SET status = 'cancelled', version = version + 1, updated_at = now()
     WHERE id = $1 AND user_id = $2 AND status IN ('waiting','scheduled','failed') RETURNING id`, [id, userId]);
  if (!rows.length) throw new UserError("This post can no longer be cancelled.");
}

export const NO_REPEAT = "X does not allow the same post from several of your accounts. Write different text for each one.";
export const sameWords = (t: string) => t.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** X forbids saying the same thing, or sharing the same post, from several accounts one person runs. */
async function repeated(p: Post) {
  if (p.platform !== "x") return false;
  const others = await q<Post>(`SELECT p.* FROM posts p JOIN accounts a ON a.id = p.account_id WHERE p.user_id = $1 AND a.platform = 'x' AND p.account_id <> $2
    AND p.status IN ('scheduled','publishing','published','check') AND p.updated_at > now() - interval '30 days'`, [p.user_id, p.account_id]);
  return others.some((o) => (p.target_id ? o.target_id === p.target_id && o.kind === p.kind : !o.target_id && !!sameWords(p.content) && sameWords(o.content) === sameWords(p.content)));
}
/** Called ONLY from the website, never from an AI tool. The version must match what the person saw on screen. */
export async function approvePost(userId: string, id: string, version: number) {
  if (postingPaused()) throw new UserError("Posting is paused for everyone right now. Please try later.");
  const p = await getPost(userId, id);
  const changed = "This post changed since you opened it. Please check it again.";
  if (p.status !== "waiting" || p.version !== version) throw new UserError(changed);
  const problem = await missing(p);
  if (problem) throw new UserError(problem);
  if (await repeated(p)) throw new UserError(NO_REPEAT);
  await context(userId, p.account_id); // tells them now, not later, if the account needs reconnecting
  if (!(await withinLimit(`post:${userId}`, DAILY_POST_LIMIT, 86400))) throw new UserError(msg("You reached today's limit of {n} posts.", { n: DAILY_POST_LIMIT }));
  const rows = await q(`UPDATE posts SET status = 'scheduled', scheduled_at = CASE WHEN scheduled_at > now() THEN scheduled_at ELSE now() END, updated_at = now()
     WHERE id = $1 AND user_id = $2 AND version = $3 AND status = 'waiting' RETURNING id`, [id, userId, version]);
  if (!rows.length) throw new UserError(changed);
  await setAlarm().catch(() => console.error("alarm not saved"));
}

/** Takes one due post at a time in a single step, so two workers can never publish it twice. */
export async function publishDue(onlyId?: string) {
  await loadSettings();
  let done = 0;
  // A post stuck mid-publish may already be live, so ask the person instead of retrying.
  await q(`UPDATE posts SET status = 'check', error = 'We could not confirm this went out. Check the account before posting again.', updated_at = now()
           WHERE status = 'publishing' AND updated_at < now() - interval '30 minutes'`);
  while (!postingPaused() && done < 20) {
    const [due] = await q<{ id: string }>(
      `UPDATE posts SET status = 'publishing', updated_at = now()
       WHERE id = (SELECT id FROM posts WHERE status = 'scheduled' AND scheduled_at <= now() AND ($1::text IS NULL OR id = $1)
                   ORDER BY scheduled_at LIMIT 1 FOR UPDATE SKIP LOCKED) AND status = 'scheduled' RETURNING id`, [onlyId ?? null]);
    if (!due) break;
    done++;
    const [p] = await q<Post>(`${SELECT} WHERE p.id = $1`, [due.id]);
    if (!p) continue;
    let url: string | undefined, ref: string | undefined, note: string | null = null, todo: string | undefined;
    try {
      const problem = await missing(p);
      if (problem) throw new PublishError(problem, true);
      if (p.platform === "youtube" && !isVia(p.via) && p.kind === "post" && !(await withinLimit("youtube-uploads", 95, 86400)))
        throw new PublishError("Too many people are uploading to YouTube today. Please try again tomorrow.", true);
      // Likes, comments and replies each use a slice of the daily allowance Google gives the whole site.
      if (p.platform === "youtube" && !isVia(p.via) && p.kind !== "post" && !(await withinLimit("youtube-actions", 150, 86400))) throw new PublishError("Too many people are using YouTube here today. Please try again tomorrow.", true);
      const spec = platform(p.platform, p.via)!, media = await getMedia(p.media_id, p.user_id);
      await using(p.user_id, p.account_id, async (c) => {
        if (p.kind === "reply") await spec.reply!(p.target_id!, p.content, c);
        else if (p.kind !== "post") url = (await spec.acts![p.kind]!.run({ id: p.target_id!, url: p.options.link! }, p.content, c))?.url ?? p.options.link;
        else {
          const files = media ? [media, ...((await Promise.all((p.options.more ?? []).map((id) => getMedia(id, p.user_id)))).filter(Boolean) as Media[])] : [];
          ({ url, ref, note: todo } = await spec.publish!({ id: p.id, text: p.content, options: p.options, media, files }, c));
          // The post is live now, so a problem with its first comment must not make it look unsent.
          if (p.options.first && spec.first && ref && !p.options.story) await spec.first(ref, p.options.first, c).catch(() => { note = "The post is live, but its first comment did not go through."; });
        }
      });
    } catch (e) {
      const known = e instanceof PublishError;
      if (!known) console.error("publish failed", p.platform, e instanceof Error ? e.name : "error");
      await q(`UPDATE posts SET status = $2, error = $3, updated_at = now() WHERE id = $1`,
        [p.id, known && e.certain ? "failed" : "check", known ? e.message : "Something went wrong. Check the account before posting again."]);
      continue;
    }
    await q(`UPDATE posts SET status = 'published', external_url = $2, external_ref = $3, published_at = now(), error = $4, updated_at = now() WHERE id = $1`, [p.id, url ?? null, ref ?? null, note ?? todo ?? null]);
  }
  return done;
}

/** Everything with a date, for the calendar. */
export const calendarPosts = (userId: string) => q<Post>(`${SELECT} WHERE p.user_id = $1 AND p.status <> 'cancelled' AND COALESCE(p.published_at, p.scheduled_at) > now() - interval '100 days' ORDER BY COALESCE(p.published_at, p.scheduled_at) LIMIT 1000`, [userId]);
export async function listComments(userId: string, accountId: string) {
  return using(userId, accountId, async (c) => {
    const read = platform(c.account.platform, c.account.external_id)?.comments;
    if (!read) throw new UserError(msg("{p} does not let apps read comments here.", { p: platform(c.account.platform, c.account.external_id)?.name ?? "" }));
    return (await read(c)).filter((x) => x.author !== c.account.handle); // not the person's own words
  });
}
/** Looks the comment up again, so the person always sees the real comment they are answering. */
export async function draftReply(userId: string, accountId: string, commentId: string, text: string, source: string) {
  const comment = (await listComments(userId, accountId)).find((c) => c.id === commentId);
  if (!comment) throw new UserError("That comment was not found.");
  if (!text.trim()) throw new UserError("Write something first.");
  return createPost(userId, { accountId, content: text, source, reply: comment });
}

/** A like, comment or share on someone else's post. It waits for a yes like everything else. */
export async function draftAct(userId: string, i: { accountId: string; kind: Act; link: string; text?: string; when?: string | null; source: string }) {
  const link = readLink(i.link);
  if (!link) throw new UserError("That link was not understood. Copy it again from the app or website.");
  const about = await using(userId, i.accountId, async (c) => {
    const p = platform(c.account.platform, c.account.external_id)!;
    if (!p.acts?.[i.kind]) throw new UserError(msg("{p} does not let apps do that.", { p: p.name }));
    if (!fits(p.id, i.kind, i.link)) throw new UserError("That link was not understood. Copy it again from the app or website.");
    return p.describe && link.site === p.id ? p.describe(link.id, c) : link.url;
  });
  if (i.kind === "comment" && !i.text?.trim()) throw new UserError("Write something first.");
  return createPost(userId, { accountId: i.accountId, content: i.text ?? "", when: i.when, source: i.source, options: { link: link.url }, act: { kind: i.kind, id: link.id, about } });
}
/** Only from the website: hiding is never offered to an AI app. */
export async function hideComment(userId: string, accountId: string, commentId: string) {
  if (!(await listComments(userId, accountId)).some((c) => c.id === commentId)) throw new UserError("That comment was not found.");
  await using(userId, accountId, async (c) => { await platform(c.account.platform, c.account.external_id)!.hide!(commentId, c); });
}
