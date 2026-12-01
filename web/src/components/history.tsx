"use client";

import { IS_LIVE, SITE } from "@/config/site";
import { explorerTx } from "@/lib/chain";
import { amount } from "@/lib/format";
import { useVault } from "@/lib/hooks";
import { Section } from "./ui";

/** Every finished round, from the vault's RoundEnded events. */
export function History() {
  const { data: s } = useVault();
  const rows = s?.history ?? [];
  const st = SITE.stock;
  return (
    <Section id="history" index="04" title="Round history" right={<span className="num text-[11px] text-muted">{s?.live ? `${s.totals.rounds} rounds` : ""}</span>}>
      {!IS_LIVE || rows.length === 0 ? (
        <p className="text-sm text-muted">{IS_LIVE ? "No finished rounds yet." : "Finished rounds show here once the vault is live."} Each one lists the premiums it earned and what the vault held after.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="num w-full min-w-[620px] text-[12.5px]">
            <thead className="text-left text-muted">
              <tr className="border-b border-line">
                {["Round", "Premiums", "Fee", "Vault after", "Closed", ""].map((h) => (
                  <th key={h} className="px-3 py-2 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.round} className="border-b border-line/60 last:border-0">
                  <td className="px-3 py-2">{r.round}</td>
                  <td className="px-3 py-2 text-gold">{amount(BigInt(r.premiums))} HYPE</td>
                  <td className="px-3 py-2 text-muted">{amount(BigInt(r.fee))} HYPE</td>
                  <td className="px-3 py-2">
                    {amount(BigInt(r.hype))} HYPE{BigInt(r.stock) > 0n ? ` + ${amount(BigInt(r.stock), st.decimals)} ${st.symbol}` : ""}
                  </td>
                  <td className="px-3 py-2 text-muted">{r.timestamp ? new Date(r.timestamp * 1000).toISOString().slice(0, 10) : ""}</td>
                  <td className="px-3 py-2">
                    <a href={explorerTx(r.txHash)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
                      tx ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
