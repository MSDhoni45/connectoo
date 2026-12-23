import { registerClient, validRedirect } from "@/lib/oauth";
import { withinLimit } from "@/lib/db";
import { clientIp } from "@/lib/auth";

export async function POST(req: Request) {
  if (!(await withinLimit(`register:${await clientIp()}`, 60, 3600))) return Response.json({ error: "temporarily_unavailable" }, { status: 429 });
  const body = await req.json().catch(() => null);
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(validRedirect))
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  const name = String(body.client_name || "An AI app").replace(/[^\p{L}\p{N} ._()-]/gu, "").slice(0, 60) || "An AI app";
  const client_id = await registerClient(name, uris);
  return Response.json({ client_id, client_name: name, redirect_uris: uris, token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, { status: 201 });
}
