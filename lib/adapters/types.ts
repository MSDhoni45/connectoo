import type { Act } from "../links";
import type { Media } from "../media";
export type Options = { title?: string; visibility?: "private" | "unlisted" | "public"; kids?: boolean; ai?: boolean; link?: string; /** more photos, after the first */ more?: string[]; first?: string; story?: boolean }
export type Stats = { likes?: number; comments?: number; shares?: number; views?: number };
/** Numbers for a whole account, as far as the platform shares them. Everything except followers covers about the last 30 days. */
export type Insights = { followers?: number; reach?: number; views?: number; likes?: number; comments?: number; shares?: number; saves?: number };
export type Recent = { id: string; text: string; link?: string; at?: string; type?: string; likes?: number; comments?: number };
export type Tokens = { access: string; refresh?: string; expiresIn?: number };
type Found = Tokens & { externalId: string; handle: string };
export type Ctx = { token: string; externalId: string };
export type Comment = { id: string; author: string; text: string; on: string; at?: string };
/** To add a platform: write one of these and list it in lib/platforms.ts. */
export type Adapter = {
  id: string; name: string; note: string;
  ready: () => boolean;
  /** What a post can contain. Leave out for platforms that do not take posts. */
  post?: { maxText: number; media: "optional" | "required"; accepts: ("image" | "video")[]; video?: boolean; /** most photos in one post */ photos?: number };
  /** Extra rules for this platform. Returns what to fix, or null. */
  check?: (text: string, files: Media[]) => string | null;
  /** For platforms with many servers: the ones people can choose. */
  servers?: string[];
  /** For platforms that connect with something the person pastes in, not a sign-in page. */
  form?: { help: string; open: string; openLabel: string; fields: { key: string; label: string; hint: string; secret?: boolean }[]; connect: (v: Record<string, string>) => Promise<Tokens & { externalId: string; handle: string }> };
  /** Keeping access alive and handing it back. `own` means the access key renews itself. */
  tokens?: { refresh?: (t: { access: string; refresh?: string }) => Promise<Tokens>; revoke?: (t: { access: string; refresh?: string }, externalId: string) => Promise<void>; own?: boolean; /** Handing back one key cancels the person's other accounts too. */ shared?: boolean };
  auth?: {
    url: (a: { state: string; challenge: string; redirect: string; server?: string; /** They already have one here, so let them choose another. */ another?: boolean }) => string | Promise<string>;
    exchange: (a: { code: string; verifier: string; redirect: string; server?: string }) => Promise<Found | Found[]>;
    /** This platform always offers a choice of account. For the others we tell people to switch first. */
    picks?: boolean;
  };
  publish?: (p: { id: string; text: string; options: Options; media: Media | null; files: Media[] }, c: Ctx) => Promise<{ url?: string; ref?: string; /** what the person still has to do */ note?: string }>;
  /** Adds the first comment under the person's own new post. */
  first?: (ref: string, text: string, c: Ctx) => Promise<void>;
  stats?: (refs: string[], c: Ctx) => Promise<Record<string, Stats>>;
  insights?: (c: Ctx) => Promise<Insights | null>;
  /** The newest posts on the account, wherever they were made. */
  recent?: (c: Ctx) => Promise<Recent[]>;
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
