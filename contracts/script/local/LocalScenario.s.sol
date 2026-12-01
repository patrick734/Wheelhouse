// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {ElystrikeOptions} from "../../test/elystrike/ElystrikeOptions.sol";
import {IWETH} from "../../test/elystrike/IWETH.sol";
import {Stock, WHYPE} from "../../test/WheelhouseVault.t.sol";
import {WheelhouseVault} from "../../src/WheelhouseVault.sol";
import {IElystrikeOptions} from "../../src/interfaces/IElystrikeOptions.sol";

/**
 * A whole Wheelhouse setup on a local chain (anvil --chain-id 99901): PoolManager, a stock and its native HYPE pool,
 * an Elystrike desk listing the stock, and the vault. Prints the addresses as JSON.
 *
 *   MANAGER=0x… FEES=0x… forge script script/local/LocalScenario.s.sol --rpc-url http://127.0.0.1:8611 --broadcast --private-key <anvil key 0>
 */
contract LocalScenario is Script {
    uint160 constant SQRT_PRICE = 51650442762277840130286813184; // 1 HYPE = 0.425 stock

    PoolManager manager;
    Stock stock;
    ElystrikeOptions desk;
    WheelhouseVault vault;

    function run() external {
        address mgr = vm.envAddress("MANAGER");
        address fees = vm.envAddress("FEES");
        address[] memory people = vm.envAddress("PEOPLE", ",");
        vm.startBroadcast();
        address me = msg.sender;
        manager = new PoolManager(me);
        PoolModifyLiquidityTest lp = new PoolModifyLiquidityTest(manager);
        stock = new Stock();
        WHYPE whype = new WHYPE();
        desk = new ElystrikeOptions(IWETH(address(whype)), fees, me, me, 0);
        desk.setMarket(address(stock), true);

        PoolKey memory key = PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(address(stock)), fee: 3000, tickSpacing: 60, hooks: IHooks(address(0))});
        manager.initialize(key, SQRT_PRICE);
        stock.mint(me, 1e24);
        stock.approve(address(lp), type(uint256).max);
        lp.modifyLiquidity{value: 500 ether}(key, ModifyLiquidityParams({tickLower: -887_220, tickUpper: 887_220, liquidityDelta: 300 ether, salt: 0}), "");

        vault = new WheelhouseVault(
            "Wheelhouse wNVDAx",
            "whNVDAx",
            IElystrikeOptions(address(desk)),
            IPoolManager(address(manager)),
            key,
            me,
            mgr,
            fees,
            WheelhouseVault.Settings({roundLength: 7 days, minWindow: 1 days, putBandBps: 0, callBandBps: 0, minPremiumBps: 20, perfFeeBps: 1000, maxOptions: 10, maxSupply: 0})
        );
        for (uint256 i; i < people.length; ++i) stock.mint(people[i], 500 ether);
        vm.stopBroadcast();

        string memory j = string.concat('{"vault":"', vm.toString(address(vault)), '","desk":"', vm.toString(address(desk)));
        j = string.concat(j, '","poolManager":"', vm.toString(address(manager)), '","stock":"', vm.toString(address(stock)), '"}');
        console2.log(j);
    }
}
