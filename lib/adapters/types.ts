import type { Act } from "../links";
import type { Media } from "../media";
export type Options = { title?: string; visibility?: "private" | "unlisted" | "public"; kids?: boolean; ai?: boolean; link?: string };
export type Tokens = { access: string; refresh?: string; expiresIn?: number };
export type Ctx = { token: string; externalId: string };
export type Comment = { id: string; author: string; text: string; on: string; at?: string };
/** To add a platform: write one of these and list it in lib/platforms.ts. */
export type Adapter = {
  id: string; name: string; note: string;
  ready: () => boolean;
  /** What a post can contain. Leave out for platforms that do not take posts. */
  post?: { maxText: number; media: "optional" | "required"; accepts: ("image" | "video")[]; video?: boolean };
  /** Extra rules for this platform. Returns what to fix, or null. */
  check?: (text: string, media: Media | null) => string | null;
  auth?: {
    url: (a: { state: string; challenge: string; redirect: string }) => string;
    exchange: (a: { code: string; verifier: string; redirect: string }) => Promise<Tokens & { externalId: string; handle: string }>;
    refresh?: (t: { access: string; refresh?: string }) => Promise<Tokens>;
    revoke?: (t: { access: string; refresh?: string }) => Promise<void>;
  };
  publish?: (p: { id: string; text: string; options: Options; media: Media | null }, c: Ctx) => Promise<{ url?: string }>;
  comments?: (c: Ctx) => Promise<Comment[]>;
  reply?: (commentId: string, text: string, c: Ctx) => Promise<void>;
  /** Hides a comment on the person's own post from everyone else. */
  hide?: (commentId: string, c: Ctx) => Promise<void>;
  /** Things to do with a post someone else made. `max` is the longest text it takes; 0 means none. Only what the platform's rules allow. */
  acts?: Partial<Record<Act, { max: number; run: (target: { id: string; url: string }, text: string, c: Ctx) => Promise<{ url?: string } | void> }>>;
  /** Looks up what a link points to, so the person sees what they are about to like or answer. */
  describe?: (id: string, c: Ctx) => Promise<string>;
};
export { env } from "../config";
