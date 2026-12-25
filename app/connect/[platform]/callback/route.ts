import { callbackUrl, finishOAuth, listAccounts, saveAccount } from "@/lib/accounts";
import { googleLogin } from "@/lib/adapters/google";
import { currentUser, startSession } from "@/lib/auth";
import { APP_URL } from "@/lib/config";
import { msg, PublishError, UserError } from "@/lib/errors";
import { platform } from "@/lib/platforms";
import { refusal } from "@/lib/refusal";

const go = (path: string, message?: string) =>
  new Response(null, { status: 303, headers: { Location: `${APP_URL}${path}${message ? `?problem=${encodeURIComponent(message)}` : ""}` } });
export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const id = (await params).platform, p = new URL(req.url).searchParams, login = id === "google-login";
  const home = login ? "/" : "/accounts", user = login ? null : await currentUser();
  if (!login && !user) return go("/");
  const s = await finishOAuth(id, p.get("state"), user?.id ?? null);
  if (!s) return go(home, "That took too long or was opened twice. Please try again.");
  const code = p.get("code");
  if (!code && login) { refusal("Google", id, p); return go(home, "That did not work. Please try again."); }
  if (!code) return go(home, refusal(platform(id)?.name ?? "Google", id, p));
  try {
    const args = { code, verifier: s.verifier, redirect: callbackUrl(id), server: s.server ?? undefined };
    if (login) { await startSession(await googleLogin.email(args)); return go(s.next); }
    const a = platform(id);
    if (!a?.ready() || !a.auth) return go(home, "That is not available yet.");
    const found = await a.auth.exchange(args), all = [found].flat(), had = (await listAccounts(user!.id)).filter((x) => x.platform === id && !x.reconnect);
    await saveAccount(user!.id, id, found);
    // Platforms remember who is signed in and may send the same account again without asking.
    if (s.next.includes("more=1") && all.every((x) => had.some((h) => h.external_id === x.externalId))) return go("/accounts", msg("{p} sent back {name}, which is already connected. Sign out of {p} first, then try again.", { p: a.name, name: all[0].handle.slice(0, 40) }));
    return go("/accounts");
  } catch (e) {
    console.error("connect failed", id, e instanceof Error ? e.message.slice(0, 80) : "error");
    if (e instanceof PublishError && e.why) return go(home, msg("{p} did not allow the connection. Reason: {why}", { p: login ? "Google" : platform(id)?.name ?? id, why: e.why }));
    return go(home, e instanceof UserError ? e.message : "That did not work. Please try again.");
  }
}
