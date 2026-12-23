"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { approve, becomeOwner, cancel, compose, connect, edit, hide, login, password, reply, retry, saveKeys, verify, type State } from "@/app/actions";
import { useT } from "@/components/language";
import { Icon, Mark } from "@/components/mark";
import type { Act } from "@/lib/links";
import { upload } from "@vercel/blob/client";

const none: State = {};
export function Err({ s }: { s: State }) { const { t } = useT(); return s.error ? <p className="error" role="alert">{t(s.error)}</p> : null; }

export function LoginForm({ next }: { next: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(login, none);
  if (s.sent) return <div className="note"><p>{t("Check your email and open the link we sent. It works for 15 minutes.")}</p></div>;
  if (s.link) return (
    <div className="note"><p>{t("Test mode: this link would normally arrive by email.")}</p><a className="btn" href={s.link}>{t("Open my sign-in link")}</a></div>
  );
  return (
    <form action={act} className="stack">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email">{t("Your email")}</label>
      <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
      <button className="btn" disabled={busy}>{busy ? t("One moment…") : t("Email me a sign-in link")}</button>
      <Err s={s} />
    </form>
  );
}
export function VerifyForm({ token }: { token: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(verify, none);
  return <form action={act} className="stack"><input type="hidden" name="token" value={token} />
    <button className="btn" disabled={busy}>{t("Sign in")}</button><Err s={s} />{s.error && <a href="/">{t("Back to start")}</a>}</form>;
}

export type Spec = { id: string; platform: string; handle: string; max: number; acts: Partial<Record<Act, number>>; label: string; name: string; image: boolean; video: boolean; required: boolean; details: boolean };
const VIDEO_MB = 100;
type Defaults = { title?: string; visibility?: string; kids?: boolean; ai?: boolean; media?: string | null };

/** Turns any photo into a JPEG the platforms accept, and adds white edges if Instagram would refuse its shape. */
async function preparePhoto(file: File, fit: boolean) {
  const img = await createImageBitmap(file).catch(() => { throw new Error("That photo could not be opened. Try a JPG or PNG."); });
  const scale = Math.min(1, 1440 / img.width, 1800 / img.height), w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const c = document.createElement("canvas");
  c.width = fit ? Math.max(w, Math.ceil(h * 0.8)) : w; c.height = fit ? Math.max(h, Math.ceil(w / 1.91)) : h;
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("That photo could not be opened."))), "image/jpeg", 0.9));
}
function MediaPicker({ image, video, fit, required, value, onBusy, onChange }: { image: boolean; video: boolean; fit: boolean; required: boolean; value: string | null; onBusy: (b: boolean) => void; onChange: (id: string | null) => void }) {
  const { t, blob } = useT(); 
  const [state, set] = useState<{ busy?: boolean; error?: string; kind?: string }>({});
  const add = image && video ? "Add a photo or video" : image ? "Add a photo" : "Add a video", change = image && video ? "Change photo or video" : image ? "Change photo" : "Change video";
  async function pick(file?: File) {
    if (!file) return;
    set({ busy: true }); onBusy(true);
    try {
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
      onChange(r.id); set({ kind: r.mime });
    } catch (e) { set({ error: (e as Error).message }); } finally { onBusy(false); }
  }
  return <div className="stack">
    <input type="hidden" name="media" value={value ?? ""} />
    {value && <Preview id={value} kind={state.kind} />}
    <div className="row"><label className="btn quiet file">{state.busy ? t("Uploading…") : value ? t(change) : required ? t(add) : `${t(add)} (${t("optional")})`}
      <input type="file" accept={[image && "image/*", video && "video/mp4,video/quicktime"].filter(Boolean).join(",")} disabled={state.busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {value && <button type="button" className="link" onClick={() => onChange(null)}>{t("Remove")}</button>}</div>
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
function Ai({ on }: { on?: boolean }) { const { t } = useT(); return <label className="check"><input type="checkbox" name="ai" defaultChecked={on} /> {t("The photo or video was made or changed with AI")}</label>; }

export function Composer({ accounts }: { accounts: Spec[] }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(compose, none);
  const [picked, setPicked] = useState<string[]>([accounts[0].id]);
  const [later, setLater] = useState(false), [local, setLocal] = useState(""), [content, setContent] = useState("");
  const [media, setMedia] = useState<string | null>(null), [uploading, setUploading] = useState(false), [round, setRound] = useState(0);
  useEffect(() => { if (s.ok) { setContent(""); setLater(false); setLocal(""); setMedia(null); setRound((r) => r + 1); } }, [s.ok]);
  const [cleared, clear] = useState<State>(none); // an old error goes away once the person changes something
  const chosen = accounts.filter((a) => picked.includes(a.id));
  const limit = Math.min(...chosen.map((a) => a.max)), count = [...content].length;
  const image = chosen.every((a) => a.image), video = chosen.every((a) => a.video), iso = later && local ? new Date(local).toISOString() : "";
  return (
    <form action={act} className="stack" key={round}>
      <fieldset><legend>{t("Post to")}</legend><div className="chips">{accounts.map((a) => <label className="chip" data-p={a.platform} key={a.id}><input type="checkbox" name="account" value={a.id} checked={picked.includes(a.id)}
        onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} />{a.label}</label>)}</div></fieldset>
      <div className="between"><label htmlFor="content">{t("What do you want to say?")}</label>{chosen.length > 0 && <span className={count > limit ? "count over" : "count"} aria-hidden="true">{limit - count}</span>}</div>
      <textarea id="content" name="content" className="big" rows={5} maxLength={5000} value={content} onChange={(e) => setContent(e.target.value)} />
      {chosen.length > 0 && (image || video
        ? <MediaPicker image={image} video={video} fit={chosen.some((a) => a.name === "Instagram")} required={chosen.some((a) => a.required)} value={media} onBusy={setUploading} onChange={(id) => { setMedia(id); clear(s); }} />
        : <p className="error">{t("These accounts need different things. Please post to them separately.")}</p>)}
      {chosen.some((a) => a.details) && <VideoDetails d={{}} />}
      {media && <Ai />}
      {chosen.length > 0 && (content.trim() || media) && <Look who={chosen[0]} text={content} media={media} />}
      <label className="check"><input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} /> {t("Post it later")}</label>
      {later && <><label htmlFor="when">{t("When? (your local time)")}</label>
        <input id="when" type="datetime-local" required value={local} onChange={(e) => setLocal(e.target.value)} /></>}
      <input type="hidden" name="when" value={iso} />
      <button className="btn main" disabled={busy || uploading || !chosen.length || !(image || video)}>{busy ? t("Working…") : later ? t("Schedule post") : t("Post now")}</button>
      {s !== cleared && <Err s={s} />}
    </form>
  );
}

