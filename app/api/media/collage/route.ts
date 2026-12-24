import { currentUser, sameOrigin } from "@/lib/auth";
import { makeCollage } from "@/lib/collage";
import { UserError } from "@/lib/errors";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Blocked" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  try {
    const b = await req.json().catch(() => ({}));
    return Response.json(await makeCollage(user.id, Array.isArray(b.ids) ? b.ids.map(String).slice(0, 11) : [], b.shape, b.border !== false, typeof b.old === "string" ? b.old : undefined));
  } catch (e) {
    if (!(e instanceof UserError)) console.error("collage failed", e instanceof Error ? e.name : "error");
    return Response.json({ error: e instanceof UserError ? e.message : "That did not work. Please try again." }, { status: 400 });
  }
}
