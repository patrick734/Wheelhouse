/** One option the vault wrote this round. Big numbers are decimal strings. */
export type VaultOption = {
  id: string;
  kind: "put" | "call";
  state: "offered" | "sold" | "exercised" | "expired" | "cancelled";
  size: string;
  strike: string;
  premium: string;
  expiry: number;
  holder: string | null;
};

export type RoundRecord = { round: number; premiums: string; fee: string; hype: string; stock: string; supply: string; txHash: string; timestamp: number };

/** Everything the dashboard shows that isn't specific to the connected wallet. */
export type VaultStats = {
  live: boolean;
  updatedAt: number;
  chain: { ok: boolean; block: number | null };
  vault: {
    address: string | null;
    hype: string;
    stock: string;
    supply: string;
    active: boolean;
    round: number;
    roundStart: number;
    roundEnd: number;
    nextStart: number;
    spotStrike: string | null;
    manager: string | null;
    feeRecipient: string | null;
    settings: {
      roundLength: number;
      minWindow: number;
      putBandBps: number;
      callBandBps: number;
      minPremiumBps: number;
      perfFeeBps: number;
      maxOptions: number;
      maxSupply: string;
    } | null;
  };
  options: VaultOption[];
  /** HYPE locked as put collateral on the desk, and stock locked in calls, while a round runs. */
  locked: { hype: string; stock: string };
  /** Net premiums collected across all finished rounds (after Elystrike's fee, before the vault's). */
  totals: { premiums: string; fees: string; rounds: number };
  history: RoundRecord[];
};
