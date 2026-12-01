import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SITE } from "@/config/site";

export const alt = `${SITE.brand.name} ($${SITE.brand.ticker})`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when the site's link is shared on X, Telegram and elsewhere. */
export default async function OpengraphImage() {
  const [semibold, medium] = await Promise.all([
    readFile(path.join(process.cwd(), "assets", "InterDisplay-SemiBold.otf")),
    readFile(path.join(process.cwd(), "assets", "Inter-Medium.otf")),
  ]);
  const name = SITE.brand.name;
  const cut = name.toLowerCase().endsWith("house") ? name.length - 5 : name.length;
  const chips: [string, string][] = [
    ["Cash-secured puts", "#F5B942"],
    ["Covered calls", "#5CC8E8"],
    ["Settled on Elystrike", "#7D8A96"],
  ];
  const spokes = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 70,
          background: "#050607",
          backgroundImage: "linear-gradient(rgba(245,185,66,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(245,185,66,0.06) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          color: "#E6EDF3",
          fontFamily: "Inter",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <svg width="84" height="84" viewBox="0 0 64 64" fill="none">
            {spokes.map((r) => (
              <line key={r} x1={32 + Math.cos(r) * 7} y1={32 + Math.sin(r) * 7} x2={32 + Math.cos(r) * 28} y2={32 + Math.sin(r) * 28} stroke="#F5B942" strokeWidth="3.6" strokeLinecap="round" />
            ))}
            <circle cx="32" cy="32" r="18" stroke="#F5B942" strokeWidth="4" />
            <circle cx="32" cy="32" r="6" stroke="#5CC8E8" strokeWidth="4" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 600, letterSpacing: -1.5 }}>
              <span>{name.slice(0, cut)}</span>
              <span style={{ color: "#F5B942" }}>{name.slice(cut)}</span>
            </div>
            <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: "#7D8A96", letterSpacing: 2 }}>{`$${SITE.brand.ticker} · ELYSTRIKE · ELYSIUM`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 62, fontWeight: 600, lineHeight: 1.12, letterSpacing: -1.5 }}>
          <span>A HYPE vault that sells options</span>
          <div style={{ display: "flex" }}>
            <span>and&nbsp;</span>
            <span style={{ color: "#F5B942" }}>keeps the premiums</span>
            <span>.</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 24, fontWeight: 500 }}>
          {chips.map(([t, c]) => (
            <div key={t} style={{ display: "flex", border: `2px solid ${c}`, color: c, padding: "8px 16px" }}>
              {t}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Inter", data: semibold, weight: 600, style: "normal" },
        { name: "Inter", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
