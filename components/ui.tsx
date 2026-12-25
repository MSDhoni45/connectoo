"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addKey, approve, becomeOwner, cancel, compose, connect, edit, enter, hide, removeKey, reply, retry, saveKeys, testAccount, testEmail, type Entry, type State } from "@/app/actions";
import { useT } from "@/components/language";
import { island } from "@/components/island";
import { GroupSheet, WordsSheet } from "@/components/sheet";
import type { Group, Words } from "@/lib/saved";
import { Icon, Mark } from "@/components/mark";
import { Handset } from "@/components/handset";
import type { Act } from "@/lib/links";
import { upload } from "@vercel/blob/client";

const none: State = {};
export function Err({ s }: { s: State }) { const { t } = useT(); return s.error ? <p className="error" role="alert">{t(s.error)}</p> : null; }

export type Spec = { id: string; platform: string; handle: string; max: number; photos: number; first: boolean; story: boolean; acts: Partial<Record<Act, number>>; name: string; label: string; image: boolean; video: boolean; required: boolean; details: boolean };
const VIDEO_MB = 100;
type Defaults = { title?: string; visibility?: string; kids?: boolean; ai?: boolean; media?: string | null; more?: string[]; first?: string; story?: boolean };
const files = (o: Defaults) => (o.media ? [o.media, ...(o.more ?? [])] : []);

