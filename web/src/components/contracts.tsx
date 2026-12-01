"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { useVault } from "@/lib/hooks";
import { Section } from "./ui";

/** The guardrails as the contract enforces them, and every address worth checking. */
export function Contracts() {
  const { data: s } = useVault();
  const v = s?.live ? s.vault : null;
  const g = v?.settings;
  const a = SITE.addresses;
  const rows: [string, string | null | undefined][] = [
    ["Wheelhouse vault", a.vault || null],
    ["Elystrike options desk", a.desk],
    [`${SITE.stock.symbol} (the stock)`, SITE.stock.address],
    ["Uniswap v4 PoolManager", a.poolManager],
    ["Manager (picks strikes and premiums)", v?.manager],
    ["Fee recipient", v?.feeRecipient ?? (a.feeVault || null)],
    [`$${SITE.brand.ticker} token`, a.token || null],
  ];
  const rules = g
    ? [
        `Rounds last at most ${Math.round(g.roundLength / 86400)} days; every option expires by the round's end.`,
        `At least ${Math.round(g.minWindow / 3600)} hours between rounds for deposits and withdrawals.`,
        g.putBandBps === 0 ? "Put strikes at or below the pool price." : `Put strikes at most ${g.putBandBps / 100}% above the pool price.`,
        g.callBandBps === 0 ? "Call strikes at or above the pool price." : `Call strikes at most ${g.callBandBps / 100}% below the pool price.`,
        `Premiums of at least ${g.minPremiumBps / 100}% of the strike value; at most ${g.maxOptions} options a round.`,
        `Performance fee: ${g.perfFeeBps / 100}% of premiums, taken when a round closes. Nothing is taken from deposits.`,
      ]
    : [
        "Rounds have a fixed maximum length; every option expires by the round's end.",
        "A guaranteed window between rounds for deposits and withdrawals.",
        "Strikes kept near the pool price, with a minimum premium.",
        "The fee comes only from premiums. Nothing is taken from deposits.",
      ];

  return (
    <Section id="contracts" index="05" title="Contracts & guardrails">
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <span className="label">Enforced by the vault contract</span>
          <ul className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-soft">
            {rules.map((r) => (
              <li key={r} className="flex gap-2.5">
                <span className="num text-gold">›</span>
                {r}
              </li>
            ))}
            <li className="flex gap-2.5">
              <span className="num text-gold">›</span>
              The manager can write and cancel the vault&apos;s options, and nothing else. No one can withdraw depositors&apos; funds.
            </li>
          </ul>
        </div>
        <div className="divide-y divide-line border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
