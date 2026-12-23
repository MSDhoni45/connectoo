"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { clientIp, createLoginLink, requireUser, resetPassword, safeNext, signIn, signOut, signUp, useLoginLink } from "@/lib/auth";
import { cookies } from "next/headers";
import { LANGS } from "@/lib/languages";
import { claimOwner, FIELDS, loadSettings, saveSettings } from "@/lib/settings";
import { q, withinLimit } from "@/lib/db";
import { env, showLoginLink } from "@/lib/config";
import { removeApp } from "@/lib/oauth";
import { beginOAuth, callbackUrl, connectDemo, deleteUser, disconnect } from "@/lib/accounts";
import { googleLogin, googleReady } from "@/lib/adapters/google";
import type { Options } from "@/lib/adapters/types";
import { platform } from "@/lib/platforms";
import { sendLoginEmail } from "@/lib/email";
import type { Act } from "@/lib/links";
import { approvePost, cancelPost, createPost, draftAct, draftReply, hideComment, editPost, getPost, missing, publishDue, UserError } from "@/lib/posts";

export type State = { error?: string; link?: string; sent?: boolean; ok?: number };
const text = (f: FormData, k: string) => String(f.get(k) ?? "");

async function guard(fn: () => Promise<unknown>): Promise<State> {
  try { await fn(); } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
  revalidatePath("/app");
  return { ok: Date.now() };
}

export async function setLanguage(f: FormData) {
  const lang = text(f, "lang");
  if (lang in LANGS) (await cookies()).set("lang", lang, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  revalidatePath("/", "layout");
}
export async function password(_: State, f: FormData): Promise<State> {
  const mode = text(f, "mode"), next = safeNext(text(f, "next"));
  try {
    if (mode === "signin") await signIn(text(f, "username"), text(f, "password"));
    else if (mode === "reset") await resetPassword(text(f, "username"), text(f, "code"), text(f, "password"));
    else await signUp(text(f, "username"), text(f, "password"));
  } catch (e) { if (e instanceof UserError) return { error: e.message }; throw e; }
  redirect(mode === "signin" ? next : `/welcome?next=${encodeURIComponent(next)}`);
}
export async function savedCode(f: FormData) { (await cookies()).delete("recovery"); redirect(safeNext(text(f, "next"))); }
export async function becomeOwner(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/setup"), r = await guard(() => claimOwner(u.id, text(f, "code"))); revalidatePath("/setup"); return r;
}
export async function saveKeys(_: State, f: FormData): Promise<State> {
  const u = await requireUser("/setup");
  if (!u.is_owner) return { error: "Only the owner can change this." };
  const r = await guard(() => saveSettings(Object.fromEntries(FIELDS.filter((k) => f.has(k)).map((k) => [k, text(f, k).trim()])), text(f, "clear") === "yes")); revalidatePath("/setup"); return r;
}

export async function login(_: State, f: FormData): Promise<State> {
  await loadSettings();
  const email = text(f, "email").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { error: "Please enter your email address." };
  if (!showLoginLink() && !env("RESEND_API_KEY")) return { error: "Sign-in emails are not set up yet." };
  if (!(await withinLimit(`login-ip:${await clientIp()}`, 30, 3600))) return { error: "Too many tries. Please wait an hour." };
  try {
    const link = await createLoginLink(email, text(f, "next"));
    if (showLoginLink()) return { link };
    await sendLoginEmail(email, link);
    return { sent: true };
  } catch (e) { return { error: e instanceof UserError ? e.message : "The email could not be sent. Please try again." }; }
}
export async function verify(_: State, f: FormData): Promise<State> {
  const next = await useLoginLink(text(f, "token"));
  if (!next) return { error: "This link has expired or was already used. Please ask for a new one." };
  redirect(next);
}
export async function logout() { await signOut(); redirect("/"); }

export async function connect(_: State, f: FormData): Promise<State> {
  const u = await requireUser(), id = text(f, "platform"), p = platform(id);
  if (!p?.ready()) return { error: "That is not available yet." };
  if (!p.auth) { await connectDemo(u.id); revalidatePath("/app"); return { ok: Date.now() }; }
  redirect(p.auth.url({ ...(await beginOAuth(id, u.id)), redirect: callbackUrl(id) }));
}
export async function googleSignIn(f: FormData) {
  await loadSettings();
  if (!googleReady()) return;
  if (!(await withinLimit(`login-ip:${await clientIp()}`, 30, 3600))) redirect("/?problem=" + encodeURIComponent("Too many tries. Please wait an hour."));
  redirect(googleLogin.url({ ...(await beginOAuth("google-login", null, text(f, "next"))), redirect: callbackUrl("google-login") }));
}
export async function disconnectAccount(f: FormData) { const u = await requireUser(); await disconnect(u.id, text(f, "id")); revalidatePath("/app"); }

const options = (f: FormData): Options => ({ title: text(f, "title"), visibility: (text(f, "visibility") || undefined) as Options["visibility"], kids: text(f, "kids") === "yes", ai: f.get("ai") === "on" });
async function approveAndGo(userId: string, id: string, version: number) {
  await approvePost(userId, id, version);
  after(() => publishDue(id).catch(() => console.error("publish failed to start"))); // the page does not wait for long uploads
}

export async function compose(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(async () => {
    const ids = [...new Set(f.getAll("account").map(String))].slice(0, 10);
    if (!ids.length) throw new UserError("Choose at least one account.");
    const made = [];
    try {
      for (const accountId of ids) {
        const p = await createPost(u.id, { accountId, content: text(f, "content"), when: text(f, "when") || null, source: "you", options: options(f), mediaId: text(f, "media") || null });
        made.push(p);
        const problem = await missing(p);
        if (problem) throw new UserError(problem);
      }
    } catch (e) { for (const p of made) await q(`DELETE FROM posts WHERE id = $1`, [p.id]); throw e; }
    // The person wrote it and pressed the button themselves, so that is the approval.
    for (const p of made) await approveAndGo(u.id, p.id, p.version);
  });
}
export async function approve(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(() => approveAndGo(u.id, text(f, "id"), Number(text(f, "version"))));
}
export async function edit(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(() => editPost(u.id, text(f, "id"), { content: text(f, "content"), ...(f.has("media") ? { mediaId: text(f, "media") || null, options: options(f) } : {}) }));
}
export async function retry(_: State, f: FormData): Promise<State> {
  const u = await requireUser();
  return guard(async () => {
    if ((await getPost(u.id, text(f, "id"))).status !== "failed") throw new UserError("This post changed. Please reload the page.");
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
