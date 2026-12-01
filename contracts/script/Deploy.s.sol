// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {WheelhouseVault} from "../src/WheelhouseVault.sol";
import {IElystrikeOptions} from "../src/interfaces/IElystrikeOptions.sol";

/**
 * Deploys a WheelhouseVault on Elysium mainnet. Defaults: the wNVDAx wheel on Elystrike, swaps through the native
 * HYPE / wNVDAx 0.3% pool, weekly rounds. Every setting can be overridden from the environment (see deploy.env.example).
 *
 *   forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account deployer
 */
contract Deploy is Script {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    function run() external returns (WheelhouseVault v) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) revert("Not Elysium mainnet (chain 99901)");
        IPoolManager pm = IPoolManager(vm.envOr("POOL_MANAGER", address(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1)));
        IElystrikeOptions desk = IElystrikeOptions(vm.envOr("DESK", address(0x1a30EBf9CFe225c2E5Bf32daE7039623Ee0593E0)));
        address stock = vm.envOr("STOCK", address(0x11265018bF2d5a99fb71EFaE73aD670203C1dF44));
        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(stock),
            fee: uint24(vm.envOr("POOL_FEE", uint256(3000))),
            tickSpacing: int24(int256(vm.envOr("POOL_SPACING", uint256(60)))),
            hooks: IHooks(vm.envOr("POOL_HOOKS", address(0)))
        });
        (uint160 sqrtPrice,,,) = pm.getSlot0(key.toId());
        if (sqrtPrice == 0) revert("The HYPE / stock pool does not exist: check STOCK and POOL_*");
        (bool listed,,) = desk.markets(stock);
        if (!listed) revert("The stock is not listed on Elystrike");

        address owner = vm.envAddress("OWNER");
        WheelhouseVault.Settings memory s = WheelhouseVault.Settings({
            roundLength: uint32(vm.envOr("ROUND_LENGTH", uint256(7 days))),
            minWindow: uint32(vm.envOr("MIN_WINDOW", uint256(1 days))),
            putBandBps: uint16(vm.envOr("PUT_BAND_BPS", uint256(0))),
            callBandBps: uint16(vm.envOr("CALL_BAND_BPS", uint256(0))),
            minPremiumBps: uint16(vm.envOr("MIN_PREMIUM_BPS", uint256(20))),
            perfFeeBps: uint16(vm.envOr("PERF_FEE_BPS", uint256(1000))),
            maxOptions: uint8(vm.envOr("MAX_OPTIONS", uint256(10))),
            maxSupply: vm.envOr("MAX_SUPPLY", uint256(0))
        });

        vm.startBroadcast();
        v = new WheelhouseVault(
            vm.envOr("NAME", string("Wheelhouse wNVDAx")),
            vm.envOr("SYMBOL", string("whNVDAx")),
            desk,
            pm,
            key,
            owner,
            vm.envOr("MANAGER", owner),
            vm.envOr("FEE_RECIPIENT", owner),
            s
        );
        vm.stopBroadcast();
        console2.log("WheelhouseVault:", address(v));
        console2.log("Deployed at block (approx):", block.number);
        console2.log("Paste into web/src/config/site.ts: vault and vaultDeployBlock");
    }
}
