import { APP_NAME, APP_URL, MCP_URL } from "@/lib/config";
export const dynamic = "force-dynamic";
export const GET = () => Response.json(
  { resource: MCP_URL, authorization_servers: [APP_URL], bearer_methods_supported: ["header"], scopes_supported: ["posts"], resource_name: APP_NAME },
  { headers: { "Access-Control-Allow-Origin": "*" } });
