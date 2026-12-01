"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Address } from "viem";
import { usePublicClient, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { vaultAbi } from "@/lib/abis";
import { explorerTx } from "@/lib/chain";
import { amount, short } from "@/lib/format";
import { explain, useNow, useReadyWallet, useVault } from "@/lib/hooks";
import { fmtStrike } from "./deposit";
import { until } from "./hero";
import { Section } from "./ui";

const STATE_LABEL = { offered: "Offered", sold: "Sold", exercised: "Exercised", expired: "Expired", cancelled: "Cancelled" } as const;
const STATE_COLOR = { offered: "text-muted", sold: "text-sea", exercised: "text-gold", expired: "text-soft", cancelled: "text-dim" } as const;

/** This round's options on Elystrike, and the button anyone can press to close a finished round. */
export function Round() {
  const { data: s } = useVault();
  const now = useNow();
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { address, ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tx?: string } | null>(null);
  const v = s?.live ? s.vault : null;
  const st = SITE.stock;
  const opts = s?.options ?? [];
  const lastExpiry = opts.filter((o) => o.state === "offered" || o.state === "sold").reduce((m, o) => Math.max(m, o.expiry), 0);
  const closable = !!v?.active && (opts.length ? now >= lastExpiry : now >= Math.min(v.roundStart + 86400, v.roundEnd));

  const close = async () => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      const vault = SITE.addresses.vault as Address;
      await pc!.simulateContract({ address: vault, abi: vaultAbi, functionName: "endRound", account: address });
      setBusy("Confirm in wallet…");
      const hash = await writeContractAsync({ address: vault, abi: vaultAbi, functionName: "endRound", chainId: ELYSIUM.id });
      setBusy("Closing…");
      await pc!.waitForTransactionReceipt({ hash });
      setMsg({ text: "Round closed. Deposits and withdrawals are open.", tx: hash });
      await qc.invalidateQueries({ queryKey: ["vault"] });
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      id="round"
      index="03"
      title="This round"
      right={<span className="num text-[11px] text-muted">{v?.active ? `round ${v.round} · ${now < v.roundEnd ? `ends in ${until(v.roundEnd, now)}` : "past its end"}` : v ? "between rounds" : ""}</span>}
    >
      {!IS_LIVE ? (
        <p className="text-sm text-muted">The vault&apos;s options show here once it&apos;s live: every put and call it writes on Elystrike, its strike, premium and what happened to it.</p>
      ) : !v?.active ? (
        <p className="text-sm text-muted">No round is running. Deposits and withdrawals are open; the next round writes its options here.</p>
      ) : (
        <>
          <div className="overflow-x-auto border border-line">
            <table className="num w-full min-w-[640px] text-[12.5px]">
              <thead className="text-left text-muted">
                <tr className="border-b border-line">
                  {["#", "Type", "Size", "Strike", "Premium", "Expires", "Status"].map((h) => (
                    <th key={h} className="px-3 py-2 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {opts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-muted">No options written yet this round.</td>
                  </tr>
                )}
                {opts.map((o) => (
                  <tr key={o.id} className="border-b border-line/60 last:border-0">
                    <td className="px-3 py-2 text-dim">{o.id}</td>
                    <td className={`px-3 py-2 ${o.kind === "put" ? "text-sea" : "text-gold"}`}>{o.kind === "put" ? "Put" : "Call"}</td>
                    <td className="px-3 py-2">{amount(BigInt(o.size), st.decimals)} {st.symbol}</td>
                    <td className="px-3 py-2">{fmtStrike(o.strike)} HYPE</td>
                    <td className="px-3 py-2">{amount(BigInt(o.premium))} HYPE</td>
                    <td className="px-3 py-2">{now < o.expiry ? `in ${until(o.expiry, now)}` : "expired"}</td>
                    <td className={`px-3 py-2 ${STATE_COLOR[o.state]}`}>
                      {STATE_LABEL[o.state]}
                      {o.holder && o.state !== "cancelled" ? <span className="text-dim"> · {short(o.holder)}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="num text-[12px] text-muted">
              On the desk: {amount(BigInt(s!.locked.hype))} HYPE in puts{BigInt(s!.locked.stock) > 0n ? ` · ${amount(BigInt(s!.locked.stock), st.decimals)} ${st.symbol} in calls` : ""}
            </p>
            <button onClick={() => void close()} disabled={!closable || !!busy} className="btn btn-sea">
              {busy ?? (closable ? "Close the round" : "Closes after the last expiry")}
            </button>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-dim">Anyone can close a round once its options have expired. Closing returns the collateral and opens deposits and withdrawals.</p>
          {msg && (
            <p className="num mt-2 text-[12px] text-amber">
              {msg.text}{" "}
              {msg.tx && (
                <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea underline">
                  View tx ↗
                </a>
              )}
            </p>
          )}
        </>
      )}
    </Section>
  );
}
