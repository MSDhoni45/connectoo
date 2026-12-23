import { APP_NAME } from "@/lib/config";
export const dynamic = "force-dynamic";
export default () => ({ id: "/", name: APP_NAME, short_name: APP_NAME, description: "Post everywhere from one place, or from the AI app you already use.", start_url: "/app", scope: "/", display: "standalone" as const,
  background_color: "#f2f2f7", theme_color: "#f2f2f7", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" as const }] });
