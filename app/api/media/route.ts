import { currentUser, sameOrigin } from "@/lib/auth";
import { BLOB } from "@/lib/config";
import { UserError } from "@/lib/errors";
import { saveMedia } from "@/lib/media";
export async function POST(req: Request) {
  if (BLOB) return Response.json({ error: "Not used here" }, { status: 404 });
  if (!sameOrigin(req)) return Response.json({ error: "Blocked" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  if (!req.body) return Response.json({ error: "Choose a file first." }, { status: 400 });
  try { return Response.json(await saveMedia(user.id, req.body)); }
  catch (e) {
    if (!(e instanceof UserError)) console.error("upload failed", e instanceof Error ? e.name : "error");
    return Response.json({ error: e instanceof UserError ? e.message : "The upload did not finish. Please try again." }, { status: 400 });
  }
}
