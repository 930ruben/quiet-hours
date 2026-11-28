import { useId } from "react";
import type { Cafe } from "../data/types";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = 320;
const H = 180;

/** A drawn, stylised street map tile: river, streets in two weights, building blocks, the café's street named, and a pin. */
export function MapTile({ cafe, height = 168, label = true }: { cafe: Cafe; height?: number; label?: boolean }) {
  const r = rng(hash(cafe.id + cafe.street));
  const uid = useId().replace(/:/g, "");
  const cx = W / 2;
  const cy = H / 2 + 6;

  // Main street through the pin, at a café-specific angle with a gentle bend.
  const a = (r() - 0.5) * 0.9;
  const dx = Math.cos(a) * 220;
  const dy = Math.sin(a) * 220;
  const bend = (r() - 0.5) * 40;
  const main = `M ${cx - dx} ${cy - dy} Q ${cx - dx / 3} ${cy - dy / 3 + bend} ${cx} ${cy} T ${cx + dx} ${cy + dy}`;

  // Cross streets.
  const cross = Array.from({ length: 3 }, (_, i) => {
    const t = (i - 1) * (90 + r() * 30) + (r() - 0.5) * 20;
    const ox = cx + Math.cos(a) * t;
    const oy = cy + Math.sin(a) * t;
    const b = a + Math.PI / 2 + (r() - 0.5) * 0.6;
    const L = 160;
    return `M ${ox - Math.cos(b) * L} ${oy - Math.sin(b) * L} L ${ox + Math.cos(b) * L} ${oy + Math.sin(b) * L}`;
  });

  // Lanes.
  const lanes = Array.from({ length: 5 }, () => {
    const x = r() * W;
    const y = r() * H;
    const b = r() * Math.PI;
    const L = 30 + r() * 50;
    return `M ${x} ${y} l ${Math.cos(b) * L} ${Math.sin(b) * L}`;
  });

  // River Wear-style meander along one edge.
  const side = r() > 0.5 ? 1 : -1;
  const ry = side > 0 ? H - 18 - r() * 20 : 18 + r() * 20;
  const river = `M -20 ${ry} C ${W * 0.25} ${ry - side * 46}, ${W * 0.55} ${ry + side * 34}, ${W + 20} ${ry - side * 20}`;

  // Building blocks scattered off the streets.
  const blocks = Array.from({ length: 14 }, () => ({
    x: r() * (W - 30), y: r() * (H - 24), w: 16 + r() * 26, h: 10 + r() * 16, rot: (a * 180) / Math.PI,
  })).filter((b) => Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy) > 34);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height={height}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`Map of ${cafe.street}, Durham, with a pin at ${cafe.name}`}
      style={{ borderRadius: "var(--r-md)", background: "#EBE2D3" }}
    >
      <defs>
        <clipPath id={`clip-${uid}`}><rect width={W} height={H} rx="8" /></clipPath>
      </defs>
      <g clipPath={`url(#clip-${uid})`}>
        <rect width={W} height={H} fill="#EBE2D3" />
        {blocks.map((b, i) => (
          <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="2" fill="#E2D6C4" opacity="0.7"
            transform={`rotate(${b.rot} ${b.x + b.w / 2} ${b.y + b.h / 2})`} />
        ))}
        <path d={river} stroke="#C9D3D2" strokeWidth="22" fill="none" strokeLinecap="round" />
        <path d={river} stroke="#B7C4C3" strokeWidth="1" fill="none" strokeDasharray="2 5" opacity="0.8" />
        {lanes.map((d, i) => <path key={i} d={d} stroke="#F7F3EC" strokeWidth="3" strokeLinecap="round" fill="none" />)}
        {cross.map((d, i) => (
          <g key={i}>
            <path d={d} stroke="#D9CBB6" strokeWidth="9" strokeLinecap="round" fill="none" />
            <path d={d} stroke="#FBF8F3" strokeWidth="7" strokeLinecap="round" fill="none" />
          </g>
        ))}
        <path id={`main-${uid}`} d={main} stroke="#D2C2AB" strokeWidth="15" strokeLinecap="round" fill="none" />
        <path d={main} stroke="#FFFDF9" strokeWidth="13" strokeLinecap="round" fill="none" />
        {label && (
          <text fontFamily="DM Sans, sans-serif" fontSize="8.5" fontWeight="600" letterSpacing="1.4" fill="#6B5B50" dy="3">
            <textPath href={`#main-${uid}`} startOffset="22%">{cafe.street.toUpperCase()}</textPath>
          </text>
        )}
        {/* Pin */}
        <ellipse cx={cx} cy={cy + 1} rx="9" ry="3" fill="#2A1F1A" opacity="0.15" />
        <circle cx={cx} cy={cy} r="20" fill="#C8743A" opacity="0.14" />
        <path
          d={`M ${cx} ${cy} C ${cx - 3} ${cy - 8}, ${cx - 11} ${cy - 13}, ${cx - 11} ${cy - 21} A 11 11 0 1 1 ${cx + 11} ${cy - 21} C ${cx + 11} ${cy - 13}, ${cx + 3} ${cy - 8}, ${cx} ${cy} Z`}
          fill="#C8743A" stroke="#2A1F1A" strokeWidth="1.5" strokeLinejoin="round"
        />
        <circle cx={cx} cy={cy - 21} r="4" fill="#2A1F1A" />
        {/* North marker */}
        <g transform={`translate(${W - 22} 20)`} opacity="0.7">
          <path d="M0 -8 L4 4 L0 1 L-4 4 Z" fill="#6B5B50" />
          <text y="15" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontSize="8" fontWeight="700" fill="#6B5B50">N</text>
        </g>
      </g>
    </svg>
  );
}
