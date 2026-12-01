"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatUnits, parseUnits, type Address } from "viem";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi, vaultAbi } from "@/lib/abis";
import { explorerTx } from "@/lib/chain";
import { amount } from "@/lib/format";
import { explain, useNow, useReadyWallet, useVault } from "@/lib/hooks";
import { until } from "./hero";
import { Section, Stat } from "./ui";

const SLIP = BigInt(SITE.slippageBps);
const less = (x: bigint) => (x * (10_000n - SLIP)) / 10_000n;

/** Deposit and withdraw, between rounds. Shares are priced in kind, so the site simulates every action first. */
export function DepositPanel() {
  const { data: s } = useVault();
  const now = useNow();
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { address, ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [tab, setTab] = useState<"deposit" | "withdraw">("deposit");
  const [mode, setMode] = useState<"hype" | "both">("hype");
  const [input, setInput] = useState("");
  const [pct, setPct] = useState(100);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tx?: string } | null>(null);

  const vault = SITE.addresses.vault as Address;
  const st = SITE.stock;
  const v = s?.live ? s.vault : null;
  const H = v ? BigInt(v.hype) : 0n;
  const S = v ? BigInt(v.stock) : 0n;
  const supply = v ? BigInt(v.supply) : 0n;
  const open = !!v && !v.active;

  const read = { chainId: ELYSIUM.id, query: { enabled: IS_LIVE && !!address, refetchInterval: 20_000 } } as const;
  const shares = useReadContract({ address: vault, abi: vaultAbi, functionName: "balanceOf", args: address ? [address] : undefined, ...read });
  const stockBal = useReadContract({ address: st.address, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, ...read });
  const mine = shares.data ?? 0n;
  const myHype = supply > 0n ? (H * mine) / supply : 0n;
  const myStock = supply > 0n ? (S * mine) / supply : 0n;

  let hypeIn = 0n;
  try {
    hypeIn = input ? parseUnits(input, 18) : 0n;
  } catch {
    hypeIn = 0n;
  }
  // HYPE + stock mode: the stock that matches the HYPE at the vault's current mix.
  const stockNeeded = mode === "both" && H > 0n ? (hypeIn * S + H - 1n) / H : 0n;
  // HYPE-only mode: the part of the HYPE that buys stock first, at the pool price.
  const spot = v?.spotStrike ? BigInt(v.spotStrike) : 0n;
  const stockValue = spot > 0n ? (S * spot) / 10n ** BigInt(st.decimals) : 0n;
  const swapHype = S > 0n && H + stockValue > 0n ? (hypeIn * stockValue) / (H + stockValue) : 0n;
  const withdrawShares = (mine * BigInt(pct)) / 100n;

  const done = async (hash: `0x${string}`, text: string) => {
    setBusy("Confirming…");
    await pc!.waitForTransactionReceipt({ hash });
    setMsg({ text, tx: hash });
    setInput("");
    await Promise.all([qc.invalidateQueries({ queryKey: ["vault"] }), shares.refetch(), stockBal.refetch()]);
  };

  const run = async (fn: () => Promise<void>) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      await fn();
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };

  const deposit = () =>
    run(async () => {
      if (hypeIn === 0n) throw new Error("Enter an amount of HYPE.");
      if (S > 0n && mode === "both") {
        if ((stockBal.data ?? 0n) < stockNeeded) throw new Error(`You need ${amount(stockNeeded, st.decimals)} ${st.symbol} for this deposit.`);
        const allowance = await pc!.readContract({ address: st.address, abi: erc20Abi, functionName: "allowance", args: [address!, vault] });
        if (allowance < stockNeeded) {
          setBusy(`Approve ${st.symbol} in wallet…`);
          const h = await writeContractAsync({ address: st.address, abi: erc20Abi, functionName: "approve", args: [vault, stockNeeded], chainId: ELYSIUM.id });
          await pc!.waitForTransactionReceipt({ hash: h });
        }
        setBusy("Quoting…");
        const sim = await pc!.simulateContract({ address: vault, abi: vaultAbi, functionName: "deposit", args: [stockNeeded, 1n], value: hypeIn, account: address });
        setBusy("Confirm in wallet…");
        const hash = await writeContractAsync({ address: vault, abi: vaultAbi, functionName: "deposit", args: [stockNeeded, less(sim.result)], value: hypeIn, chainId: ELYSIUM.id });
        return done(hash, `Deposited. You received ${amount(sim.result)} shares.`);
      }
      setBusy("Quoting…");
      const sim = await pc!.simulateContract({ address: vault, abi: vaultAbi, functionName: "depositHype", args: [swapHype, 0n, 1n], value: hypeIn, account: address });
      setBusy("Confirm in wallet…");
      const hash = await writeContractAsync({ address: vault, abi: vaultAbi, functionName: "depositHype", args: [swapHype, 0n, less(sim.result)], value: hypeIn, chainId: ELYSIUM.id });
      return done(hash, `Deposited. You received about ${amount(sim.result)} shares.`);
    });

  const withdraw = (allHype: boolean) =>
    run(async () => {
      if (withdrawShares === 0n) throw new Error("You have no shares to withdraw.");
      setBusy("Quoting…");
      if (allHype) {
        const sim = await pc!.simulateContract({ address: vault, abi: vaultAbi, functionName: "withdrawToHype", args: [withdrawShares, 1n], account: address });
        setBusy("Confirm in wallet…");
        const hash = await writeContractAsync({ address: vault, abi: vaultAbi, functionName: "withdrawToHype", args: [withdrawShares, less(sim.result[0])], chainId: ELYSIUM.id });
        return done(hash, `Withdrew about ${amount(sim.result[0])} HYPE.`);
      }
      const [h, sOut] = await pc!.readContract({ address: vault, abi: vaultAbi, functionName: "previewWithdraw", args: [withdrawShares] });
      setBusy("Confirm in wallet…");
      const hash = await writeContractAsync({ address: vault, abi: vaultAbi, functionName: "withdraw", args: [withdrawShares, h, sOut], chainId: ELYSIUM.id });
      return done(hash, `Withdrew ${amount(h)} HYPE${sOut > 0n ? ` and ${amount(sOut, st.decimals)} ${st.symbol}` : ""}.`);
    });

  const closed = !IS_LIVE ? "Opens at launch" : v?.active ? `Round ${v.round} running${now < v.roundEnd ? ` · ends in ${until(v.roundEnd, now)}` : ""}` : null;

  return (
    <Section id="deposit" index="02" title="Deposit & withdraw" right={<span className="num text-[11px] text-muted">{open ? "open now" : closed}</span>}>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="grid grid-cols-2 gap-2.5 self-start">
          <Stat label="Your shares" value={IS_LIVE && address ? amount(mine) : "—"} sub={supply > 0n && mine > 0n ? `${((Number(mine) / Number(supply)) * 100).toFixed(3)}% of the vault` : " "} />
          <Stat
            label="Your part"
            accent="gold"
            value={IS_LIVE && address ? `${amount(myHype)} HYPE` : "—"}
            sub={myStock > 0n ? `+ ${amount(myStock, st.decimals)} ${st.symbol}` : v?.active ? "while the round runs, collateral is on the desk" : " "}
          />
          <p className="col-span-2 text-[12.5px] leading-relaxed text-muted">
            Shares are priced in kind: your share of the vault&apos;s HYPE and of any {st.symbol} it holds. Deposits and withdrawals open between rounds, when no option is open,
            and the vault always leaves at least {v?.settings ? Math.round(v.settings.minWindow / 3600) : 24} hours between rounds.
          </p>
        </div>

        <div className="border border-line bg-panel-2 p-4">
          <div className="grid grid-cols-2 border border-line">
            {(["deposit", "withdraw"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`num h-10 text-[12px] font-semibold uppercase tracking-[0.08em] ${tab === t ? "bg-gold text-[#1a1204]" : "text-muted hover:text-text"}`}>
                {t}
              </button>
            ))}
          </div>

          {tab === "deposit" ? (
            <div className="mt-4 space-y-3">
              {S > 0n && (
                <div className="flex gap-2 text-[12px]">
                  <button onClick={() => setMode("hype")} className={`chip ${mode === "hype" ? "border-gold/60 text-gold" : ""}`}>HYPE only</button>
                  <button onClick={() => setMode("both")} className={`chip ${mode === "both" ? "border-gold/60 text-gold" : ""}`}>HYPE + {st.symbol}</button>
                </div>
              )}
              <label className="block">
                <span className="label">HYPE</span>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value.replace(/[^0-9.]/g, ""))}
                  inputMode="decimal"
                  placeholder="0.0"
                  className="num mt-1.5 h-12 w-full border border-line bg-panel px-3 text-[18px] outline-none focus:border-gold/60"
                />
              </label>
              <p className="num text-[11.5px] leading-relaxed text-muted">
                {S === 0n
                  ? "The vault holds only HYPE right now: your HYPE goes in as it is."
                  : mode === "both"
                    ? `Also takes ${amount(stockNeeded, st.decimals)} ${st.symbol} (you have ${amount(stockBal.data ?? 0n, st.decimals)}), matching the vault's mix.`
                    : `About ${amount(swapHype)} HYPE of it buys ${st.symbol} through the pool first, so your deposit matches the vault's mix.`}
              </p>
              <button onClick={() => void deposit()} disabled={!open || !!busy} className="btn btn-gold h-12 w-full">
                {busy ?? (closed || "Deposit")}
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="label">Withdraw</span>
                <b className="num text-[14px] text-gold">{pct}% · {amount(withdrawShares)} shares</b>
              </div>
              <input type="range" min={1} max={100} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="w-full" />
              <p className="num text-[11.5px] text-muted">
                ≈ {amount(supply > 0n ? (H * withdrawShares) / supply : 0n)} HYPE
                {S > 0n ? ` + ${amount(supply > 0n ? (S * withdrawShares) / supply : 0n, st.decimals)} ${st.symbol}` : ""}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button onClick={() => void withdraw(false)} disabled={!open || !!busy || mine === 0n} className="btn h-12">
                  {S > 0n ? `HYPE + ${st.symbol}` : "Withdraw"}
                </button>
                {S > 0n && (
                  <button onClick={() => void withdraw(true)} disabled={!open || !!busy || mine === 0n} className="btn btn-gold h-12">
                    All as HYPE
                  </button>
                )}
              </div>
              {busy && <p className="num text-[12px] text-muted">{busy}</p>}
              {closed && <p className="num text-[12px] text-muted">{closed}</p>}
            </div>
          )}
          {msg && (
            <p className="num mt-3 text-[12px] text-amber">
              {msg.text}{" "}
              {msg.tx && (
                <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea underline">
                  View tx ↗
                </a>
              )}
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

export const fmtStrike = (wei: string | bigint) => amount(Number(formatUnits(BigInt(wei), 18)), 0, 4);
