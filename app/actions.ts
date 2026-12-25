"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { begin, clientIp, makeTester, requireUser, resetPassword, safeNext, signIn, signOut, signUp, useCode, type Step } from "@/lib/auth";
import { cookies } from "next/headers";
import { LANGS } from "@/lib/languages";
import { claimOwner, FIELDS, loadSettings, saveSettings } from "@/lib/settings";
import { env } from "@/lib/config";
import { q, withinLimit } from "@/lib/db";
import { addSaved, removeSaved } from "@/lib/saved";
import { nextSlot, saveQueue } from "@/lib/queue";
import { removeApp } from "@/lib/oauth";
import { beginOAuth, callbackUrl, connectDemo, deleteUser, disconnect, listAccounts, saveAccount } from "@/lib/accounts";
import { bringIn, canConnect, dropOwnKey, saveOwnKey, startBridge, viaBridge } from "@/lib/bridge";
import { usage } from "@/lib/adapters/bridge";
import { googleLogin, googleReady } from "@/lib/adapters/google";
import type { Options } from "@/lib/adapters/types";
import { platform, type Post } from "@/lib/platforms";
import { mailReady, sendTest } from "@/lib/email";
import type { Act } from "@/lib/links";
import { approvePost, cancelPost, createPost, draftAct, draftReply, hideComment, editPost, getPost, missing, NO_REPEAT, publishDue, sameWords, UserError } from "@/lib/posts";

export type State = { error?: string; ok?: number };
export type Entry = { step: "email" | "reset" | Step["step"]; who: string; code?: string; error?: string; at?: number };
const text = (f: FormData, k: string) => String(f.get(k) ?? "");

async function guard(fn: () => Promise<unknown>): Promise<State> {
  try { await fn(); } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  for (const p of ["/app", "/accounts", "/calendar"]) revalidatePath(p);
  return { ok: Date.now() };
}

