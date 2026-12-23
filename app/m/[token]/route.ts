// A private, one-hour link that lets Instagram collect the one file being posted.
import { checkMedia } from "@/lib/crypto";
import { getMedia, mediaResponse } from "@/lib/media";
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const m = await getMedia(checkMedia((await params).token));
  return m ? mediaResponse(m, req) : new Response("Not found", { status: 404 });
}
