type Settings = { at: number; values: Record<string, string> };
export const settings: Settings = ((globalThis as unknown as { __settings?: Settings }).__settings ??= { at: 0, values: {} });
/** A value the owner typed on the setup page, or else the server's own setting. */
export const env = (name: string) => settings.values[name] || process.env[name] || "";
export const APP_NAME = process.env.APP_NAME || "Connectoo";
export const APP_URL = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
export const MCP_URL = `${APP_URL}/mcp`;
export const DATA_DIR = process.env.DATA_DIR || ".data";
export const MEDIA_DIR = process.env.MEDIA_DIR || `${DATA_DIR}/media`;
export const DAILY_POST_LIMIT = 50;
export const IS_LOCAL = ["localhost", "127.0.0.1"].includes(new URL(APP_URL).hostname);
export const postingPaused = () => env("POSTING_PAUSED") === "true";
/** Both only ever work on a localhost address, so they cannot be switched on for a real site. */
export const showLoginCode = () => IS_LOCAL && process.env.SHOW_LOGIN_CODE === "true";
export const mockApi = () => (IS_LOCAL ? process.env.MOCK_API || "" : "");
/** On Vercel, files go to its private Blob storage. Elsewhere they stay in MEDIA_DIR. */
export const BLOB = !!process.env.BLOB_READ_WRITE_TOKEN;
/** For free hosts that lose their files when they sleep: keep a copy in the database, with small limits. */
export const MEDIA_IN_DB = process.env.MEDIA_IN_DB === "true";
export const VIDEO_MB = MEDIA_IN_DB ? 25 : BLOB ? 100 : 200;