export async function setLanguage(f: FormData) {
  const lang = text(f, "lang");
  if (lang in LANGS) (await cookies()).set("lang", lang, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  revalidatePath("/", "layout");
}
export async function enter(s: Entry, f: FormData): Promise<Entry> {
  const step = text(f, "step"), who = text(f, "who").trim().slice(0, 200), pass = text(f, "password"); let next = safeNext(text(f, "next"));
  try {
    if (step === "code") next = await useCode(text(f, "code"));
    else if (step === "password") await signIn(who, pass);
    else if (step === "new") await signUp(who, pass);
    else if (step === "reset") { await resetPassword(who, text(f, "code"), pass); next = `/welcome?next=${encodeURIComponent(next)}`; }
    else { await loadSettings(); return { ...(await begin(who, next)), who, at: Date.now() }; }
  } catch (e) { if (e instanceof UserError) return { ...s, step: (["code", "password", "new", "reset"].includes(step) ? step : "email") as Entry["step"], who, error: e.message, at: Date.now() }; throw e; }
  redirect(next);
}
export async function savedCode(f: FormData) { (await cookies()).delete("recovery"); redirect(safeNext(text(f, "next"))); }
export async function becomeOwner(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/setup"), r = await guard(() => claimOwner(u.id, text(f, "code"))); revalidatePath("/setup"); return r;
}
export async function saveKeys(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/setup");
  if (!u.is_owner) return { error: "Only the owner can change this." };
  // One key without the other never works, so say so instead of "Saved".
  await loadSettings(true);
  if (text(f, "clear") !== "yes") for (const id of FIELDS.filter((k) => k.endsWith("_CLIENT_ID") && f.has(k))) {
    const has = (k: string) => !!(text(f, k).trim() || env(k));
    if (has(id) !== has(id.replace("_ID", "_SECRET"))) return { error: "Both keys are needed: the Client ID and the Client Secret. Nothing was saved." };
  }
  const r = await guard(() => saveSettings(Object.fromEntries(FIELDS.filter((k) => f.has(k)).map((k) => [k, text(f, k).trim()])), text(f, "clear") === "yes")); revalidatePath("/setup");
  if (r.error || !text(f, "UPLOADPOST_API_KEY")) return r;
  // Try the key straight away, then add what is already connected there.
  try { await usage(); } catch { await saveSettings({ UPLOADPOST_API_KEY: "" }, true); return { error: "Upload-Post did not accept that key. Copy it again, and leave the list of allowed IP addresses empty." }; }
  const added = await guard(() => bringIn(u)); if (added.error) return added;
  redirect("/accounts");
}

export async function testEmail(): Promise<State> {
  const u = await requireUser("/setup");
  if (!u.is_owner) return { error: "Only the owner can change this." };
  await loadSettings(true);
  if (!mailReady()) return { error: "Save the address and the key first." };
  try { await sendTest(); return { ok: Date.now() }; } catch { return { error: "The email service refused it. Check that the sender address is verified there, the key is right, and unknown IP addresses are not blocked." }; }
}
export async function testAccount(): Promise<State & { name?: string; password?: string }> {
  const u = await requireUser("/setup");
  if (!u.is_owner) return { error: "Only the owner can change this." };
  for (const old of await q<{ id: string }>(`SELECT id FROM users WHERE is_tester`)) await deleteUser(old.id);
  return { ok: Date.now(), ...(await makeTester()) };
}
export async function logout() { await signOut(); redirect("/"); }

export async function connect(_: State, f: FormData): Promise<State> {
  const u = await requireUser(), id = text(f, "platform"), p = platform(id);
  if (!p || !canConnect(id, u)) return { error: "That is not available yet." };
  if (viaBridge(id, u)) {
    if (!(await withinLimit(`connect:${u.id}`, 30, 3600))) return { error: "Too many tries. Please wait an hour." };
    let to: string | null = null; const r = await guard(async () => { to = await startBridge(u, id); });
    if (r.error || !to) return r;
    redirect(to);
  }
  if (!p.auth) { if (id === "demo") return guard(() => connectDemo(u.id));
    if (!(await withinLimit(`connect:${u.id}`, 30, 3600))) return { error: "Too many tries. Please wait an hour." };
    return guard(async () => saveAccount(u.id, id, await p.form!.connect(Object.fromEntries(p.form!.fields.map((x) => [x.key, text(f, x.key).trim().slice(0, 500)]))))); }
  const server = p.servers ? text(f, "server") : null;
  if (server !== null && !p.servers!.includes(server)) return { error: "Choose your server from the list." };
  let to: string;
  try { to = await p.auth.url({ ...(await beginOAuth(id, u.id, text(f, "more") ? "/accounts?more=1" : "/accounts", server)), redirect: callbackUrl(id), server: server ?? undefined, another: (await listAccounts(u.id)).some((a) => a.platform === id && !a.reconnect) }); }
  catch (e) { if (e instanceof UserError) return { error: e.message }; throw e; }
  redirect(to);
}
export async function addKey(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/accounts");
  if (!(await withinLimit(`connect:${u.id}`, 30, 3600))) return { error: "Too many tries. Please wait an hour." };
  return guard(() => saveOwnKey(u, text(f, "key").trim()));
}
export async function removeKey() { await dropOwnKey(await requireUser("/accounts")); revalidatePath("/accounts"); revalidatePath("/app"); }
export async function googleSignIn(f: FormData) {
  await loadSettings();
  if (!googleReady()) return;
  if (!(await withinLimit(`login-ip:${await clientIp()}`, 30, 3600))) redirect("/?problem=" + encodeURIComponent("Too many tries. Please wait an hour."));
  redirect(googleLogin.url({ ...(await beginOAuth("google-login", null, text(f, "next"))), redirect: callbackUrl("google-login") }));
}
export async function disconnectAccount(f: FormData) { const u = await requireUser(); await disconnect(u.id, text(f, "id")); revalidatePath("/accounts"); revalidatePath("/app"); }

const options = (f: FormData): Options => ({ title: text(f, "title"), visibility: (text(f, "visibility") || undefined) as Options["visibility"], kids: text(f, "kids") === "yes", ai: f.get("ai") === "on", more: text(f, "media").split(",").slice(1), first: text(f, "first"), story: f.get("story") === "on" });
const firstMedia = (f: FormData) => text(f, "media").split(",")[0] || null;
async function approveAndGo(userId: string, id: string, version: number) {
  await approvePost(userId, id, version);
  after(() => publishDue(id).catch(() => console.error("publish failed to start"))); // the page does not wait for long uploads
}

const noRepeats = (made: Post[]) => { const x = made.filter((p) => p.platform === "x").map((p) => sameWords(p.content)); if (new Set(x).size < x.length) throw new UserError(NO_REPEAT); };
export async function compose(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(async () => {
    const ids = [...new Set(f.getAll("account").map(String))].slice(0, 40);
    if (!ids.length) throw new UserError("Choose at least one account.");
    const made = [], draft = text(f, "intent") === "draft", mode = text(f, "mode"), when = mode === "queue" && !draft ? await nextSlot(u.id, text(f, "tz")) : text(f, "when") || null;
    try {
      for (const accountId of ids) {
        const p = await createPost(u.id, { accountId, content: f.has(`text_${accountId}`) ? text(f, `text_${accountId}`) : text(f, "content"), when, source: "you", options: options(f), mediaId: firstMedia(f) });
        made.push(p);
        const problem = draft ? null : await missing(p);
        if (problem) throw new UserError(problem);
      }
      if (!draft) noRepeats(made);
    } catch (e) { for (const p of made) await q(`DELETE FROM posts WHERE id = $1`, [p.id]); throw e; }
    if (draft) return;
    // The person wrote it and pressed the button themselves, so that is the approval.
    for (const p of made) await approveAndGo(u.id, p.id, p.version);
  });
}
export async function saveItem(_: State, f: FormData): Promise<State> { const u = await requireUser(); return guard(() => addSaved(u.id, { kind: text(f, "kind"), name: text(f, "name"), text: text(f, "text"), ids: f.getAll("account").map(String) })); }
export async function removeItem(f: FormData) { const u = await requireUser(); await removeSaved(u.id, text(f, "id")); revalidatePath("/app"); }
/** Many posts from one paste. The person sees the whole list and presses the button, so that is the approval. */
export async function addMany(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/calendar");
  return guard(async () => {
    const ids = [...new Set(f.getAll("account").map(String))]; let list: { text: string; when: string | null }[] = [];
    try { list = JSON.parse(text(f, "posts")); } catch {}
    if (!ids.length) throw new UserError("Choose at least one account.");
    if (!Array.isArray(list) || !list.length) throw new UserError("Write something first.");
    if (list.length * ids.length > 50) throw new UserError("You can add up to 50 posts at a time, counting each account.");
    const made: Post[] = [], sent = new Set<string>();
    try {
      for (const x of list) { const when = x.when ? String(x.when) : await nextSlot(u.id, text(f, "tz")), these: Post[] = [];
        if (x.when && !(Date.parse(when) > Date.now())) throw new UserError("That time is in the past.");
        for (const accountId of ids) { const p = await createPost(u.id, { accountId, content: String(x.text ?? ""), when, source: "you" }); made.push(p); these.push(p); const problem = await missing(p); if (problem) throw new UserError(problem); }
        noRepeats(these); }
      for (const p of made) { await approvePost(u.id, p.id, p.version); sent.add(p.id); }
    } catch (e) { for (const p of made) if (!sent.has(p.id)) await q(`DELETE FROM posts WHERE id = $1`, [p.id]); throw e; }
  });
}
export async function approve(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(() => approveAndGo(u.id, text(f, "id"), Number(text(f, "version"))));
}
export async function edit(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(() => editPost(u.id, text(f, "id"), { content: text(f, "content"), ...(f.has("when") ? { when: text(f, "when") || null } : {}), ...(f.has("media") ? { mediaId: firstMedia(f), options: options(f) } : {}) }));
}
export async function setQueue(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/calendar");
  return guard(() => saveQueue(u.id, { tz: text(f, "tz"), days: f.getAll("day").map(Number), times: f.getAll("time").map(String) }));
}
export async function retry(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(async () => {
    if (!["failed", "scheduled"].includes((await getPost(u.id, text(f, "id"))).status)) throw new UserError("This post changed. Please reload the page.");
    return editPost(u.id, text(f, "id"), {});
  });
}
export async function cancel(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(() => cancelPost(u.id, text(f, "id")));
}
export async function reply(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(async () => { const p = await draftReply(u.id, text(f, "account"), text(f, "comment"), text(f, "content"), "you"); await approveAndGo(u.id, p.id, p.version); });
}
export async function engage(_: State, f: FormData): Promise<State> {
  const u = await requireUser(), kind = text(f, "act");
  if (!["like", "comment", "share"].includes(kind)) return { error: "Choose at least one account." };
  return guard(async () => { const p = await draftAct(u.id, { accountId: text(f, "account"), kind: kind as Act, link: text(f, "link"), text: text(f, "content"), source: "you" }); await approveAndGo(u.id, p.id, p.version); });
}
export async function hide(_: State, f: FormData): Promise<State> { const u = await requireUser(); return guard(() => hideComment(u.id, text(f, "account"), text(f, "comment"))); }
export async function disconnectApp(f: FormData) { const u = await requireUser(); await removeApp(u.id, text(f, "id")); revalidatePath("/ai"); }
export async function deleteMe(f: FormData) {
  const u = await requireUser();
  if (text(f, "sure") !== "on") return;
  await deleteUser(u.id);
  await signOut(); redirect("/");
}
