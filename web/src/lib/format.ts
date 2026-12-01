import { formatUnits } from "viem";

const n = (v: number, max = 2, min = 0) => v.toLocaleString("en-US", { maximumFractionDigits: max, minimumFractionDigits: min });

/** Token amounts: 1.23M, 45.6K, 12.3456 */
export function amount(v: bigint | number, decimals = 18, digits = 4): string {
  const x = typeof v === "bigint" ? Number(formatUnits(v, decimals)) : v;
  if (!Number.isFinite(x)) return "—";
  const a = Math.abs(x);
  if (a >= 1e9) return `${n(x / 1e9, 2)}B`;
  if (a >= 1e6) return `${n(x / 1e6, 2)}M`;
  if (a >= 1e4) return `${n(x / 1e3, 1)}K`;
  if (a >= 1) return n(x, 2);
  if (a === 0) return "0";
  return n(x, digits);
}

export function usd(v: number | null | undefined, compact = true): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (compact && a >= 1e6) return `$${n(v / 1e6, 2)}M`;
  if (compact && a >= 1e4) return `$${n(v / 1e3, 1)}K`;
  return `$${n(v, a < 1 ? 4 : 2, a < 1 ? 2 : 2)}`;
}

export const pct = (v: number | null | undefined, digits = 2) => (v == null || !Number.isFinite(v) ? "—" : `${n(v, digits, digits)}%`);

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function ago(unixSeconds: number): string {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const toNum = (v: bigint | string, decimals = 18) => Number(formatUnits(BigInt(v), decimals));
