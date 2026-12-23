import { exchange } from "@/lib/oauth";
export async function POST(req: Request) {
  const form = Object.fromEntries(new URLSearchParams(await req.text()));
  const tokens = await exchange(form);
  const headers = { "Cache-Control": "no-store" };
  return tokens ? Response.json(tokens, { headers }) : Response.json({ error: "invalid_grant" }, { status: 400, headers });
}
