import { parseAbi } from "viem";

export { vaultAbi } from "./vault-abi";

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

/** Elystrike's options desk: reading the vault's options. `state`: 0 None, 1 Offered, 2 Active, 3 Exercised, 4 Expired, 5 Cancelled. */
export const deskAbi = parseAbi([
  "struct Option { address writer; uint40 expiry; uint40 buyBy; uint8 kind; uint8 state; address holder; uint16 feeBps; address token; uint128 size; uint128 strike; uint128 premium; uint128 collateral; }",
  "function get(uint256 id) view returns (Option)",
]);
