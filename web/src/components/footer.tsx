import Link from "next/link";
import { SITE } from "@/config/site";

export function Footer() {
  const social = [
    ["Elystrike", SITE.links.elystrike],
    ["Montra", SITE.links.montraTrade],
    ["X", SITE.links.x],
    ["Telegram", SITE.links.telegram],
  ].filter(([, href]) => href);
  return (
    <footer className="border-t border-line">
      <div className="num mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-6 text-[11.5px] text-muted sm:px-6">
        <span>
          {SITE.brand.name} · ${SITE.brand.ticker} · Elysium mainnet
        </span>
        <span className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/docs" className="hover:text-text">Docs</Link>
          <Link href="/terms" className="hover:text-text">Terms</Link>
          <Link href="/privacy" className="hover:text-text">Privacy</Link>
          {social.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noreferrer" className="hover:text-text">
              {label} ↗
            </a>
          ))}
        </span>
      </div>
    </footer>
  );
}
