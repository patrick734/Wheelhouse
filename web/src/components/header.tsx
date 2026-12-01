"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { useVault, explain } from "@/lib/hooks";
import { short } from "@/lib/format";
import { LogoMark, Wordmark } from "./logo";

const NAV = [
  ["Vault", "/#vault"],
  ["Deposit", "/#deposit"],
  ["This round", "/#round"],
  ["History", "/#history"],
  ["Contracts", "/#contracts"],
] as const;

/** Brand, network status, wallet, and the way to Elystrike. */
export function Header() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const { data: stats } = useVault();
  const [err, setErr] = useState<string | null>(null);
  const wrongChain = isConnected && chainId !== ELYSIUM.id;

  const connect = async () => {
    setErr(null);
    try {
      const c = connectors[0];
      if (!c) throw new Error("No browser wallet found. Install MetaMask, Rabby or OKX Wallet.");
      await connectAsync({ connector: c, chainId: ELYSIUM.id });
    } catch (e) {
      setErr(explain(e));
    }
  };
  const toElysium = async () => {
    setErr(null);
    try {
      await switchChainAsync({ chainId: ELYSIUM.id });
    } catch (e) {
      setErr(explain(e));
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark size={34} glow />
          <span className="leading-tight">
            <Wordmark className="block text-[16px]" />
            <span className="num block text-[11px] text-muted">${SITE.brand.ticker}</span>
          </span>
        </Link>

        <span className={`chip ${stats?.chain.ok === false ? "border-red/50 text-red" : "border-gold/40 text-gold"}`}>
          <span className="dot !h-1.5 !w-1.5" />
          Elysium · {ELYSIUM.id}
          {stats?.chain.block ? <span className="text-muted">#{stats.chain.block.toLocaleString("en-US")}</span> : null}
        </span>
        {IS_LIVE && (
          <span className="chip border-sea/40 text-sea">
            <span className="dot !h-1.5 !w-1.5" /> Live on-chain
          </span>
        )}


        <div className="ml-auto flex items-center gap-2">
          <a href={SITE.links.elystrike} target="_blank" rel="noreferrer" className="btn btn-sea hidden sm:inline-flex">
            Elystrike desk ↗
          </a>
          {wrongChain ? (
            <button onClick={() => void toElysium()} disabled={switching} className="btn border-amber/60 text-amber">
              {switching ? "Switching…" : "Switch to Elysium"}
            </button>
          ) : isConnected && address ? (
            <button onClick={() => disconnect()} className="btn" title="Disconnect">
              <span className="dot !h-1.5 !w-1.5 text-gold" />
              {short(address)}
            </button>
          ) : (
            <button onClick={() => void connect()} disabled={isPending} className="btn btn-gold">
              {isPending ? "Connecting…" : "Connect wallet"}
            </button>
          )}
        </div>
      </div>
      {err && <p className="num mx-auto max-w-[1240px] px-4 pb-2 text-[11.5px] text-amber sm:px-6">{err}</p>}
      <nav className="border-t border-line">
        <div className="no-scrollbar mx-auto flex max-w-[1240px] gap-6 overflow-x-auto px-4 sm:px-6">
          {NAV.map(([label, href], i) => (
            <a key={href} href={href} className="num flex h-9 flex-none items-center gap-2 text-[11.5px] tracking-[0.08em] text-muted hover:text-text">
              <span className="text-dim">{String(i + 1).padStart(2, "0")}</span>
              {label.toUpperCase()}
            </a>
          ))}
          <span className="ml-auto flex flex-none items-center gap-5">
            <Link href="/docs" className="num flex h-9 items-center text-[11.5px] tracking-[0.08em] text-sea hover:text-text">
              DOCS
            </Link>
          </span>
        </div>
      </nav>
    </header>
  );
}
