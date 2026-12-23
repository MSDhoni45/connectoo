import { at, call } from "../http";
import { UserError } from "../errors";
import { env, type Adapter, type Ctx } from "./types";

const API = "https://api.calendly.com";
const basic = () => ({ Authorization: `Basic ${Buffer.from(`${env("CALENDLY_CLIENT_ID")}:${env("CALENDLY_CLIENT_SECRET")}`).toString("base64")}` });
const token = async (form: Record<string, string>) => {
  const t = await (await call("https://auth.calendly.com/oauth/token", { headers: basic(), form: { client_id: env("CALENDLY_CLIENT_ID"), ...form } })).json();
  return { access: t.access_token as string, refresh: t.refresh_token as string, expiresIn: t.expires_in as number };
};
export const calendly: Adapter = {
  id: "calendly", name: "Calendly", note: "Booking links and meetings",
  ready: () => !!(env("CALENDLY_CLIENT_ID") && env("CALENDLY_CLIENT_SECRET")),
  auth: {
    url: ({ state, challenge, redirect }) => at(`https://auth.calendly.com/oauth/authorize?${new URLSearchParams({ client_id: env("CALENDLY_CLIENT_ID"), response_type: "code", redirect_uri: redirect, state, code_challenge: challenge, code_challenge_method: "S256", scope: "users:read event_types:read scheduled_events:read scheduling_links:write" })}`),
    async exchange({ code, verifier, redirect }) {
      const t = await token({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect });
      const { resource } = await (await call(`${API}/users/me`, { token: t.access })).json();
      return { ...t, externalId: resource.uri, handle: resource.name };
    },
  },
  tokens: {
    refresh: ({ refresh }) => token({ grant_type: "refresh_token", refresh_token: refresh! }),
  },
};
export async function eventTypes({ token, externalId }: Ctx) {
  const r = await (await call(`${API}/event_types?${new URLSearchParams({ user: externalId, active: "true", count: "50" })}`, { token })).json();
  return r.collection.map((e: any) => ({ id: e.uri as string, name: e.name as string, minutes: e.duration as number, link: e.scheduling_url as string }));
}
export async function bookings({ token, externalId }: Ctx) {
  const r = await (await call(`${API}/scheduled_events?${new URLSearchParams({ user: externalId, status: "active", min_start_time: new Date().toISOString(), sort: "start_time:asc", count: "20" })}`, { token })).json();
  return r.collection.map((e: any) => ({ name: e.name as string, starts: e.start_time as string, ends: e.end_time as string }));
}
export async function bookingLink(ctx: Ctx, eventType: string) {
  if (!(await eventTypes(ctx)).some((e: { id: string }) => e.id === eventType)) throw new UserError("That meeting type was not found.");
  const r = await (await call(`${API}/scheduling_links`, { token: ctx.token, json: { max_event_count: 1, owner: eventType, owner_type: "EventType" } })).json();
  return r.resource.booking_url as string;
}
