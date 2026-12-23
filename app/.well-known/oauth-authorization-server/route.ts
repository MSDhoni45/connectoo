import { metadata } from "@/lib/oauth";
export const dynamic = "force-dynamic";
export const GET = () => Response.json(metadata, { headers: { "Access-Control-Allow-Origin": "*" } });
