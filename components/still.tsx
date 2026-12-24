/** The studio's own picture: glazed pots under one lamp. Drawn once, then framed the way each platform frames it. */
const POTS: { x: number; c: [string, string, string]; r: [number, number][] }[] = [
  { x: 235, c: ["#ffb3a7", "#f2503f", "#7d1418"], r: [[52, 470], [40, 505], [46, 540], [112, 610], [138, 690], [112, 775], [70, 830]] },
  { x: 520, c: ["#a9c4ff", "#2f5bea", "#0c1f66"], r: [[34, 250], [30, 300], [34, 390], [52, 470], [104, 570], [118, 680], [92, 780], [66, 845]] },
  { x: 815, c: ["#ffe49a", "#f5a81c", "#7c3f05"], r: [[150, 560], [158, 600], [150, 680], [118, 770], [74, 835], [70, 850]] },
  { x: 1090, c: ["#a8dcc4", "#17775a", "#06291f"], r: [[60, 340], [46, 372], [50, 410], [128, 500], [150, 610], [122, 730], [78, 820], [74, 846]] },
  { x: 1375, c: ["#efe3ff", "#a98be8", "#3f2a78"], r: [[44, 520], [36, 548], [66, 600], [108, 670], [104, 760], [66, 832]] },
];
/** A smooth outline through the points on one side, mirrored on the other. */
function outline(x: number, r: [number, number][]) {
  const line = (side: number, pts: [number, number][]) => pts.slice(1).map(([w, y], i) => { const [pw, py] = pts[i], m = (py + y) / 2; return `C${x + side * pw} ${m} ${x + side * w} ${m} ${x + side * w} ${y}`; }).join("");
  const last = r[r.length - 1];
  return `M${x + r[0][0]} ${r[0][1]}${line(1, r)}Q${x} ${last[1] + 26} ${x - last[0]} ${last[1]}${line(-1, [...r].reverse())}Z`;
}
export const StillArt = () => <svg className="art" aria-hidden="true"><defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".8" stopColor="#fff" stopOpacity="0" /></linearGradient>
  <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".45" /></linearGradient>
  <radialGradient id="lamp"><stop offset="0" stopColor="#fff" stopOpacity=".62" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
  <radialGradient id="shade"><stop offset="0" stopColor="#1a0508" stopOpacity=".62" /><stop offset="1" stopColor="#1a0508" stopOpacity="0" /></radialGradient>
  <radialGradient id="shine"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
  {POTS.map((p, i) => <linearGradient key={i} id={`pot${i}`}><stop offset="0" stopColor={p.c[1]} /><stop offset=".27" stopColor={p.c[0]} /><stop offset=".55" stopColor={p.c[1]} /><stop offset="1" stopColor={p.c[2]} /></linearGradient>)}
  <symbol id="still" viewBox="0 0 1600 1000"><rect className="wall" width="1600" height="1000" /><rect width="1600" height="1000" fill="url(#wall)" /><ellipse cx="560" cy="330" rx="720" ry="520" fill="url(#lamp)" /><rect className="table" y="770" width="1600" height="230" /><rect y="770" width="1600" height="230" fill="url(#desk)" />
    {POTS.map((p, i) => { const end = p.r[p.r.length - 1], [w, y] = p.r[0], wide = Math.max(...p.r.map((x) => x[0])), top = p.r[Math.floor(p.r.length / 2)][1];
      return <g key={i}><ellipse cx={p.x + wide * 0.75} cy={end[1] + 14} rx={wide * 1.75} ry="30" fill="url(#shade)" /><path d={outline(p.x, p.r)} fill={`url(#pot${i})`} /><ellipse cx={p.x - wide * 0.42} cy={top + 6} rx={wide * 0.16} ry={wide * 0.5} fill="url(#shine)" /><ellipse cx={p.x} cy={y} rx={w} ry={w * 0.2} fill={p.c[2]} /><ellipse cx={p.x} cy={y} rx={w} ry={w * 0.2} fill="none" stroke={p.c[0]} strokeWidth="4" /></g>; })}
  </symbol></defs></svg>;
/** `view` is the part of the picture this frame shows. */
export const Still = ({ view = "0 0 1600 1000" }: { view?: string }) => <svg className="still" viewBox={view} preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href="#still" width="1600" height="1000" /></svg>;
