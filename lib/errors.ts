/** A message with values in it, kept as one string so it can be stored and translated later. */
export const msg = (key: string, vars: Record<string, string | number>) => `${key}\u0001${JSON.stringify(vars)}`;
export function fill(text: string, find: (key: string) => string = (k) => k) {
  const [key, raw] = text.split("\u0001");
  let vars: Record<string, unknown> = {};
  try { if (raw) vars = JSON.parse(raw); } catch {}
  return find(key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
/** An error whose message is safe and useful to show to a user. */
export class UserError extends Error {}
/** certain = we know for sure that nothing was posted, so trying again is safe. */
export class PublishError extends UserError {
  /** The platform's own short error code, when it refused our keys or a sign-in. */
  why = "";
  constructor(message: string, public certain: boolean, public reconnect = false, public rejected = reconnect) { super(message); }
}