/** Roughly how the post will look, so there are no surprises. */
function Look({ who, text, media }: { who: Spec; text: string; media: string | null }) {
  const { t } = useT(), [video, setVideo] = useState(false);
  useEffect(() => setVideo(false), [media]);
  return <div className="look" aria-hidden="true"><small>{t("How it will look")}</small><div className="who"><Mark id={who.platform} /><strong>{who.handle}</strong></div>{text && <p>{text}</p>}{media && !video && <img src={`/api/media/${media}`} alt="" onError={() => setVideo(true)} />}</div>;
}
const YES = { reply: "Approve and reply", like: "Approve and like", comment: "Approve and comment", share: "Approve and share" };
export function Approval({ id, version, content, timed, kind, spec, problem, options }: { id: string; version: number; content: string; timed: boolean; kind: "post" | keyof typeof YES; spec: Spec; problem: string | null; options: Defaults }) {
  const { t } = useT(), reply = kind !== "post", fixed = kind !== "post" && kind !== "reply" && !spec.acts[kind];
  const [a, approveIt, busyA] = useActionState(approve, none);
  const [c, cancelIt, busyC] = useActionState(cancel, none);
  const [e, editIt, busyE] = useActionState(edit, none);
  const [editing, setEditing] = useState(false), [media, setMedia] = useState(options.media ?? null), [uploading, setUploading] = useState(false);
  useEffect(() => { if (e.ok) setEditing(false); }, [e.ok]);
  const ids = <><input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={version} /></>;
  if (editing) return (
    <form action={editIt} className="stack">{ids}
      <textarea name="content" aria-label={t("Edit post")} rows={4} defaultValue={content} maxLength={5000} />
      {!reply && <><MediaPicker image={spec.image} video={spec.video} fit={spec.name === "Instagram"} required={spec.required} value={media} onBusy={setUploading} onChange={setMedia} />
        {spec.details && <VideoDetails d={options} />}{media && <Ai on={options.ai} />}</>}
      <div className="row"><button className="btn" disabled={busyE || uploading}>{t("Save changes")}</button><button type="button" className="btn quiet" onClick={() => setEditing(false)}>{t("Back")}</button></div>
      <Err s={e} />
    </form>
  );
  return (
    <>
      {options.title && <p><strong>{options.title}</strong></p>}
      {content && <p className="content">{content}</p>}
      {options.media && <Preview id={options.media} />}
      {spec.details && !reply && <p className="meta">{t("Who can see it?")} {t({ private: "Only me", unlisted: "Anyone with the link", public: "Everyone" }[options.visibility ?? "private"] ?? "")}. {t("Is it made for children?")} {options.kids ? t("Yes") : t("No")}.</p>}
      {options.ai && <p className="meta">{t("Marked as made with AI.")}</p>}
      {problem && <p className="error">{t(problem ?? "")}</p>}
      <div className="row">
        {problem ? <button className="btn" onClick={() => setEditing(true)}>{t("Finish this post")}</button>
          : <><form action={approveIt}>{ids}<button className="btn yes" disabled={busyA}>{timed ? t("Approve schedule") : kind !== "post" ? t(YES[kind]) : t("Approve and post")}</button></form>
            {!fixed && <button className="btn quiet" onClick={() => setEditing(true)}>{t("Edit")}</button>}</>}
        <form action={cancelIt}>{ids}<button className="btn quiet" disabled={busyC}>{t("Reject")}</button></form>
      </div>
      <Err s={a} /><Err s={c} />
    </>
  );
}
export function ConnectButton({ platform, label = "Connect" }: { platform: string; label?: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(connect, none);
  return <form action={act}><input type="hidden" name="platform" value={platform} /><button className="btn" disabled={busy} aria-label={`${t(label)} ${platform}`}>{busy ? t("Opening…") : t(label)}</button><Err s={s} /></form>;
}
export function RetryButton({ id }: { id: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(retry, none);
  return <form action={act}><input type="hidden" name="id" value={id} /><button className="link" disabled={busy}>{t("Fix and try again")}</button><Err s={s} /></form>;
}
export function ReplyForm({ account, comment }: { account: string; comment: string }) {
  const { t } = useT(); 
  const [s, act, busy] = useActionState(reply, none);
  if (s.ok) return <p className="meta">{t("Your reply is on its way.")} <a href="/app">{t("Posts")}</a></p>;
  return <form action={act} className="stack"><input type="hidden" name="account" value={account} /><input type="hidden" name="comment" value={comment} />
    <textarea name="content" aria-label={t("Your reply")} rows={2} maxLength={1000} required placeholder={t("Write a reply")} /><button className="btn quiet" disabled={busy}>{busy ? t("Working…") : t("Reply")}</button><Err s={s} /></form>;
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
export function PasswordForm({ next, start = "signup" }: { next: string; start?: "signup" | "signin" }) {
  const { t } = useT(), [mode, setMode] = useState<"signup" | "signin" | "reset">(start), [show, setShow] = useState(false);
  const [s, act, busy] = useActionState(password, none), [old, setOld] = useState<State>(none);
  const go = (m: typeof mode) => { setMode(m); setOld(s); };
  return <>
    <div className="switch" role="group" aria-label={t("Sign in or create an account")}>
      <button type="button" aria-pressed={mode === "signup"} onClick={() => go("signup")}>{t("Create account")}</button>
      <button type="button" aria-pressed={mode !== "signup"} onClick={() => go("signin")}>{t("I have an account")}</button></div>
    <form action={act} className="stack">
      <input type="hidden" name="next" value={next} /><input type="hidden" name="mode" value={mode} />
      <label htmlFor="username">{t("Username")}</label>
      <input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" required minLength={3} maxLength={30} />
      {mode === "reset" && <><label htmlFor="code">{t("Recovery code")}</label><input id="code" name="code" autoComplete="off" dir="ltr" required placeholder="ABCD-EFGH-…" /></>}
      <label htmlFor="password">{t(mode === "reset" ? "New password" : "Password")}</label>
      <input id="password" name="password" type={show ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} dir="ltr" required minLength={mode === "signin" ? 1 : 10} maxLength={200} aria-describedby="hint" />
      <div className="between"><label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t("Show password")}</label>
        {mode === "signin" && <button type="button" className="link" onClick={() => go("reset")}>{t("Forgot it?")}</button>}</div>
      <button className="btn wide" disabled={busy}>{busy ? t("One moment…") : t(mode === "signup" ? "Create my free account" : mode === "signin" ? "Sign in" : "Save and sign in")}</button>
      {mode !== "signin" && <p className="fine" id="hint">{t("At least 10 characters. No email needed.")}</p>}
      {s !== old && <Err s={s} />}
    </form></>;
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
