/**
 * Every setting for the Wheelhouse site lives here. Until the vault address is set, the site shows its pre-launch
 * state (no figures, deposits open at launch). Fill it in after deploying and the site reads the vault live from
 * Elysium mainnet. Nothing else in the code needs to change.
 */

export const SITE = {
  brand: {
    name: "Wheelhouse",
    ticker: "WHEEL",
    tagline: "A HYPE vault that sells options on tokenized stocks every week, and keeps the premiums.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    /** The WheelhouseVault (contracts/script/Deploy.s.sol prints it). */
    vault: "0x69420673012276c96EdcF34BFdC46A67a40E365F" as `0x${string}` | "",
    /** Block the vault was deployed at, so round history doesn't scan the whole chain. */
    vaultDeployBlock: 14646328,
    /** Elystrike's options desk, where the vault writes its options. */
    desk: "0x1a30EBf9CFe225c2E5Bf32daE7039623Ee0593E0" as `0x${string}`,
    /** Uniswap v4 PoolManager on Elysium. */
    poolManager: "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1" as `0x${string}`,
    /** The $WHEEL token, once launched on Montra. */
    token: "" as `0x${string}` | "",
    /** Where the performance fee goes (the $WHEEL buyback vault once it exists). Shown on the site. */
    feeVault: "" as `0x${string}` | "",
  },

  /** The stock this vault wheels. */
  stock: {
    symbol: "wNVDAx",
    name: "Wrapped NVIDIA xStock",
    address: "0x11265018bF2d5a99fb71EFaE73aD670203C1dF44" as `0x${string}`,
    decimals: 18,
  },

  /** Slippage the site allows on swaps inside deposits and withdrawals (basis points). */
  slippageBps: 100,

  links: {
    /** The site's own address: share cards and links on X point here. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://wheelhouse.example",
    elystrike: "https://elystrike.fun",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the vault is set. */
export const IS_LIVE = Boolean(SITE.addresses.vault);
