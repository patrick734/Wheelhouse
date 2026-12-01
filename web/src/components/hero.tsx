"use client";

import { SITE } from "@/config/site";
import { amount, toNum } from "@/lib/format";
import { useNow, useVault } from "@/lib/hooks";
import { Stat } from "./ui";

export function until(t: number, now: number) {
  const s = Math.max(0, t - now);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}

/** Headline, the vault's live figures and the wheel in four steps. Before launch the figures read "—". */
export function Hero() {
  const { data: s } = useVault();
  const now = useNow();
  const live = s?.live ? s : null;
  const st = SITE.stock;
  const v = live?.vault;
  const lockedHype = live ? BigInt(live.locked.hype) : 0n;
  const lockedStock = live ? BigInt(live.locked.stock) : 0n;
  const hype = v ? BigInt(v.hype) + lockedHype : 0n;
  const stock = v ? BigInt(v.stock) + lockedStock : 0n;
  const spot = v?.spotStrike ? toNum(v.spotStrike) : null;

  const status = !v
    ? { value: "—", sub: "opens at launch" }
    : v.active
      ? { value: `Round ${v.round}`, sub: now < v.roundEnd ? `running · ends in ${until(v.roundEnd, now)}` : "options expired · ready to close" }
      : { value: "Open", sub: now < v.nextStart ? `for at least ${until(v.nextStart, now)}` : "deposits & withdrawals open" };

  const steps = [
    ["Deposit HYPE", "Between rounds. You get vault shares for your part of everything it holds."],
    ["Sell puts", `Each week the vault offers cash-secured puts on ${st.symbol} on Elystrike. Buyers pay a premium up front.`],
    ["Keep premiums", `If ${st.symbol} stays above the strike, the put expires and the HYPE comes back with the premium.`],
    ["Or turn the wheel", `If a put is exercised the vault buys ${st.symbol} at the strike, then sells covered calls on it until it's back in HYPE.`],
  ];

  return (
    <div id="vault" className="scroll-mt-24">
      <div className="py-8 sm:py-12">
        <span className="label !text-sea">Elystrike options · Elysium mainnet</span>
        <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
          A HYPE vault that <span className="text-gold">sells options</span> every week and <span className="text-sea">keeps the premiums</span>.
        </h1>
        <p className="mt-4 max-w-[700px] text-[15px] leading-relaxed text-soft">
          Wheelhouse runs the wheel on {st.name}: it sells cash-secured puts for HYPE, and covered calls when it holds the stock. Settlement is physical on Elystrike, so no
          price feed can move the vault&apos;s funds. Deposit or withdraw between rounds, in HYPE.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Vault holds" value={v ? `${amount(hype)} HYPE` : "—"} sub={v ? (stock > 0n ? `+ ${amount(stock, st.decimals)} ${st.symbol}` : "no stock right now") : "from launch"} />
        <Stat
          label="Premiums earned"
          accent="gold"
          value={live ? `${amount(BigInt(live.totals.premiums))} HYPE` : "—"}
          sub={live ? `${live.totals.rounds} round${live.totals.rounds === 1 ? "" : "s"} finished` : "from launch"}
        />
        <Stat label="Status" accent="sea" value={status.value} sub={status.sub} />
        <Stat label={`${st.symbol} pool price`} value={spot ? `${amount(spot, 0, 4)} HYPE` : "—"} sub="HYPE / stock Uniswap v4 pool" />
      </div>

      <ol className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([t, d], i) => (
          <li key={t} className="panel p-4">
            <span className="num text-[12px] text-gold">{String(i + 1).padStart(2, "0")}</span>
            <b className="mt-1.5 block text-[15px] tracking-tight">{t}</b>
            <p className="mt-1.5 text-[13px] leading-relaxed text-soft">{d}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
