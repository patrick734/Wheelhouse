"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { useAccount, useConnect, useSwitchChain } from "wagmi";
import { ELYSIUM } from "@/config/site";
import type { VaultStats } from "./types";

export function useVault() {
  return useQuery<VaultStats>({
    queryKey: ["vault"],
    queryFn: async () => {
      const r = await fetch("/api/vault", { cache: "no-store" });
      if (!r.ok) throw new Error("vault");
      return r.json();
    },
    refetchInterval: 15_000,
  });
}

/** A clock that ticks every second, for countdowns. */
export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Connected, and on Elysium: connects or switches (adding the network to the wallet if needed) first. */
export function useReadyWallet() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const onElysium = chainId === ELYSIUM.id;
  const ensure = async () => {
    if (!isConnected) {
      const c = connectors[0];
      if (!c) throw new Error("No browser wallet found. Install MetaMask, Rabby or OKX Wallet.");
      await connectAsync({ connector: c, chainId: ELYSIUM.id });
    }
    if (chainId !== ELYSIUM.id) await switchChainAsync({ chainId: ELYSIUM.id });
  };
  return { address, isConnected, onElysium, ensure };
}

const FRIENDLY: Record<string, string> = {
  RoundActive: "A round is running. Deposits and withdrawals open again when it ends.",
  Slippage: "The amounts moved before your transaction. Try again for a fresh quote.",
  CapReached: "The vault is full for now (deposit cap reached).",
  BadAmounts: "Those amounts don't match the vault's mix. Refresh and try again.",
  TransferFailed: "A transfer failed. Try again.",
};

/** Turns wallet and contract errors into a sentence a holder can act on. */
export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled it in your wallet.";
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName;
    if (name && FRIENDLY[name]) return FRIENDLY[name];
    if (/insufficient funds/i.test(e.message)) return "Not enough HYPE in your wallet for gas.";
    return e.shortMessage || e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}
