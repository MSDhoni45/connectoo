import { finishOAuth } from "@/lib/accounts";
import { currentUser } from "@/lib/auth";
import { finishBridge, viaBridge } from "@/lib/bridge";
import { APP_URL } from "@/lib/config";
import { UserError } from "@/lib/errors";
import { platform } from "@/lib/platforms";
import { refusal } from "@/lib/refusal";
import { loadSettings } from "@/lib/settings";
const go = (path: string, message?: string) => new Response(null, { status: 303, headers: { Location: `${APP_URL}${path}${message ? `?problem=${encodeURIComponent(message)}` : ""}` } });
export async function GET(req: Request, { params }: { params: Promise<{ platform: string; state: string }> }) {
  const { platform: id, state } = await params, user = await currentUser();
  if (!user) return go("/");
  await loadSettings();
  if (!platform(id) || !viaBridge(id, user)) return go("/accounts", "That is not available yet.");
  const s = await finishOAuth(`up:${id}`, state, user.id);
  if (!s?.server) return go("/accounts", "That took too long or was opened twice. Please try again.");
  const p = new URL(req.url).searchParams, status = p.get("connect_status");
  if (status === "cancelled") return go("/accounts", "Nothing was connected.");
  try { await finishBridge(user, id, s.server, status === "success"); return go("/accounts"); }
  catch (e) {
    if (status === "error" || p.get("error")) { const why = refusal(platform(id)!.name, id, p); return go("/accounts", why === "Nothing was connected." ? "That did not work. Please try again." : why); }
    console.error("connect failed", id, e instanceof Error ? e.message.slice(0, 80) : "error");
    return go("/accounts", e instanceof UserError ? e.message : "That did not work. Please try again.");
  }
}
