import { finishOAuth } from "@/lib/accounts";
import { currentUser } from "@/lib/auth";
import { finishBridge, viaBridge } from "@/lib/bridge";
import { APP_URL } from "@/lib/config";
import { UserError } from "@/lib/errors";
import { platform } from "@/lib/platforms";
import { loadSettings } from "@/lib/settings";
const go = (path: string, message?: string) => new Response(null, { status: 303, headers: { Location: `${APP_URL}${path}${message ? `?problem=${encodeURIComponent(message)}` : ""}` } });
export async function GET(req: Request, { params }: { params: Promise<{ platform: string; state: string }> }) {
  const { platform: id, state } = await params, user = await currentUser();
  if (!user) return go("/");
  await loadSettings();
  if (!platform(id) || !viaBridge(id, user)) return go("/accounts", "That is not available yet.");
  const s = await finishOAuth(`up:${id}`, state, user.id);
  if (!s?.server) return go("/accounts", "That took too long or was opened twice. Please try again.");
  const status = new URL(req.url).searchParams.get("connect_status");
  if (status === "cancelled") return go("/accounts", "Nothing was connected.");
  try { await finishBridge(user, id, s.server); return go("/accounts"); }
  catch (e) { if (!(e instanceof UserError)) console.error("connect failed", id); return go("/accounts", status === "error" || !(e instanceof UserError) ? "That did not work. Please try again." : e.message); }
}
