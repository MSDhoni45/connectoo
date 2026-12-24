import { mockApi } from "./config";
import { PublishError } from "./errors";

/** Tests on localhost send platform traffic to a pretend server. Real sites always use the real address. */
export const at = (url: string) => {
  const mock = mockApi();
  return mock ? url.replace(/^https:\/\//, `${mock}/`) : url;
};
type Opts = { token?: string; json?: unknown; form?: Record<string, string>; final?: boolean; timeout?: number } & RequestInit;

/** `final` marks the one request that makes something public. If its answer is lost, it may have worked. */
export async function call(url: string, { token, json, form, final = false, timeout = 30_000, ...init }: Opts = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (json !== undefined) headers.set("Content-Type", "application/json");
  let res: Response;
  try {
    res = await fetch(at(url), { method: json !== undefined || form ? "POST" : "GET", ...init, headers, redirect: "error",
      body: json !== undefined ? JSON.stringify(json) : form ? new URLSearchParams(form) : init.body, signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new PublishError(final ? "We lost contact while posting. Check the account before trying again." : "Could not reach the platform. Please try again.", !final);
  }
  if (res.ok) return res;
  // Log only where and what, never the reply, which could contain private details.
  // The one exception is the short error code of a refused sign-in, such as invalid_client.
  const why = form?.grant_type ? await signInError(res) : "";
  console.error("platform error", new URL(url).host, res.status, why);
  throw Object.assign(problem(res.status, final), { why: res.status < 500 && res.status !== 429 ? why : "" });
}
function problem(status: number, final: boolean) {
  if (status === 401) return new PublishError("Please reconnect this account.", true, true);
  if (status === 429) return new PublishError("The platform says you have posted too much for now. Try again later.", true);
  if (status >= 500) return new PublishError(final ? "The platform had a problem. Check the account before trying again." : "The platform is having problems. Please try again later.", !final);
  return new PublishError("The platform did not accept this. Check the text, photo or video and your account permissions.", true, false, true);
}
async function signInError(res: Response) {
  const e = await res.json().then((b) => b?.error, () => ""), code = typeof e === "string" ? e : "";
  return /^[\w.-]{1,60}$/.test(code) ? code : "";
}
