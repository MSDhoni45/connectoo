/** Plain letter marks. Platform logos have their own rules, so we do not copy them. */
const MARKS: Record<string, [string, string]> = { linkedin: ["in", "#0a66c2"], instagram: ["ig", "#c22c7a"], x: ["X", "#16181c"], youtube: ["yt", "#c4161c"], calendly: ["31", "#0b5fd9"], demo: ["oo", "#2440c8"] };
export const Mark = ({ id }: { id: string }) => <span className="mark" style={{ background: MARKS[id]?.[1] }} aria-hidden="true">{MARKS[id]?.[0]}</span>;
export const Rings = ({ className }: { className?: string }) => <svg className={className} viewBox="80 146 352 220" fill="none" strokeWidth="44" aria-hidden="true">
  <g className="ring-a"><circle cx="190" cy="256" r="88" stroke="var(--ring)" /></g><g className="ring-b"><circle cx="322" cy="256" r="88" stroke="var(--sun)" /></g><path className="ring-over" d="M190 168a88 88 0 0 1 88 88" stroke="var(--ring)" /></svg>;
