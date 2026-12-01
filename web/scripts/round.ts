/**
 * The manager's tool for running Wheelhouse rounds.
 *
 *   npm run round -- status                                              vault, round, options, pool price, limits
 *   npm run round -- start                                               starts a round
 *   npm run round -- put  --size 20 --strike 2.2 --premium 0.6 --days 6  offers a cash-secured put
 *   npm run round -- call --size 20 --strike 2.5 --premium 0.5 --days 6  offers a covered call
 *   npm run round -- cancel --id 41                                      takes an unsold offer back
 *   npm run round -- end                                                 closes the round (anyone can)
 *
 * Strikes are HYPE per whole stock token, premiums are HYPE in total, size is stock tokens. `--buyby <hours>` limits
 * how long an offer can be bought (default: until expiry). Add `--yes` to skip the confirmation.
 * The key comes from MANAGER_PRIVATE_KEY or a hidden prompt; it's never written anywhere.
 */
import readline from "node:readline";
import { createWalletClient, formatUnits, http, parseUnits, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ELYSIUM, SITE } from "../src/config/site";
import { deskAbi, vaultAbi } from "../src/lib/abis";
import { elysium, explorerTx, publicClient } from "../src/lib/chain";

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const need = (name: string) => opt(name) ?? fail(`Missing --${name}.`);
const line = (s = "") => console.log(s);
const fail = (msg: string): never => {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
};
const fmt = (v: bigint, d = 18) => Number(formatUnits(v, d)).toLocaleString("en-US", { maximumFractionDigits: 6 });
const STATES = ["none", "offered", "sold", "exercised", "expired", "cancelled"];

function ask(q: string, hidden = false): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    const r = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    r._writeToOutput = (s: string) => {
      if (s.includes(q)) r.output.write(q);
    };
  }
  return new Promise((resolve) =>
    rl.question(q, (a) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(a.trim());
    }),
  );
}