/** Turns any photo into a JPEG the platforms accept, and adds white edges if Instagram would refuse its shape. */
async function preparePhoto(file: File, fit: boolean) {
  const img = await createImageBitmap(file).catch(() => { throw new Error("That photo could not be opened. Try a JPG or PNG."); });
  const scale = Math.min(1, 1440 / img.width, 1800 / img.height), w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const c = document.createElement("canvas");
  c.width = fit ? Math.max(w, Math.ceil(h * 0.8)) : w; c.height = fit ? Math.max(h, Math.ceil(w / 1.91)) : h;
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("That photo could not be opened."))), "image/jpeg", 0.9));
}
const SHAPE = { square: "Square", tall: "Tall", wide: "Wide" };
function MediaPicker({ image, video, fit, required, max, value, onBusy, onChange }: { image: boolean; video: boolean; fit: boolean; required: boolean; max: number; value: string[]; onBusy: (b: boolean) => void; onChange: (ids: string[]) => void }) {
  const { t, blob } = useT();
  const [state, set] = useState<{ busy?: boolean; error?: string }>({}), [kinds, setKinds] = useState<Record<string, string>>({});
  const [parts, setParts] = useState(value), [one, setOne] = useState({ on: false, shape: "square", border: true }), turn = useRef(0), made = useRef("");
  useEffect(() => { if (parts.length > max && !one.on && !blob && !state.busy) use(parts); }, [max]); // eslint-disable-line
  const most = image && !blob ? Math.max(max, 10) : max;
  /** Keeps the person's own photos, and hands on either those or one picture made of them. */
  async function use(list: string[], look = one) {
    const mine = ++turn.current, on = list.length > 1 && !blob && (look.on || list.length > max);
    setParts(list); setOne({ ...look, on });
    if (!on) { set({}); onBusy(false); return onChange(list); }
    set({ busy: true }); onBusy(true);
    try {
      const r = await (await fetch("/api/media/collage", { method: "POST", body: JSON.stringify({ ids: list, shape: look.shape, border: look.border, old: made.current || undefined }) })).json().catch(() => ({ error: "That did not work. Please try again." }));
      if (mine !== turn.current) return;
      if (r.error) throw new Error(r.error);
      made.current = r.id; onChange([r.id]); set({});
    } catch (e) { if (mine === turn.current) { setOne({ ...look, on: false }); onChange(list); set({ error: (e as Error).message }); } } finally { if (mine === turn.current) onBusy(false); }
  }
  const add = image && video ? "Add a photo or video" : image ? "Add a photo" : "Add a video", isVideo = parts.some((id) => kinds[id]?.startsWith("video/"));
  async function send(file: File) {
    const isPhoto = file.type.startsWith("image/");
    const body = isPhoto ? await preparePhoto(file, fit) : file, lost = { error: "The upload did not finish. Please try again." };
    let res: Response;
    if (blob) {
      if (!isPhoto && file.size > VIDEO_MB * 1024 ** 2) throw new Error(`That file is too big. Videos can be up to {n} MB.\u0001{"n":${VIDEO_MB}}`);
      const id = `med_${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
      await upload(`media/${id}`, body, { access: "private", handleUploadUrl: "/api/media/blob", contentType: isPhoto ? "image/jpeg" : file.type || "video/mp4", multipart: body.size > 20 * 1024 ** 2 }).catch(() => { throw new Error(lost.error); });
      res = await fetch("/api/media/finish", { method: "POST", body: JSON.stringify({ id }) });
    } else res = await fetch("/api/media", { method: "POST", body });
    const r = await res.json().catch(() => lost);
    if (r.error) throw new Error(r.error);
    return r as { id: string; mime: string };
  }
  async function pick(list: File[]) {
    if (!list.length) return;
    set({ busy: true }); onBusy(true);
    let now = parts;
    try {
      for (const f of list) { const r = await send(f), clip = r.mime.startsWith("video/");
        setKinds((k) => ({ ...k, [r.id]: r.mime })); now = clip || isVideo ? [r.id] : [...now, r.id].slice(0, Math.max(1, most)); setParts(now); if (clip) break; }
      await use(now);
    } catch (e) { onChange(now.length > max ? now.slice(0, max) : now); setParts(now.length > max ? now.slice(0, max) : now); set({ error: (e as Error).message }); onBusy(false); }
  }
  return <div className="photos">
    <input type="hidden" name="media" value={value.join(",")} />
    {parts.length > 1 && !isVideo && !blob && <div className="switch" role="group" aria-label={t("How should the photos look?")}>{([[false, "Separate photos"], [true, "One collage"]] as const).map(([on, label]) => <button type="button" key={label} aria-pressed={one.on === on} disabled={state.busy || (!on && parts.length > max)} onClick={() => use(parts, { ...one, on })}>{t(label)}</button>)}</div>}
    {one.on && value.length === 1 && value[0] !== parts[0] && <img className={`collage${state.busy ? " wait" : ""}`} src={`/api/media/${value[0]}`} alt={t("Your collage")} />}
    {one.on && <div className="looks"><div className="chips" role="group" aria-label={t("Shape")}>{(Object.keys(SHAPE) as (keyof typeof SHAPE)[]).map((x) => <button type="button" key={x} aria-pressed={one.shape === x} disabled={state.busy} onClick={() => use(parts, { ...one, shape: x })}>{t(SHAPE[x])}</button>)}<button type="button" aria-pressed={one.border} disabled={state.busy} onClick={() => use(parts, { ...one, border: !one.border })}>{t("White borders")}</button></div></div>}
    {parts.length > 0 && <ul className={one.on ? "small" : ""}>{parts.map((id, i) => <li key={id}><Preview id={id} kind={kinds[id]} />{i > 0 && !isVideo && <button type="button" className="round back earlier" aria-label={t("Move earlier")} disabled={state.busy} onClick={() => use(parts.with(i, parts[i - 1]).with(i - 1, id))} />}<button type="button" className="round drop" aria-label={t("Remove")} disabled={state.busy} onClick={() => use(parts.filter((x) => x !== id))} /></li>)}</ul>}
    {(parts.length < most || isVideo || !parts.length) && <label className="add file"><Icon name="photo" /><span>{state.busy ? t(one.on ? "Making your collage…" : "Uploading…") : t(parts.length && !isVideo ? "Add more" : isVideo ? "Change video" : add)}</span>
      <input type="file" multiple={image && most > 1} accept={[image && "image/*", video && "video/mp4,video/quicktime"].filter(Boolean).join(",")} disabled={state.busy} onChange={(e) => { pick([...(e.target.files ?? [])]); e.target.value = ""; }} />{required && !parts.length && <small>{t("Needed")}</small>}</label>}
    {state.error && <p className="error" role="alert">{t(state.error)}</p>}
  </div>;
}
export function Preview({ id, kind }: { id: string; kind?: string }) {
  const { t } = useT(); 
  const [video, setVideo] = useState(!!kind?.startsWith("video/"));
  useEffect(() => { if (kind) setVideo(kind.startsWith("video/")); }, [kind]);
  return video ? <video className="media" src={`/api/media/${id}`} controls preload="metadata" aria-label={t("Your video")} />
    : <img className="media" src={`/api/media/${id}`} alt={t("Your photo")} onError={() => setVideo(true)} />;
}
function VideoDetails({ d }: { d: Defaults }) {
  const { t } = useT(); 
  return <fieldset className="stack"><legend>{t("For YouTube")}</legend>
    <label htmlFor="title">{t("Video title")}</label><input id="title" name="title" maxLength={100} required defaultValue={d.title} />
    <label htmlFor="visibility">{t("Who can see it?")}</label><select id="visibility" name="visibility" defaultValue={d.visibility ?? "private"}><option value="private">{t("Only me")}</option><option value="unlisted">{t("Anyone with the link")}</option><option value="public">{t("Everyone")}</option></select>
    <label htmlFor="kids">{t("Is it made for children?")}</label><select id="kids" name="kids" defaultValue={d.kids ? "yes" : "no"}><option value="no">{t("No")}</option><option value="yes">{t("Yes")}</option></select>
    <p className="meta">{t("By posting you agree to the YouTube Terms of Service.")} <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">youtube.com/t/terms</a></p></fieldset>;
}
function Ai({ on }: { on?: boolean }) { const { t } = useT(); return <label className="check"><span>{t("The photo or video was made or changed with AI")}</span><input type="checkbox" name="ai" defaultChecked={on} /></label>; }
const Story = ({ on }: { on?: boolean }) => { const { t } = useT(); return <label className="check"><span>{t("Post it as a story on Instagram")}<small>{t("Stories do not show your text.")}</small></span><input type="checkbox" name="story" defaultChecked={on} /></label>; };
const First = ({ text }: { text?: string }) => { const { t } = useT(); return <div className="field"><label htmlFor="first">{t("First comment (optional)")}</label><textarea id="first" name="first" rows={1} maxLength={1000} defaultValue={text} placeholder={t("Good for links and hashtags")} /></div>; };
const localInput = (iso: string) => { const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

export function Composer({ accounts, saved, start }: { accounts: Spec[]; saved: { groups: Group[]; texts: Words[] }; start: { content: string; local: string } }) {
  const { t } = useT();
  const [s, act, busy] = useActionState(compose, none);
  const [picked, setPicked] = useState<string[]>([accounts[0].id]);
  const [when, setWhen] = useState<"now" | "queue" | "later">(start.local ? "later" : "now"), [local, setLocal] = useState(start.local), [content, setContent] = useState(start.content);
  const [each, setEach] = useState(false), [own, setOwn] = useState<Record<string, string>>({}), [tz, setTz] = useState("UTC");
  const [media, setMedia] = useState<string[]>([]), [uploading, setUploading] = useState(false), [round, setRound] = useState(0);
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const [sheet, setSheet] = useState<"groups" | "texts" | null>(null), last = useRef("");
  useEffect(() => { if (s.ok) { island(t(last.current === "draft" ? "Draft saved" : when === "later" ? "Scheduled" : when === "queue" ? "Added to your queue" : "On its way"), chosen.map((a) => a.platform)); setContent(""); setWhen("now"); setLocal(""); setMedia([]); setEach(false); setOwn({}); setRound((r) => r + 1); } }, [s.ok]);
  const [cleared, clear] = useState<State>(none); // an old error goes away once the person changes something
  const chosen = accounts.filter((a) => picked.includes(a.id)), twin = (a: Spec) => accounts.some((b) => b.id !== a.id && b.platform === a.platform), label = (a: Spec) => (twin(a) ? `${t(a.name)} ${a.handle}` : t(a.name)), split = each && chosen.length > 1, words = (a: Spec) => (split ? own[a.id] ?? content : content);
  const limit = Math.min(...chosen.map((a) => a.max)), count = [...content].length, left = (n: number, max: number) => <span className={n > max ? "count over" : "count"} aria-hidden="true">{max - n}</span>;
  const image = chosen.every((a) => a.image), video = chosen.every((a) => a.video), iso = when === "later" && local ? new Date(local).toISOString() : "", off = busy || uploading || !chosen.length || !(image || video);
  const [facing, face] = useState(""), shown = chosen.find((a) => a.id === facing) ?? chosen[0] ?? accounts[0];
  const same = (ids: string[]) => ids.length === picked.length && ids.every((id) => picked.includes(id)), groups = saved.groups.map((g) => ({ ...g, ids: g.ids.filter((id) => accounts.some((a) => a.id === id)) })).filter((g) => g.ids.length);
  return (<>
    <form action={act} className="compose" key={round} onSubmit={(e) => { last.current = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? ""; }}>
      <div className="make"><fieldset><legend className="cap">{t("Post to")}</legend>
      {accounts.length > 1 && <div className="chips"><button type="button" aria-pressed={same(accounts.map((a) => a.id))} onClick={() => setPicked(same(accounts.map((a) => a.id)) ? [] : accounts.map((a) => a.id))}>{t("All")}</button>{groups.map((g) => <button type="button" key={g.id} aria-pressed={same(g.ids)} onClick={() => setPicked(g.ids)}>{g.name}</button>)}<button type="button" onClick={() => setSheet("groups")}><Icon name="plus" />{t("Groups")}</button></div>}<div className="apps">{accounts.map((a) => <label key={a.id}><input type="checkbox" name="account" value={a.id} checked={picked.includes(a.id)}
        onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} /><Mark id={a.platform} /><strong>{t(a.name)}</strong><small>{a.handle}</small></label>)}</div></fieldset>
      <div className="group paper">
        <div hidden={split}><div className="between"><label htmlFor="content">{t("What do you want to say?")}</label>{chosen.length > 0 && left(count, limit)}</div>
          <textarea id="content" name="content" className="big" rows={4} maxLength={5000} value={content} onChange={(e) => setContent(e.target.value)} /></div>
        {split && chosen.map((a) => <div className="field" key={a.id}><div className="between"><label htmlFor={`t-${a.id}`}>{label(a)}</label>{left([...words(a)].length, a.max)}</div><textarea id={`t-${a.id}`} name={`text_${a.id}`} rows={3} maxLength={5000} value={words(a)} onChange={(e) => setOwn({ ...own, [a.id]: e.target.value })} /></div>)}
        <button type="button" className="add" onClick={() => setSheet("texts")}><Icon name="post" /><span>{t("Saved texts")}</span></button>
        {chosen.length > 0 && (image || video
          ? <MediaPicker image={image} video={video} fit={chosen.some((a) => a.story)} max={Math.min(...chosen.map((a) => a.photos))} required={chosen.some((a) => a.required)} value={media} onBusy={setUploading} onChange={(ids) => { setMedia(ids); clear(s); }} />
          : <p className="error">{t("These accounts need different things. Please post to them separately.")}</p>)}
      </div>
      {chosen.some((a) => a.details) && <VideoDetails d={{}} />}
      {(chosen.length > 1 || media.length > 0 || chosen.some((a) => a.first)) && <div className="group rows">
        {chosen.length > 1 && <label className="check"><span>{t("Different text for each account")}</span><input type="checkbox" checked={each} onChange={(e) => setEach(e.target.checked)} /></label>}
        {media.length === 1 && chosen.some((a) => a.story) && <Story />}{media.length > 0 && <Ai />}{chosen.some((a) => a.first) && <First />}</div>}
      </div><div className="side"><div className={chosen.some((a) => words(a).trim()) || media.length ? "previews" : "previews none"}><small>{t("How it will look")}</small>{chosen.length > 1 && <div className="faces" role="group" aria-label={t("How it will look")}>{chosen.map((a) => <button type="button" key={a.id} aria-pressed={a.id === shown.id} aria-label={`${t("How it will look")}: ${label(a)}`} onClick={() => face(a.id)}><Mark id={a.platform} /></button>)}</div>}<div aria-hidden="true"><Handset><Look who={shown} text={words(shown)} media={media[0] ?? null} /></Handset></div></div>
      <div className="switch three" role="group" aria-label={t("When?")}>{([["now", "Now"], ["queue", "Queue"], ["later", "Pick a time"]] as const).map(([k, label]) => <button type="button" key={k} aria-pressed={when === k} onClick={() => setWhen(k)}>{t(label)}</button>)}</div>
      {when === "later" && <div className="group between"><label htmlFor="when">{t("When? (your local time)")}</label><input id="when" type="datetime-local" required value={local} onChange={(e) => setLocal(e.target.value)} /></div>}
      {when === "queue" && <p className="fine">{t("It takes the next free time.")} <a href="/calendar">{t("Change your times")}</a></p>}
      <input type="hidden" name="when" value={iso} /><input type="hidden" name="mode" value={when} /><input type="hidden" name="tz" value={tz} />
      <button className="btn wide" disabled={off}>{busy ? t("Working…") : when === "later" ? t("Schedule post") : when === "queue" ? t("Add to queue") : t("Post now")}</button>
      <button className="btn quiet wide" name="intent" value="draft" formNoValidate disabled={off || !(content.trim() || media.length)}>{t("Save as draft")}</button>
      {s !== cleared && <Err s={s} />}{s.ok && !content && !media.length && <p className="sent" role="status">{t("Done. You can see it under Your posts.")}</p>}</div>
    </form>
    <GroupSheet open={sheet === "groups"} onClose={() => setSheet(null)} groups={saved.groups} picked={picked} names={chosen.map((a) => a.handle).join(", ")} />
    <WordsSheet open={sheet === "texts"} onClose={() => setSheet(null)} texts={saved.texts} content={content} onUse={(x) => { const add = (v: string) => (v.trim() ? `${v.trimEnd()}\n\n${x}` : x); setContent(add(content)); if (split) setOwn(Object.fromEntries(chosen.map((a) => [a.id, add(words(a))]))); }} /></>
  );
}

/** Roughly how the post will look, in the shape that platform uses, so there are no surprises. */
function Look({ who, text, media }: { who: Spec; text: string; media: string | null }) {
  return <div className="look" data-p={who.platform}><div className="by"><Mark id={who.platform} /><strong>{who.handle}</strong></div>{media ? <Shot id={media} /> : (who.required || !text.trim()) && <i className="empty-shot"><Icon name="photo" /></i>}<div className="react"><Icon name="heart" /><Icon name="comment" /><Icon name="share" /></div>{text.trim() ? <p>{text}</p> : <span className="lines"><i /><i /></span>}</div>;
}
/** A stored photo, or the video if that is what it is. Photos are cleared some time after posting; then `or` takes their place. */
export function Shot({ id, or = null }: { id: string; or?: React.ReactNode }) {
  const [kind, set] = useState<"photo" | "video" | "gone">("photo"), img = useRef<HTMLImageElement>(null);
  useEffect(() => { set("photo"); }, [id]);
  useEffect(() => { const e = img.current; if (e?.complete && !e.naturalWidth) set("video"); }, [id]); // it may have failed before the page woke up
  if (kind === "gone") return or;
  return kind === "video" ? <video className="shot" src={`/api/media/${id}#t=0.1`} muted playsInline preload="metadata" onError={() => set("gone")} /> : <img ref={img} className="shot" src={`/api/media/${id}`} alt="" loading="lazy" onError={() => set("video")} />;
}
const YES = { reply: "Approve and reply", like: "Approve and like", comment: "Approve and comment", share: "Approve and share" };
export function Approval({ id, version, content, timed, when, mine, kind, spec, problem, options }: { mine: boolean; id: string; version: number; content: string; timed: boolean; when: string; kind: "post" | keyof typeof YES; spec: Spec; problem: string | null; options: Defaults }) {
  const { t } = useT(), reply = kind !== "post", fixed = kind !== "post" && kind !== "reply" && !spec.acts[kind];
  const [a, approveIt, busyA] = useActionState(approve, none);
  const [c, cancelIt, busyC] = useActionState(cancel, none);
  const [e, editIt, busyE] = useActionState(edit, none);
  const [editing, setEditing] = useState(false), [media, setMedia] = useState(files(options)), [local, setLocal] = useState(""), [uploading, setUploading] = useState(false);
  useEffect(() => { if (e.ok) setEditing(false); }, [e.ok]);
  useEffect(() => { if (when) setLocal(localInput(when)); }, [when]);
  const ids = <><input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={version} /></>;
  if (editing) return (
    <form action={editIt} className="stack">{ids}
      <textarea name="content" aria-label={t("Edit post")} rows={4} defaultValue={content} maxLength={5000} />
      {!reply && <><MediaPicker image={spec.image} video={spec.video} fit={spec.story} max={spec.photos} required={spec.required} value={media} onBusy={setUploading} onChange={setMedia} />
        {spec.details && <VideoDetails d={options} />}{media.length > 0 && <Ai on={options.ai} />}{spec.story && media.length === 1 && <Story on={options.story} />}{spec.first && <First text={options.first} />}
        <div className="between"><label htmlFor={`w-${id}`}>{t("When? (empty means now)")}</label><input id={`w-${id}`} type="datetime-local" value={local} onChange={(x) => setLocal(x.target.value)} /></div><input type="hidden" name="when" value={local ? new Date(local).toISOString() : ""} /></>}
      <div className="row"><button className="btn" disabled={busyE || uploading}>{t("Save changes")}</button><button type="button" className="btn quiet" onClick={() => setEditing(false)}>{t("Back")}</button></div>
      <Err s={e} />
    </form>
  );
  return (
    <>
      {options.title && <p><strong>{options.title}</strong></p>}
      {content && <p className="content">{content}</p>}
      {files(options).length > 0 && <div className="photos"><ul>{files(options).map((x) => <li key={x}><Preview id={x} /></li>)}</ul></div>}
      {options.first && <p className="quote"><strong>{t("First comment")}</strong><br />{options.first}</p>}
      {options.story && <p className="meta">{t("Post it as a story on Instagram")}</p>}
      {spec.details && !reply && <p className="meta">{t("Who can see it?")} {t({ private: "Only me", unlisted: "Anyone with the link", public: "Everyone" }[options.visibility ?? "private"] ?? "")}. {t("Is it made for children?")} {options.kids ? t("Yes") : t("No")}.</p>}
      {options.ai && <p className="meta">{t("Marked as made with AI.")}</p>}
      {problem && <p className="error">{t(problem ?? "")}</p>}
      <div className="row">
        {problem ? <button className="btn" onClick={() => setEditing(true)}>{t("Finish this post")}</button>
          : <><form action={approveIt}>{ids}<button className="btn yes" disabled={busyA}>{timed ? t("Approve schedule") : kind !== "post" ? t(YES[kind]) : t("Approve and post")}</button></form>
            {!fixed && <button className="btn quiet" onClick={() => setEditing(true)}>{t("Edit")}</button>}</>}
        <form action={cancelIt}>{ids}<button className="btn quiet" disabled={busyC}>{t(mine ? "Delete" : "Reject")}</button></form>
      </div>
      <Err s={a} /><Err s={c} />
    </>
  );
}
type ConnectFormSpec = { help: string; open: string; openLabel: string; fields: { key: string; label: string; hint: string; secret?: boolean }[] };
/** One press where the platform has its own sign-in page. Otherwise a short sheet that says what to paste. */
export function ConnectButton({ platform, name, label = "Connect", form, servers, leave }: { leave?: string; platform: string; name: string; label?: string; form?: ConnectFormSpec; servers?: string[] }) {
  const { t } = useT(), [s, act, busy] = useActionState(connect, none), sheet = useRef<HTMLDialogElement>(null), uid = useId();
  useEffect(() => { if (s.ok) sheet.current?.close(); }, [s.ok]);
  const aria = `${t(label)} ${platform}`;
  if (!form && !servers && !leave) return <form action={act}><input type="hidden" name="platform" value={platform} /><button className="btn small" disabled={busy} aria-label={aria}>{busy ? t("Opening…") : t(label)}</button><Err s={s} /></form>;
  return <><button className="btn small" aria-label={aria} onClick={() => sheet.current?.showModal()}>{t(label)}</button>
    <dialog ref={sheet} aria-labelledby={`h-${uid}`} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}><form action={act} className="stack"><input type="hidden" name="platform" value={platform} />
      <div className="who"><Mark id={platform} /><h2 id={`h-${uid}`}>{leave ? t("Add another {p} account", { p: name }) : t("Connect {name}", { name })}</h2><button type="button" className="round drop" aria-label={t("Close")} onClick={() => sheet.current?.close()} /></div>
      {leave && <div className="own"><input type="hidden" name="more" value="1" /><p>{t("You only do this once. After that, all your {p} accounts stay connected here together.", { p: name })}</p><ol><li><a className="more" href={leave} target="_blank" rel="noreferrer">{t("Sign out of {p}, or switch account there", { p: name })}</a></li><li>{t("Come back here and continue")}</li></ol><p className="fine">{t("Don't want to sign out? Open this site in a private window and add the account there.")}</p></div>}
      {form && <><p>{t(form.help)}</p><p><a className="more" href={form.open} target="_blank" rel="noreferrer">{t(form.openLabel)}</a></p>
        {form.fields.map((f) => <div className="stack" key={f.key}><label htmlFor={`${uid}-${f.key}`}>{t(f.label)}</label><input id={`${uid}-${f.key}`} name={f.key} type={f.secret ? "password" : "text"} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder={f.hint} required /></div>)}</>}
      {servers && <><p>{t("Which server is your account on? It is the part after the last @ in your name.")}</p><label htmlFor={`${uid}-server`}>{t("Your server")}</label><select id={`${uid}-server`} name="server" dir="ltr">{servers.map((x) => <option key={x}>{x}</option>)}</select></>}
      <button className="btn wide" disabled={busy}>{busy ? t("One moment…") : leave ? t("Continue to {p}", { p: name }) : t("Connect")}</button><Err s={s} /></form></dialog></>;
}
/** Someone's own free Upload-Post key opens the platforms that are not open to everyone here yet. */
export function OwnKey({ names, ids, on }: { names: string; ids: string[]; on: boolean }) {
  const { t } = useT(), [s, act, busy] = useActionState(addKey, none), id = useId();
  if (on) return <section className="group rows own"><div className="row between"><span>{t("Your Upload-Post key is on.")}</span><form action={removeKey}><button className="link" aria-label={t("Remove your Upload-Post key")}>{t("Remove")}</button></form></div></section>;
  return <section className="group key own"><div className="stackup" aria-hidden="true">{ids.map((x) => <Mark key={x} id={x} />)}</div><h2>{t("Connect more with your own free key")}</h2>
    <p>{t("{p} are not open to everyone here yet. A free Upload-Post account opens them for you today. Its free plan has monthly limits.", { p: names })}</p>
    <ol><li><a className="more" href="https://app.upload-post.com" target="_blank" rel="noreferrer">{t("Make a free Upload-Post account")}</a></li><li><a className="more" href="https://app.upload-post.com/api-keys" target="_blank" rel="noreferrer">{t("Make a key there and copy it")}</a></li><li><label htmlFor={id}>{t("Paste it here")}</label></li></ol>
    <form action={act} className="stack"><input id={id} name="key" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" required maxLength={2000} /><button className="btn wide" disabled={busy}>{busy ? t("One moment…") : t("Turn them on")}</button><Err s={s} /></form>
    <p className="fine">{t("We keep your key encrypted and use it only for your accounts.")}</p></section>;
}
export function RetryButton({ id, label = "Fix and try again" }: { id: string; label?: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(retry, none);
  return <form action={act}><input type="hidden" name="id" value={id} /><button className="link" disabled={busy}>{t(label)}</button><Err s={s} /></form>;
}
export function ReplyForm({ account, comment }: { account: string; comment: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(reply, none);
  if (s.ok) return <p className="meta">{t("Your reply is on its way.")} <a href="/app">{t("Posts")}</a></p>;
  return <form action={act} className="stack"><input type="hidden" name="account" value={account} /><input type="hidden" name="comment" value={comment} />
    <textarea name="content" aria-label={t("Your reply")} rows={2} maxLength={1000} required placeholder={t("Write a reply")} /><button className="btn small" disabled={busy}>{busy ? t("Working…") : t("Reply")}</button><Err s={s} /></form>;
}
export function HideButton({ account, comment }: { account: string; comment: string }) {
  const { t } = useT(), [s, act, busy] = useActionState(hide, none);
  if (s.ok) return <p className="meta">{t("Hidden from everyone else.")}</p>;
  return <form action={act}><input type="hidden" name="account" value={account} /><input type="hidden" name="comment" value={comment} /><button className="link" disabled={busy}><Icon name="hide" />{t("Hide")}</button><Err s={s} /></form>;
}
/** Refreshes the page while something is on its way out. */
export function KeepFresh() {
  const { t } = useT(); 
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => router.refresh(), 2500); return () => clearInterval(t); }, [router]);
  return null;
}
export function CancelButton({ id }: { id: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(cancel, none);
  return <form action={act}><input type="hidden" name="id" value={id} /><button className="link" disabled={busy}>{t("Cancel")}</button><Err s={s} /></form>;
}

export function LocalTime({ iso }: { iso: string }) {
   
  const { lang } = useT(), [t, set] = useState("");
  useEffect(() => set(new Date(iso).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" })), [iso, lang]);
  return <time dateTime={iso}>{t}</time>;
}
type InstallEvent = Event & { prompt: () => Promise<unknown> };
/** One button where the browser allows it. Everyone else gets the two taps their device needs. */
export function InstallApp({ name }: { name: string }) {
  const { t } = useT(); 
  const [offer, setOffer] = useState<InstallEvent | null>(null), [device, setDevice] = useState("");
  useEffect(() => {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    setDevice(matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone ? "done" : ios ? "ios" : /Android/.test(ua) ? "android" : /Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua) ? "mac" : "other");
    const ready = (e: Event) => { e.preventDefault(); setOffer(e as InstallEvent); }, done = () => { setOffer(null); setDevice("done"); };
    addEventListener("beforeinstallprompt", ready); addEventListener("appinstalled", done);
    return () => { removeEventListener("beforeinstallprompt", ready); removeEventListener("appinstalled", done); };
  }, []);
  if (device === "done") return <p>{t("{name} is installed on this device.", { name })}</p>;
  if (offer) return <button className="btn" onClick={async () => { await offer.prompt(); setOffer(null); }}>{t("Install {name}", { name })}</button>;
  return <p>{t(device === "ios" ? "In Safari, tap Share, then Add to Home Screen." : device === "android" ? "Open your browser menu, then tap Install app or Add to Home screen." : device === "mac" ? "In Safari, open the File menu, then choose Add to Dock." : "In Chrome or Edge, open the browser menu and choose Install.")}</p>;
}
export function CopyBox({ value, label }: { value: string; label: string }) {
  const [msg, set] = useState("Copy"), { t } = useT();
  const ref = useRef<HTMLInputElement>(null);
  return <div className="copy"><input ref={ref} readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} />
    <button className="btn" onClick={async () => {
      try { await navigator.clipboard.writeText(value); set("Copied"); } catch { ref.current?.select(); set("Copy"); }
      setTimeout(() => set("Copy"), 2000);
    }}>{t(msg)}</button></div>;
}

/* ---- Getting in ---- */
export function SignIn({ next }: { next: string }) {
  const { t } = useT(), [s, act, busy] = useActionState(enter, { step: "email", who: "" } as Entry), [turn, setTurn] = useState<{ to: Entry["step"]; at?: number } | null>(null), [show, setShow] = useState(false), [stuck, setStuck] = useState(false);
  const moved = turn && turn.at === s.at ? turn.to : null, step = moved ?? s.step, form = useRef<HTMLFormElement>(null);
  const go = (to: Entry["step"]) => { setTurn({ to, at: s.at }); setStuck(false); };
  const err = !moved && s.error ? <p className="error" role="alert">{t(s.error)}</p> : null, hidden = (v: string) => <><input type="hidden" name="next" value={next} /><input type="hidden" name="step" value={v} /></>;
  if (step === "email") return <form action={act} className="stack" key="email">{hidden("email")}
    <label htmlFor="who">{t("Your email")}</label><input id="who" name="who" type="text" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="you@example.com" defaultValue={s.who} key={s.at} required maxLength={200} />
    {err}<button className="btn wide" disabled={busy}>{t(busy ? "One moment…" : "Continue with email")}</button></form>;
  const back = <button type="button" className="link" onClick={() => go("email")}>{t("Use a different email")}</button>;
  if (step === "code") return <><form action={act} className="stack" key="code" ref={form}>{hidden("code")}<input type="hidden" name="who" value={s.who} />
    <label htmlFor="code">{t("Enter the 6-digit code we sent to {email}.", { email: s.who })}</label>
    <input id="code" name="code" className="digits" inputMode="numeric" autoComplete="one-time-code" dir="ltr" placeholder="000000" required maxLength={7} autoFocus key={s.at} onChange={(e) => { if (/^\d{6}$/.test(e.target.value)) form.current?.requestSubmit(); }} />
    {s.code && <p className="note">{t("Test mode: this code would normally arrive by email.")} <strong>{s.code}</strong></p>}
    {err}<button className="btn wide" disabled={busy}>{t(busy ? "One moment…" : "Continue")}</button></form>
    <p className="fine">{t("Look in your spam folder too.")}</p>
    <div className="between"><form action={act}>{hidden("email")}<input type="hidden" name="who" value={s.who} /><button className="link" disabled={busy}>{t("Send a new code")}</button></form>{back}</div></>;
  const old = !s.who.includes("@");
  return <><form action={act} className="stack" key={step}>{hidden(step)}<input type="hidden" name="who" value={s.who} autoComplete="username" />
    <p className="whoami"><strong>{t(step === "new" ? "Create your account" : step === "reset" ? "Set a new password" : "Welcome back")}</strong><span dir="ltr">{s.who}</span></p>
    {step === "reset" && <><label htmlFor="code">{t("Recovery code")}</label><input id="code" name="code" autoComplete="off" dir="ltr" required placeholder="ABCD-EFGH-…" /></>}
    <label htmlFor="password">{t(step === "password" ? "Password" : step === "new" ? "Choose a password" : "New password")}</label>
    <input id="password" name="password" type={show ? "text" : "password"} autoComplete={step === "password" ? "current-password" : "new-password"} dir="ltr" required autoFocus minLength={step === "password" ? 1 : 10} maxLength={200} />
    {step !== "password" && <p className="fine">{t("At least 10 characters.")}</p>}
    <label className="check"><span>{t("Show password")}</span><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /></label>
    {err}<button className="btn wide" disabled={busy}>{t(busy ? "One moment…" : step === "new" ? "Create my free account" : step === "reset" ? "Save and sign in" : "Sign in")}</button></form>
    <div className="between">{step === "password" && <button type="button" className="link" onClick={() => (old ? go("reset") : setStuck(true))}>{t("Forgot it?")}</button>}{back}</div>
    {stuck && <p className="fine" role="status">{t("New passwords cannot be sent by email yet.")}</p>}</>;
}

/* ---- Owner setup, in English only ---- */
export function OwnerForm() {
  const [s, act, busy] = useActionState(becomeOwner, none);
  return <form action={act} className="stack"><label htmlFor="setup">Setup code</label><input id="setup" name="code" autoComplete="off" required /><button className="btn" disabled={busy}>Continue as owner</button><Err s={s} /></form>;
}
export function KeysForm({ fields, saved, button = "Save" }: { fields: { key: string; label: string; secret?: boolean; choice?: [string, string][]; value?: string }[]; saved: boolean; button?: string }) {
  const [s, act, busy] = useActionState(saveKeys, none), [cleared, clearIt, busyC] = useActionState(saveKeys, none);
  return <><form action={act} className="stack">{fields.map((f) => <div className="stack" key={f.key}><label htmlFor={f.key}>{f.label}</label>
    {f.choice ? <select id={f.key} name={f.key} defaultValue={f.value} key={f.value}>{f.choice.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      : <input id={f.key} name={f.key} type={f.secret ? "password" : "text"} autoComplete="off" defaultValue={f.secret ? "" : f.value} placeholder={f.secret && saved ? "Saved. Type to replace." : ""} />}</div>)}
    <div className="row"><button className="btn" disabled={busy}>{busy ? "Saving…" : button}</button>{s.ok && <span className="meta" role="status">Saved</span>}</div><Err s={s} /></form>
    {saved && fields.some((f) => f.secret) && <form action={clearIt}><input type="hidden" name="clear" value="yes" />{fields.map((f) => <input type="hidden" key={f.key} name={f.key} />)}<button className="link" disabled={busyC}>Remove these keys</button><Err s={cleared} /></form>}</>;
}
export function TestEmail() {
  const [s, act, busy] = useActionState(testEmail, none);
  return <form action={act} className="row"><button className="btn quiet" disabled={busy}>{busy ? "Sending…" : "Send me a test email"}</button>{s.ok && <span className="meta" role="status">Sent. Check your inbox.</span>}<Err s={s} /></form>;
}
export function TestAccount() {
  const [s, act, busy] = useActionState(testAccount, none as Awaited<ReturnType<typeof testAccount>>);
  return <form action={act} className="stack">{s.name && <div className="note" role="status"><p>Copy these now. The password is shown once.</p><CopyBox value={s.name} label="Test account name" /><CopyBox value={s.password!} label="Test account password" /></div>}
    <button className="btn quiet" disabled={busy}>{busy ? "Working…" : "Make a new test account"}</button><Err s={s} /></form>;
}
