import { msg } from "./errors";

/** Why a platform sent someone back without connecting. Only a short code is kept, never free text from the address bar. */
export function refusal(name: string, id: string, p: URLSearchParams) {
  const raw = ["error", "error_code", "error_reason", "connect_error", "reason"].map((k) => p.get(k)).find(Boolean) ?? "", code = /^[\w.-]{1,60}$/.test(raw) ? raw : "";
  console.error("connect refused", id, code || "no reason given");
  return !code || /denied|cancel/i.test(code) ? "Nothing was connected." : msg("{p} did not allow the connection. Reason: {why}", { p: name, why: code });
}
