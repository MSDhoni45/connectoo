import { NextResponse, type NextRequest } from "next/server";
/** Once the site has its own domain, old links to the host's free address lead to the new one. */
export function proxy(req: NextRequest) {
  const old = process.env.RENDER_EXTERNAL_HOSTNAME, now = process.env.APP_URL;
  if (!old || !now || new URL(now).host === old || (req.headers.get("x-forwarded-host") ?? req.headers.get("host")) !== old || !["GET", "HEAD"].includes(req.method)) return NextResponse.next();
  return NextResponse.redirect(`${now.replace(/\/$/, "")}${req.nextUrl.pathname}${req.nextUrl.search}`, 308);
}
export const config = { matcher: ["/((?!api/ping|_next/|mcp).*)"] };
