import { currentUser } from "@/lib/auth";
import { checkAuthRequest, createCode } from "@/lib/oauth";
import { APP_URL } from "@/lib/config";

export async function POST(req: Request) {
  // Only our own consent page may submit this form.
  if (req.headers.get("sec-fetch-site") !== "same-origin" && req.headers.get("origin") !== new URL(APP_URL).origin)
    return new Response("Blocked", { status: 403 });
  const user = await currentUser();
  if (!user) return new Response("Please sign in again.", { status: 401 });
  const form = Object.fromEntries([...(await req.formData())].map(([k, v]) => [k, String(v)]));
  const auth = await checkAuthRequest(form);
  if (!auth) return new Response("This request is not valid.", { status: 400 });
  const to = new URL(auth.redirect_uri);
  if (form.decision === "allow") to.searchParams.set("code", await createCode(user.id, auth.client.id, auth.redirect_uri, auth.code_challenge));
  else to.searchParams.set("error", "access_denied");
  if (auth.state) to.searchParams.set("state", auth.state);
  to.searchParams.set("iss", APP_URL);
  return new Response(null, { status: 303, headers: { Location: to.href, "Cache-Control": "no-store" } });
}
