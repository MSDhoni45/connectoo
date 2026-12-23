import { currentUser } from "@/lib/auth";
import { getMedia, mediaResponse } from "@/lib/media";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser(), m = user && (await getMedia((await params).id, user.id));
  return m ? mediaResponse(m, req) : new Response("Not found", { status: 404 });
}
