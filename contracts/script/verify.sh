#!/usr/bin/env bash
# Verifies a WheelhouseVault on the Elysium explorer (Blockscout), with the same settings as the deploy script
# (override with the same env names if you changed any: NAME, SYMBOL, DESK, STOCK, POOL_*, MANAGER, FEE_RECIPIENT, ...).
#
#   OWNER=0x… ./script/verify.sh <vault address>
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault address>}
OWNER=${OWNER:?Set OWNER to the vault owner (the deployer by default)}
KEY="(0x0000000000000000000000000000000000000000,${STOCK:-0x11265018bF2d5a99fb71EFaE73aD670203C1dF44},${POOL_FEE:-3000},${POOL_SPACING:-60},${POOL_HOOKS:-0x0000000000000000000000000000000000000000})"
SETTINGS="(${ROUND_LENGTH:-604800},${MIN_WINDOW:-86400},${PUT_BAND_BPS:-0},${CALL_BAND_BPS:-0},${MIN_PREMIUM_BPS:-20},${PERF_FEE_BPS:-1000},${MAX_OPTIONS:-10},${MAX_SUPPLY:-0})"
ARGS=$(cast abi-encode "constructor(string,string,address,address,(address,address,uint24,int24,address),address,address,address,(uint32,uint32,uint16,uint16,uint16,uint16,uint8,uint256))" \
  "${NAME:-Wheelhouse wNVDAx}" "${SYMBOL:-whNVDAx}" "${DESK:-0x1a30EBf9CFe225c2E5Bf32daE7039623Ee0593E0}" "${POOL_MANAGER:-0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1}" \
  "$KEY" "$OWNER" "${MANAGER:-$OWNER}" "${FEE_RECIPIENT:-$OWNER}" "$SETTINGS")
forge verify-contract "$VAULT" src/WheelhouseVault.sol:WheelhouseVault --chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --constructor-args "$ARGS" --watch
echo "Explorer: https://elysium.kinetiq.xyz/explorer/address/$VAULT"
