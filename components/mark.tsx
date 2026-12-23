/** Plain letter marks. Platform logos have their own rules, so we do not copy them. */
const MARKS: Record<string, string> = { linkedin: "in", instagram: "ig", x: "X", youtube: "yt", calendly: "31", demo: "oo" };
export const Mark = ({ id }: { id: string }) => <span className="mark" data-p={id} aria-hidden="true">{MARKS[id]}</span>;
export const Rings = ({ className }: { className?: string }) => <svg className={className} viewBox="80 146 352 220" fill="none" strokeWidth="44" aria-hidden="true">
  <circle cx="190" cy="256" r="88" stroke="var(--ring)" /><circle cx="322" cy="256" r="88" stroke="var(--ring2)" /><path d="M190 168a88 88 0 0 1 88 88" stroke="var(--ring)" /></svg>;
const ICONS = { like: "M7 21V10l5-7c1.7 0 2.4 1.3 2 3l-.8 3.5H19a2 2 0 0 1 2 2.4l-1.4 7a2 2 0 0 1-2 1.6H7zM3 10h4v11H3z", comment: "M4 5h16v11H11l-5 4v-4H4z", share: "M4 12v7h16v-7M12 3v12M8 7l4-4 4 4", post: "M4 20l1-5L16 4l4 4L9 19z", hide: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM5 20L19 4", clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2", yes: "M4 12.5l5 5L20 6.5" };
export const Icon = ({ name }: { name: keyof typeof ICONS }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;
