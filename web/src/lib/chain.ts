import { createPublicClient, defineChain, http, type PublicClient } from "viem";
import { ELYSIUM } from "@/config/site";

export const elysium = defineChain({
  id: ELYSIUM.id,
  name: ELYSIUM.name,
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [ELYSIUM.rpc] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: ELYSIUM.explorer } },
  contracts: { multicall3: { address: ELYSIUM.multicall3 } },
});

let client: PublicClient | null = null;
/** One shared read client (server routes and scripts). */
export function publicClient(): PublicClient {
  client ??= createPublicClient({ chain: elysium, transport: http(process.env.ELYSIUM_RPC_URL || ELYSIUM.rpc, { timeout: 15_000, retryCount: 2 }), batch: { multicall: true } }) as PublicClient;
  return client;
}

export const explorerTx = (hash: string) => `${ELYSIUM.explorer}/tx/${hash}`;
export const explorerAddress = (address: string) => `${ELYSIUM.explorer}/address/${address}`;
