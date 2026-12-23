import { currentUser, sameOrigin } from "@/lib/auth";
import { BLOB } from "@/lib/config";
import { UserError } from "@/lib/errors";
import { finishBlob } from "@/lib/media";
export async function POST(req: Request) {
  if (!BLOB) return new Response("Not found", { status: 404 });
  if (!sameOrigin(req)) return Response.json({ error: "Blocked" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  try { return Response.json(await finishBlob(user.id, String((await req.json()).id))); }
  catch (e) {
    if (!(e instanceof UserError)) console.error("upload check failed", e instanceof Error ? e.message.slice(0, 100) : "error");
    return Response.json({ error: e instanceof UserError ? e.message : "The upload did not finish. Please try again." }, { status: 400 });
  }
}
