import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { currentUser, sameOrigin } from "@/lib/auth";
import { BLOB } from "@/lib/config";
import { UserError } from "@/lib/errors";
import { blobLimit, reserveBlob } from "@/lib/media";
/** Gives the signed-in person a one-file pass to upload straight to private storage. */
export async function POST(req: Request) {
  if (!BLOB) return new Response("Not found", { status: 404 });
  if (!sameOrigin(req)) return Response.json({ error: "Blocked" }, { status: 403 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  try {
    return Response.json(await handleUpload({ request: req, body: (await req.json()) as HandleUploadBody, onBeforeGenerateToken: async (pathname) => {
      await reserveBlob(user.id, pathname);
      return { allowedContentTypes: ["image/jpeg", "video/mp4", "video/quicktime"], maximumSizeInBytes: blobLimit, addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 30 * 60_000 };
    } }));
  } catch (e) {
    if (!(e instanceof UserError)) console.error("upload pass failed", e instanceof Error ? e.name : "error");
    return Response.json({ error: e instanceof UserError ? e.message : "The upload did not finish. Please try again." }, { status: 400 });
  }
}
