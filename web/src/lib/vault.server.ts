import "server-only";
import { parseAbiItem, type Address } from "viem";
import { IS_LIVE, SITE } from "@/config/site";
import { deskAbi, vaultAbi } from "./abis";
import { publicClient } from "./chain";
import { logsInChunks } from "./logs";
import type { RoundRecord, VaultOption, VaultStats } from "./types";

const roundEnded = parseAbiItem("event RoundEnded(uint64 indexed round, uint256 premiums, uint256 fee, uint256 hype, uint256 stock, uint256 supply)");
const STATES = ["offered", "offered", "sold", "exercised", "expired", "cancelled"] as const;

type Cache<T> = { at: number; value: T } | null;
let core: Cache<VaultStats> = null;
let hist: Cache<{ records: RoundRecord[]; premiums: bigint; fees: bigint }> = null;

function empty(): VaultStats {
  return {
    live: false,
    updatedAt: Date.now(),
    chain: { ok: true, block: null },
    vault: {
      address: null,
      hype: "0",
      stock: "0",
      supply: "0",
      active: false,
      round: 0,
      roundStart: 0,
      roundEnd: 0,
      nextStart: 0,
      spotStrike: null,
      manager: null,
      feeRecipient: null,
      settings: null,
    },
    options: [],
    locked: { hype: "0", stock: "0" },
    totals: { premiums: "0", fees: "0", rounds: 0 },
    history: [],
  };
}

/** The vault's state: empty before it's deployed, live Elysium reads after (cached 15s; round history 60s). */
export async function getVaultStats(): Promise<VaultStats> {
  if (!IS_LIVE) return empty();
  if (core && Date.now() - core.at < 15_000) return core.value;
  const value = await readLive();
  core = { at: Date.now(), value };
  return value;
}

async function readLive(): Promise<VaultStats> {
  const c = publicClient();
  const vault = SITE.addresses.vault as Address;
  const v = { address: vault, abi: vaultAbi } as const;
  const block = await c.getBlockNumber().catch(() => null);
  const [holdings, supply, active, round, roundStart, roundEnd, nextStart, manager, feeRecipient, settings, open] = await c.multicall({
    allowFailure: false,
    contracts: [
      { ...v, functionName: "holdings" },
      { ...v, functionName: "totalSupply" },
      { ...v, functionName: "active" },
      { ...v, functionName: "roundId" },
      { ...v, functionName: "roundStart" },
      { ...v, functionName: "roundEnd" },
      { ...v, functionName: "nextStart" },
      { ...v, functionName: "manager" },
      { ...v, functionName: "feeRecipient" },
      { ...v, functionName: "settings" },
      { ...v, functionName: "openOptions" },
    ],
  });
  const spot = await c.readContract({ ...v, functionName: "spotStrike" }).catch(() => null);

  // This round's options, straight from Elystrike.
  const ids = active ? (open as readonly bigint[]) : [];
  const raw = ids.length
    ? await c.multicall({ allowFailure: false, contracts: ids.map((id) => ({ address: SITE.addresses.desk, abi: deskAbi, functionName: "get" as const, args: [id] as const })) })
    : [];
  const options: VaultOption[] = raw.map((o, i) => ({
    id: ids[i].toString(),
    kind: o.kind === 0 ? "call" : "put",
    state: STATES[o.state] ?? "offered",
    size: o.size.toString(),
    strike: o.strike.toString(),
    premium: o.premium.toString(),
    expiry: Number(o.expiry),
    holder: o.holder === "0x0000000000000000000000000000000000000000" ? null : o.holder,
  }));
  let lockedHype = 0n;
  let lockedStock = 0n;
  for (const o of raw) {
    if (o.state !== 1 && o.state !== 2) continue;
    if (o.kind === 1) lockedHype += o.collateral;
    else lockedStock += o.collateral;
  }

  const s = settings as readonly [number, number, number, number, number, number, number, bigint];
  const h = await history(vault);
  return {
    live: true,
    updatedAt: Date.now(),
    chain: { ok: block != null, block: block == null ? null : Number(block) },
    vault: {
      address: vault,
      hype: holdings[0].toString(),
      stock: holdings[1].toString(),
      supply: supply.toString(),
      active,
      round: Number(round),
      roundStart: Number(roundStart),
      roundEnd: Number(roundEnd),
      nextStart: Number(nextStart),
      spotStrike: spot == null ? null : spot.toString(),
      manager,
      feeRecipient,
      settings: {
        roundLength: Number(s[0]),
        minWindow: Number(s[1]),
        putBandBps: Number(s[2]),
        callBandBps: Number(s[3]),
        minPremiumBps: Number(s[4]),
        perfFeeBps: Number(s[5]),
        maxOptions: Number(s[6]),
        maxSupply: s[7].toString(),
      },
    },
    options,
    locked: { hype: lockedHype.toString(), stock: lockedStock.toString() },
    totals: { premiums: h.premiums.toString(), fees: h.fees.toString(), rounds: h.records.length },
    history: h.records.slice(0, 26),
  };
}

async function history(vault: Address) {
  if (hist && Date.now() - hist.at < 60_000) return hist.value;
  try {
    const c = publicClient();
    const latest = await c.getBlockNumber();
    const logs = await logsInChunks(BigInt(SITE.addresses.vaultDeployBlock || 0), latest, (a, b) => c.getLogs({ address: vault, event: roundEnded, fromBlock: a, toBlock: b }));
    const recent = logs.slice(-26).reverse();
    const times = await Promise.all(recent.map((l) => c.getBlock({ blockNumber: l.blockNumber! }).then((b) => Number(b.timestamp)).catch(() => 0)));
    const records: RoundRecord[] = recent.map((l, i) => ({
      round: Number(l.args.round),
      premiums: String(l.args.premiums),
      fee: String(l.args.fee),
      hype: String(l.args.hype),
      stock: String(l.args.stock),
      supply: String(l.args.supply),
      txHash: l.transactionHash!,
      timestamp: times[i],
    }));
    const value = {
      records,
      premiums: logs.reduce((s, l) => s + (l.args.premiums ?? 0n), 0n),
      fees: logs.reduce((s, l) => s + (l.args.fee ?? 0n), 0n),
    };
    hist = { at: Date.now(), value };
    return value;
  } catch {
    return hist?.value ?? { records: [], premiums: 0n, fees: 0n };
  }
}