async function main() {
  const vault = (process.env.WHEELHOUSE_VAULT || SITE.addresses.vault) as Address;
  if (!vault) fail("Set addresses.vault in src/config/site.ts (or WHEELHOUSE_VAULT) first.");
  const c = publicClient();
  const chainId = await c.getChainId().catch(() => fail(`Can't reach Elysium at ${ELYSIUM.rpc}.`));
  if (chainId !== ELYSIUM.id) fail(`The RPC is on chain ${chainId}, not Elysium (${ELYSIUM.id}).`);
  const v = { address: vault, abi: vaultAbi } as const;
  const st = SITE.stock;

  const [active, round, roundEnd, nextStart, holdings, settings, open, manager, desk] = await c.multicall({
    allowFailure: false,
    contracts: [
      { ...v, functionName: "active" },
      { ...v, functionName: "roundId" },
      { ...v, functionName: "roundEnd" },
      { ...v, functionName: "nextStart" },
      { ...v, functionName: "holdings" },
      { ...v, functionName: "settings" },
      { ...v, functionName: "openOptions" },
      { ...v, functionName: "manager" },
      { ...v, functionName: "desk" },
    ],
  });
  const spot = await c.readContract({ ...v, functionName: "spotStrike" });
  const [roundLength, , putBand, callBand, minPremium, , maxOptions] = settings;
  // Chain time, not this computer's clock: expiries are checked against the block timestamp.
  const now = Number((await c.getBlock()).timestamp);

  line(`Vault        ${vault}`);
  line(`Holds        ${fmt(holdings[0])} HYPE · ${fmt(holdings[1], st.decimals)} ${st.symbol}`);
  line(`Pool price   ${fmt(spot)} HYPE per ${st.symbol}`);
  line(
    `Round        ${active ? `${round} running, ends ${new Date(Number(roundEnd) * 1000).toISOString()}` : `none (next may start ${Number(nextStart) > now ? new Date(Number(nextStart) * 1000).toISOString() : "now"})`}`,
  );
  line(
    `Limits       puts ≤ ${fmt((spot * BigInt(10_000 + putBand)) / 10_000n)} HYPE · calls ≥ ${fmt((spot * BigInt(10_000 - callBand)) / 10_000n)} HYPE · premium ≥ ${minPremium / 100}% of strike value · ${maxOptions} options/round · rounds ≤ ${roundLength / 86400}d`,
  );
  if (active && open.length) {
    const opts = await c.multicall({ allowFailure: false, contracts: open.map((id) => ({ address: desk, abi: deskAbi, functionName: "get" as const, args: [id] as const })) });
    opts.forEach((o, i) =>
      line(
        `  #${open[i]} ${o.kind === 0 ? "call" : "put "} ${fmt(o.size, st.decimals)} ${st.symbol} @ ${fmt(o.strike)} HYPE · premium ${fmt(o.premium)} · ${STATES[o.state]} · expires ${new Date(Number(o.expiry) * 1000).toISOString()}`,
      ),
    );
  }
  if (!cmd || cmd === "status") return;

  // Everything below sends a transaction.
  let key = process.env.MANAGER_PRIVATE_KEY?.trim() || (await ask("Manager private key (hidden): ", true));
  if (!key.startsWith("0x")) key = `0x${key}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) fail("That isn't a private key (64 hex characters).");
  const account = privateKeyToAccount(key as Hex);
  if (cmd !== "end" && account.address.toLowerCase() !== manager.toLowerCase()) fail(`That key is for ${account.address}; the vault's manager is ${manager}.`);
  const w = createWalletClient({ account, chain: elysium, transport: http(process.env.ELYSIUM_RPC_URL || ELYSIUM.rpc) });

  let send: () => Promise<Hex>;
  let what: string;
  if (cmd === "start") {
    const { request } = await c.simulateContract({ ...v, functionName: "startRound", account });
    send = () => w.writeContract(request);
    what = `Start round ${Number(round) + 1} (up to ${roundLength / 86400} days)`;
  } else if (cmd === "put" || cmd === "call") {
    const size = parseUnits(need("size"), st.decimals);
    const strike = parseUnits(need("strike"), 18);
    const premium = parseUnits(need("premium"), 18);
    const expiry = BigInt(now + Math.round(Number(need("days")) * 86400));
    const buyBy = opt("buyby") ? BigInt(now + Math.round(Number(opt("buyby")) * 3600)) : 0n;
    const fn = cmd === "put" ? "writePut" : "writeCall";
    const { request } = await c.simulateContract({ ...v, functionName: fn, args: [size, strike, premium, expiry, buyBy], account });
    send = () => w.writeContract(request);
    const notional = (size * strike) / 10n ** BigInt(st.decimals);
    what = `Offer a ${cmd}: ${fmt(size, st.decimals)} ${st.symbol} @ ${fmt(strike)} HYPE (pool ${fmt(spot)}), premium ${fmt(premium)} HYPE (${((Number(premium) / Number(notional)) * 100).toFixed(2)}% of ${fmt(notional)} HYPE), expires ${new Date(Number(expiry) * 1000).toISOString()}`;
  } else if (cmd === "cancel") {
    const id = BigInt(need("id"));
    const { request } = await c.simulateContract({ ...v, functionName: "cancelOption", args: [id], account });
    send = () => w.writeContract(request);
    what = `Cancel offer #${id}`;
  } else if (cmd === "end") {
    const { request } = await c.simulateContract({ ...v, functionName: "endRound", account });
    send = () => w.writeContract(request);
    what = `Close round ${round}`;
  } else {
    return fail(`Unknown command "${cmd}". Use status, start, put, call, cancel or end.`);
  }

  line();
  line(what);
  if (!args.includes("--yes") && (await ask("Type YES to send: ")) !== "YES") fail("Cancelled. Nothing was sent.");
  const hash = await send();
  const r = await c.waitForTransactionReceipt({ hash });
  if (r.status !== "success") fail(`Failed on-chain: ${explorerTx(hash)}`);
  line(`✓ Done  ${explorerTx(hash)}`);
}

main().catch((e) => (process.env.DEBUG && console.error(e), fail(e instanceof Error ? (e as { shortMessage?: string }).shortMessage || e.message : String(e))));
