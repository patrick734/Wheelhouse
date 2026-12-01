// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {PoolManager} from "@uniswap/v4-core/src/PoolManager.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {ModifyLiquidityParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {PoolModifyLiquidityTest} from "@uniswap/v4-core/src/test/PoolModifyLiquidityTest.sol";
import {ElystrikeOptions} from "./elystrike/ElystrikeOptions.sol";
import {IWETH} from "./elystrike/IWETH.sol";
import {WheelhouseVault} from "../src/WheelhouseVault.sol";
import {IElystrikeOptions} from "../src/interfaces/IElystrikeOptions.sol";

contract Stock is ERC20 {
    constructor() ERC20("Wrapped NVIDIA xStock", "wNVDAx") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract WHYPE is ERC20 {
    constructor() ERC20("Wrapped HYPE", "WHYPE") {}

    function deposit() external payable {
        _mint(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external {
        _burn(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        require(ok, "withdraw");
    }
}

contract Refuser {
    receive() external payable {
        revert("no");
    }
}

contract WheelhouseVaultTest is Test {
    // 1 HYPE = 0.425 stock, so one stock ≈ 2.3529 HYPE.
    uint160 constant SQRT_PRICE = 51650442762277840130286813184;
    uint256 constant SPOT = 2.352941176470588235 ether;

    PoolManager manager;
    PoolModifyLiquidityTest lp;
    Stock stock;
    WHYPE whype;
    ElystrikeOptions desk;
    WheelhouseVault vault;
    PoolKey key;

    address owner = makeAddr("owner");
    address mgr = makeAddr("manager");
    address fees = makeAddr("fees");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address buyer = makeAddr("buyer");

    function setUp() public {
        vm.warp(1_800_000_000);
        manager = new PoolManager(address(this));
        lp = new PoolModifyLiquidityTest(manager);
        stock = new Stock();
        whype = new WHYPE();
        desk = new ElystrikeOptions(IWETH(address(whype)), makeAddr("feeRouter"), address(this), address(this), 0);
        desk.setMarket(address(stock), true);

        key = PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(address(stock)), fee: 3000, tickSpacing: 60, hooks: IHooks(address(0))});
        manager.initialize(key, SQRT_PRICE);
        stock.mint(address(this), 1e30);
        stock.approve(address(lp), type(uint256).max);
        vm.deal(address(this), 1e27);
        lp.modifyLiquidity{value: 1e26}(key, ModifyLiquidityParams({tickLower: -887_220, tickUpper: 887_220, liquidityDelta: 1e22, salt: 0}), "");

        vault = new WheelhouseVault("Wheelhouse wNVDAx", "whNVDAx", IElystrikeOptions(address(desk)), IPoolManager(address(manager)), key, owner, mgr, fees, _settings());

        for (uint256 i; i < 3; ++i) {
            address a = [alice, bob, buyer][i];
            vm.deal(a, 10_000 ether);
            stock.mint(a, 1_000 ether);
            vm.prank(a);
            stock.approve(address(vault), type(uint256).max);
            vm.prank(a);
            stock.approve(address(desk), type(uint256).max);
        }
    }

    receive() external payable {}

    function _settings() internal pure returns (WheelhouseVault.Settings memory) {
        return WheelhouseVault.Settings({
            roundLength: 7 days,
            minWindow: 1 days,
            putBandBps: 0,
            callBandBps: 0,
            minPremiumBps: 20,
            perfFeeBps: 1_000,
            maxOptions: 10,
            maxSupply: 0
        });
    }

    function _deposit(address a, uint256 hype) internal returns (uint256) {
        vm.prank(a);
        return vault.deposit{value: hype}(0, 1);
    }

    function _put(uint256 size, uint256 strike, uint256 premium) internal returns (uint256 id) {
        vm.prank(mgr);
        id = vault.writePut(size, strike, premium, block.timestamp + 6 days, 0);
    }

    // ---------------------------------------------------------------- deposits

    function test_firstDepositLocksShares_andLaterDepositsArePro_rata() public {
        uint256 a = _deposit(alice, 100 ether);
        assertEq(a, 100 ether - 1_000);
        assertEq(vault.balanceOf(address(0xdEaD)), 1_000);
        uint256 b = _deposit(bob, 50 ether);
        assertEq(b, 50 ether);
        (uint256 h,) = vault.holdings();
        assertEq(h, 150 ether);
    }

    function test_noDepositsOrWithdrawalsDuringARound() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        vm.prank(bob);
        vm.expectRevert(WheelhouseVault.RoundActive.selector);
        vault.deposit{value: 1 ether}(0, 1);
        vm.prank(alice);
        vm.expectRevert(WheelhouseVault.RoundActive.selector);
        vault.withdraw(1 ether, 0, 0);
    }

    // ---------------------------------------------------------------- the wheel

    function test_putExpiresWorthless_premiumGoesToDepositors_feeToRecipient() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        uint256 id = _put(20 ether, 2.2 ether, 1 ether); // 44 HYPE locked, OTM put
        vm.prank(buyer);
        desk.buy{value: 1 ether}(id);

        vm.warp(block.timestamp + 6 days);
        vault.endRound();

        // Premium 1 HYPE, less Elystrike's 1% fee = 0.99; 10% of that to the fee recipient.
        assertEq(fees.balance, 0.099 ether);
        (uint256 h, uint256 s) = vault.holdings();
        assertEq(h, 100 ether + 0.99 ether - 0.099 ether);
        assertEq(s, 0);
        assertFalse(vault.active());

        uint256 shares = vault.balanceOf(alice);
        vm.prank(alice);
        (uint256 out,) = vault.withdraw(shares, 0, 0);
        assertGt(out, 100 ether);
    }

    function test_putExercised_vaultHoldsStock_thenSellsACoveredCall() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        uint256 put = _put(20 ether, 2.3 ether, 1 ether);
        vm.startPrank(buyer);
        desk.buy{value: 1 ether}(put);
        desk.exercise(put); // hands over 20 stock for 46 HYPE
        vm.stopPrank();
        vm.warp(block.timestamp + 6 days);
        vault.endRound();
        (uint256 h, uint256 s) = vault.holdings();
        assertEq(s, 20 ether);
        assertEq(h, 100 ether - 46 ether + 0.99 ether - 0.099 ether);

        // Next round: the vault writes a covered call on the stock it now holds.
        vm.warp(block.timestamp + 1 days);
        vm.prank(mgr);
        vault.startRound();
        vm.prank(mgr);
        uint256 call = vault.writeCall(20 ether, 2.4 ether, 0.5 ether, block.timestamp + 6 days, 0);
        vm.startPrank(buyer);
        desk.buy{value: 0.5 ether}(call);
        desk.exercise{value: 48 ether}(call);
        vm.stopPrank();
        vault.endRound(); // everything settled: no need to wait for expiry
        (h, s) = vault.holdings();
        assertEq(s, 0);
        assertGt(h, 100 ether, "the wheel turned back into HYPE, with both premiums");
    }

    function test_depositsMatchTheMix_whenTheVaultHoldsStock() public {
        _holdStock();
        (uint256 H, uint256 S) = vault.holdings();
        // Bob brings both in the vault's proportion; extra HYPE comes back.
        uint256 before = bob.balance;
        vm.prank(bob);
        uint256 shares = vault.deposit{value: 30 ether}(10 ether, 1);
        uint256 hypeUsed = before - bob.balance;
        assertApproxEqRel(hypeUsed * 1e18 / 10 ether, H * 1e18 / S, 1e12);
        assertEq(shares, (vault.totalSupply() - shares) * 10 ether / S);
    }

    function test_depositHype_buysTheStockPartThroughThePool() public {
        _holdStock();
        (uint256 H, uint256 S) = vault.holdings();
        // Choose the swap so the remaining HYPE and the stock bought match the vault's mix.
        uint256 total = 30 ether;
        uint256 swapHype = total * (S * SPOT / 1e18) / (H + S * SPOT / 1e18);
        uint256 supplyBefore = vault.totalSupply();
        vm.prank(bob);
        uint256 shares = vault.depositHype{value: total}(swapHype, 1, 1);
        assertGt(shares, 0);
        // Worth roughly what Bob put in (pool fee and rounding aside).
        uint256 value = (H + S * SPOT / 1e18) * shares / supplyBefore;
        assertApproxEqRel(value, total, 0.01e18);
    }

    function test_withdrawInKind_andAllInHype() public {
        _holdStock();
        uint256 shares = vault.balanceOf(alice) / 2;
        vm.prank(alice);
        (uint256 h1, uint256 s1) = vault.withdraw(shares, 0, 0);
        assertGt(h1, 0);
        assertGt(s1, 0);
        uint256 before = alice.balance;
        vm.prank(alice);
        (uint256 h2, uint256 left) = vault.withdrawToHype(shares, 1);
        assertEq(left, 0);
        assertEq(alice.balance - before, h2);
        assertApproxEqRel(h2, h1 + s1 * SPOT / 1e18, 0.01e18);
    }

    // ---------------------------------------------------------------- guards

    function test_guards_onStrikesPremiumsAndExpiry() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        vm.startPrank(mgr);
        // A put struck above the pool price could hand the vault's HYPE to an exerciser.
        vm.expectRevert(WheelhouseVault.BadTerms.selector);
        vault.writePut(10 ether, 2.5 ether, 1 ether, block.timestamp + 6 days, 0);
        // Premium below 0.2% of the strike value.
        vm.expectRevert(WheelhouseVault.BadTerms.selector);
        vault.writePut(10 ether, 2 ether, 0.01 ether, block.timestamp + 6 days, 0);
        // Expiry after the round ends.
        vm.expectRevert(WheelhouseVault.BadTerms.selector);
        vault.writePut(10 ether, 2 ether, 1 ether, block.timestamp + 8 days, 0);
        vm.stopPrank();

        vm.expectRevert(WheelhouseVault.NotManager.selector);
        vault.writePut(10 ether, 2 ether, 1 ether, block.timestamp + 6 days, 0);
    }

    function test_guard_callStrikeBelowThePool() public {
        _holdStock();
        vm.warp(block.timestamp + 1 days);
        vm.startPrank(mgr);
        vault.startRound();
        vm.expectRevert(WheelhouseVault.BadTerms.selector);
        vault.writeCall(10 ether, 2 ether, 1 ether, block.timestamp + 6 days, 0);
        vm.stopPrank();
    }

    function test_roundCantEndBeforeExpiry_butCanAfter_byAnyone() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        uint256 id = _put(10 ether, 2 ether, 1 ether);
        vm.prank(buyer);
        desk.buy{value: 1 ether}(id);
        vm.expectRevert(WheelhouseVault.NotSettled.selector);
        vault.endRound();
        vm.warp(block.timestamp + 6 days);
        vm.prank(makeAddr("anyone"));
        vault.endRound();
        assertFalse(vault.active());
    }

    function test_exitWindow_isGuaranteed() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        vm.warp(block.timestamp + 7 days);
        vault.endRound();
        vm.prank(mgr);
        vm.expectRevert(WheelhouseVault.TooSoon.selector);
        vault.startRound();
        vm.warp(block.timestamp + 1 days);
        vm.prank(mgr);
        vault.startRound();
    }

    function test_emptyRound_cantBeClosedUnderTheManager() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        vm.expectRevert(WheelhouseVault.NotSettled.selector);
        vault.endRound();
        vm.warp(block.timestamp + 1 days);
        vault.endRound();
    }

    function test_cancelUnsoldOffer_returnsCollateral() public {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        uint256 id = _put(10 ether, 2 ether, 1 ether);
        (uint256 h,) = vault.holdings();
        assertEq(h, 80 ether);
        vm.prank(mgr);
        vault.cancelOption(id);
        (h,) = vault.holdings();
        assertEq(h, 100 ether);
        vault.endRound(); // all settled
    }

    function test_feeRecipientThatRefuses_doesNotBlockTheRound() public {
        Refuser r = new Refuser();
        vm.prank(owner);
        vault.setFeeRecipient(address(r));
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        uint256 id = _put(10 ether, 2 ether, 1 ether);
        vm.prank(buyer);
        desk.buy{value: 1 ether}(id);
        vm.warp(block.timestamp + 6 days);
        vault.endRound();
        (uint256 h,) = vault.holdings();
        assertEq(h, 100.99 ether, "the fee stayed with depositors");
    }

    function test_strayHypeIsRefused_andSettingsAreCapped() public {
        vm.prank(alice);
        (bool ok,) = address(vault).call{value: 1 ether}("");
        assertFalse(ok);
        WheelhouseVault.Settings memory s = _settings();
        s.perfFeeBps = 2_001;
        vm.prank(owner);
        vm.expectRevert(WheelhouseVault.InvalidConfig.selector);
        vault.setSettings(s);
        s = _settings();
        s.minWindow = 1 hours;
        vm.prank(owner);
        vm.expectRevert(WheelhouseVault.InvalidConfig.selector);
        vault.setSettings(s);
    }

    function test_depositCap() public {
        WheelhouseVault.Settings memory s = _settings();
        s.maxSupply = 150 ether;
        vm.prank(owner);
        vault.setSettings(s);
        _deposit(alice, 100 ether);
        vm.prank(bob);
        vm.expectRevert(WheelhouseVault.CapReached.selector);
        vault.deposit{value: 60 ether}(0, 1);
    }

    function test_spotStrike_matchesThePool() public view {
        assertApproxEqRel(vault.spotStrike(), SPOT, 1e12);
    }

    function testFuzz_withdrawNeverPaysMoreThanItsShare(uint96 a, uint96 b) public {
        uint256 x = bound(uint256(a), 0.01 ether, 1_000 ether);
        uint256 y = bound(uint256(b), 0.01 ether, 1_000 ether);
        _deposit(alice, x);
        _deposit(bob, y);
        uint256 sb = vault.balanceOf(bob);
        vm.prank(bob);
        (uint256 out,) = vault.withdraw(sb, 0, 0);
        assertLe(out, y);
        assertApproxEqAbs(out, y, 2);
    }

    // ---------------------------------------------------------------- helpers

    /// Alice deposits, a put is exercised: the vault ends the round holding HYPE and stock.
    function _holdStock() internal {
        _deposit(alice, 100 ether);
        vm.prank(mgr);
        vault.startRound();
        uint256 put = _put(20 ether, 2.3 ether, 1 ether);
        vm.startPrank(buyer);
        desk.buy{value: 1 ether}(put);
        desk.exercise(put);
        vm.stopPrank();
        vm.warp(block.timestamp + 6 days);
        vault.endRound();
    }
}
