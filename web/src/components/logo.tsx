import { SITE } from "@/config/site";

/** The Wheelhouse mark: a ship's wheel (eight spokes, a gold rim, a sea-blue hub). Drawn on a 64 grid. */
export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  const spokes = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={glow ? { filter: "drop-shadow(0 0 10px rgba(245,185,66,0.45))" } : undefined}
    >
      {spokes.map((a) => (
        <line
          key={a}
          x1={32 + Math.cos(a) * 7}
          y1={32 + Math.sin(a) * 7}
          x2={32 + Math.cos(a) * 28}
          y2={32 + Math.sin(a) * 28}
          stroke="#F5B942"
          strokeWidth={3.6}
          strokeLinecap="round"
        />
      ))}
      <circle cx={32} cy={32} r={18} stroke="#F5B942" strokeWidth={4} />
      <circle cx={32} cy={32} r={6} stroke="#5CC8E8" strokeWidth={4} />
    </svg>
  );
}

/** The brand name as a logo: "Wheel" + "house" in gold. */
export function Wordmark({ className = "" }: { className?: string }) {
  const name = SITE.brand.name;
  const cut = name.toLowerCase().endsWith("house") ? name.length - 5 : name.length;
  return (
    <span className={`font-semibold tracking-tight ${className}`}>
      {name.slice(0, cut)}
      <span className="text-gold">{name.slice(cut)}</span>
    </span>
  );
}
