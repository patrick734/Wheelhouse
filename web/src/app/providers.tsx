"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WagmiProvider, createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";
import { ELYSIUM } from "@/config/site";
import { elysium } from "@/lib/chain";

/** Browser wallets (MetaMask, Rabby, OKX, Coinbase extension…) on Elysium only. */
export const wagmiConfig = createConfig({
  chains: [elysium],
  connectors: [injected({ shimDisconnect: true })],
  transports: { [elysium.id]: http(ELYSIUM.rpc) },
  ssr: true,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 10_000 } } }));
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
