// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {IElystrikeOptions} from "./interfaces/IElystrikeOptions.sol";

/**
 * @title WheelhouseVault
 * @notice A HYPE "wheel" on one tokenized stock, run on Elystrike's options desk.
 *
 *         Depositors pool HYPE. In weekly rounds the manager sells cash-secured puts on the stock with the vault's
 *         HYPE; if a put is exercised the vault buys the stock at the strike and then sells covered calls on it.
 *         Every premium a buyer pays goes to the vault. Settlement is physical on Elystrike: no price feed is used.
 *
 *         Deposits and withdrawals open between rounds, when no option is open. Shares are priced in kind
 *         (your share of the HYPE and of the stock the vault holds), so nothing has to be valued with a price.
 *         Withdrawals pay HYPE and stock pro rata, or all HYPE by selling the stock part through the HYPE / stock
 *         Uniswap v4 pool.
 *
 *         The manager chooses strikes and premiums and can do nothing else with the funds. The contract keeps put
 *         strikes at or near the pool price and call strikes no lower than a little under it, requires a minimum
 *         premium, caps the round length and guarantees an exit window after each round. Rounds end
 *         permissionlessly once their options expire.
 *
 *         A performance fee, taken only from premiums at the end of each round, goes to `feeRecipient`.
 */
contract WheelhouseVault is ERC20, Ownable2Step, ReentrancyGuard, IUnlockCallback {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    uint8 private constant CALL = 0;
    uint8 private constant PUT = 1;
    uint8 private constant OFFERED = 1;
    uint8 private constant ACTIVE = 2;

    uint32 public constant MAX_ROUND = 30 days;
    uint32 public constant MIN_WINDOW_FLOOR = 12 hours;
    uint16 public constant MAX_BAND_BPS = 1_000;
    uint16 public constant MAX_PERF_FEE_BPS = 2_000;
    uint8 public constant MAX_OPTIONS = 30;
    /// @notice Shares locked forever at the first deposit, so the share price can't be inflated from zero.
    uint256 public constant LOCKED_SHARES = 1_000;
    address private constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 private constant Q96 = 2 ** 96;

    struct Settings {
        /// @notice Longest a round may run; every option written expires by then.
        uint32 roundLength;
        /// @notice Shortest gap between rounds, when deposits and withdrawals are open.
        uint32 minWindow;
        /// @notice A put's strike may be at most this far above the pool price (0 = at or below it).
        uint16 putBandBps;
        /// @notice A call's strike may be at most this far below the pool price (0 = at or above it).
        uint16 callBandBps;
        /// @notice Premium must be at least this share of the strike value.
        uint16 minPremiumBps;
        /// @notice Share of each round's premiums paid to `feeRecipient`.
        uint16 perfFeeBps;
        /// @notice Most options per round.
        uint8 maxOptions;
        /// @notice Most shares that may exist (a deposit cap); zero = no cap.
        uint256 maxSupply;
    }

    IElystrikeOptions public immutable desk;
    IPoolManager public immutable poolManager;
    IERC20 public immutable stock;
    uint8 public immutable stockDecimals;
    uint24 public immutable poolFee;
    int24 public immutable tickSpacing;
    address public immutable hooks;
    address private immutable _whype;

    address public manager;
    address public feeRecipient;
    Settings public settings;

    uint64 public roundId;
    bool public active;
    uint40 public roundStart;
    uint40 public roundEnd;
    /// @notice When the next round may start (the exit window lasts at least until then).
    uint40 public nextStart;
    uint256[] private _open;

    event Deposited(address indexed account, uint256 hypeIn, uint256 stockIn, uint256 shares);
    event Withdrawn(address indexed account, uint256 shares, uint256 hypeOut, uint256 stockOut);
    event RoundStarted(uint64 indexed round, uint256 end);
    event OptionWritten(uint64 indexed round, uint256 indexed optionId, uint8 kind, uint256 size, uint256 strike, uint256 premium, uint256 expiry);
    event OptionCancelled(uint64 indexed round, uint256 indexed optionId);
    event RoundEnded(uint64 indexed round, uint256 premiums, uint256 fee, uint256 hype, uint256 stock, uint256 supply);
    event FeeNotDelivered(address indexed recipient, uint256 amount);
    event ManagerSet(address manager);
    event FeeRecipientSet(address recipient);
    event SettingsSet(Settings settings);

    error InvalidConfig();
    error NotManager();
    error NotAllowed();
    error RoundActive();
    error NoRound();
    error TooSoon();
    error BadAmounts();
    error Slippage();
    error CapReached();
    error BadTerms();
    error TooManyOptions();
    error UnknownOption();
    error NotSettled();
    error NoPoolPrice();
    error TransferFailed();
    error ShortTransfer();

    modifier onlyManager() {
        if (msg.sender != manager) revert NotManager();
        _;
    }

    modifier whenIdle() {
        if (active) revert RoundActive();
        _;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        IElystrikeOptions desk_,
        IPoolManager poolManager_,
        PoolKey memory key,
        address owner_,
        address manager_,
        address feeRecipient_,
        Settings memory s
    ) ERC20(name_, symbol_) Ownable(owner_) {
        if (address(desk_) == address(0) || address(poolManager_) == address(0) || manager_ == address(0) || feeRecipient_ == address(0)) {
            revert InvalidConfig();
        }
        if (!key.currency0.isAddressZero() || Currency.unwrap(key.currency1) == address(0)) revert InvalidConfig();
        desk = desk_;
        poolManager = poolManager_;
        stock = IERC20(Currency.unwrap(key.currency1));
        stockDecimals = IERC20Metadata(address(stock)).decimals();
        poolFee = key.fee;
        tickSpacing = key.tickSpacing;
        hooks = address(key.hooks);
        _whype = desk_.whype();
        manager = manager_;
        feeRecipient = feeRecipient_;
        _setSettings(s);
        emit ManagerSet(manager_);
        emit FeeRecipientSet(feeRecipient_);
    }

    /// @dev HYPE arrives from the desk (premiums, returned collateral, call strikes), from the PoolManager (swaps)
    ///      and from wrapped HYPE (unwrapping a claimed payment). Deposits go through `deposit`.
    receive() external payable {
        if (msg.sender != address(desk) && msg.sender != address(poolManager) && msg.sender != _whype) revert NotAllowed();
    }

    /*//////////////////////////////////////////////////////////////
                         DEPOSITS AND WITHDRAWALS
    //////////////////////////////////////////////////////////////*/

    /// @notice Deposits HYPE (send it) and, when the vault holds stock, stock in the same proportion. Only the
    ///         amounts that match the vault's mix are taken; the rest of the HYPE comes back. Between rounds only.
    function deposit(uint256 stockIn, uint256 minShares) external payable nonReentrant whenIdle returns (uint256 shares) {
        uint256 H = address(this).balance - msg.value;
        uint256 S = stock.balanceOf(address(this));
        uint256 hUsed;
        uint256 sUsed;
        (shares, hUsed, sUsed) = _quote(H, S, msg.value, stockIn);
        if (shares < minShares || shares == 0) revert Slippage();
        if (sUsed != 0) _pullExact(msg.sender, sUsed);
        _mintShares(msg.sender, shares);
        _sendHype(msg.sender, msg.value - hUsed);
        emit Deposited(msg.sender, hUsed, sUsed, shares);
    }

    /// @notice Deposits HYPE only: `swapHype` of it buys the stock part through the pool first (at least
    ///         `minStockOut`). Leftover HYPE and stock come back. Between rounds only.
    function depositHype(uint256 swapHype, uint256 minStockOut, uint256 minShares) external payable nonReentrant whenIdle returns (uint256 shares) {
        if (swapHype > msg.value) revert BadAmounts();
        uint256 H = address(this).balance - msg.value;
        uint256 S = stock.balanceOf(address(this));
        uint256 paid;
        uint256 got;
        if (swapHype != 0) {
            (paid, got) = _swap(true, swapHype);
            if (got < minStockOut) revert Slippage();
        }
        uint256 hUsed;
        uint256 sUsed;
        (shares, hUsed, sUsed) = _quote(H, S, msg.value - paid, got);
        if (shares < minShares || shares == 0) revert Slippage();
        _mintShares(msg.sender, shares);
        if (got > sUsed) stock.safeTransfer(msg.sender, got - sUsed);
        _sendHype(msg.sender, msg.value - paid - hUsed);
        emit Deposited(msg.sender, hUsed + paid, sUsed, shares);
    }

    /// @notice Burns shares for their part of the vault's HYPE and stock. Between rounds only.
    function withdraw(uint256 shares, uint256 minHype, uint256 minStock) external nonReentrant whenIdle returns (uint256 hypeOut, uint256 stockOut) {
        (hypeOut, stockOut) = _redeem(shares);
        if (hypeOut < minHype || stockOut < minStock) revert Slippage();
        if (stockOut != 0) stock.safeTransfer(msg.sender, stockOut);
        _sendHype(msg.sender, hypeOut);
        emit Withdrawn(msg.sender, shares, hypeOut, stockOut);
    }

    /// @notice Burns shares and takes everything in HYPE: the stock part is sold through the pool. Stock the pool
    ///         couldn't take comes back as stock. Between rounds only.
    function withdrawToHype(uint256 shares, uint256 minHypeOut) external nonReentrant whenIdle returns (uint256 hypeOut, uint256 stockLeft) {
        uint256 stockOut;
        (hypeOut, stockOut) = _redeem(shares);
        if (stockOut != 0) {
            (uint256 paid, uint256 got) = _swap(false, stockOut);
            hypeOut += got;
            stockLeft = stockOut - paid;
        }
        if (hypeOut < minHypeOut) revert Slippage();
        if (stockLeft != 0) stock.safeTransfer(msg.sender, stockLeft);
        _sendHype(msg.sender, hypeOut);
        emit Withdrawn(msg.sender, shares, hypeOut, stockLeft);
    }

    /*//////////////////////////////////////////////////////////////
                                 ROUNDS
    //////////////////////////////////////////////////////////////*/

    function startRound() external onlyManager whenIdle {
        if (block.timestamp < nextStart) revert TooSoon();
        if (totalSupply() == 0) revert BadAmounts();
        active = true;
        roundId += 1;
        roundStart = uint40(block.timestamp);
        roundEnd = uint40(block.timestamp + settings.roundLength);
        delete _open;
        emit RoundStarted(roundId, roundEnd);
    }

    /// @notice Offers a cash-secured put on Elystrike with the vault's HYPE. `strike` is HYPE wei per whole token.
    function writePut(uint256 size, uint256 strike, uint256 premium, uint256 expiry, uint256 buyBy) external onlyManager nonReentrant returns (uint256 id) {
        _checkWrite(expiry);
        if (strike > Math.mulDiv(spotStrike(), 10_000 + settings.putBandBps, 10_000)) revert BadTerms();
        uint256 notional = Math.mulDiv(size, strike, 10 ** stockDecimals, Math.Rounding.Ceil);
        _checkPremium(premium, notional);
        id = desk.write{value: notional}(PUT, address(stock), size, strike, premium, expiry, buyBy);
        _open.push(id);
        emit OptionWritten(roundId, id, PUT, size, strike, premium, expiry);
    }

    /// @notice Offers a covered call on Elystrike with the stock the vault holds.
    function writeCall(uint256 size, uint256 strike, uint256 premium, uint256 expiry, uint256 buyBy) external onlyManager nonReentrant returns (uint256 id) {
        _checkWrite(expiry);
        if (strike < Math.mulDiv(spotStrike(), 10_000 - settings.callBandBps, 10_000)) revert BadTerms();
        _checkPremium(premium, Math.mulDiv(size, strike, 10 ** stockDecimals, Math.Rounding.Ceil));
        stock.forceApprove(address(desk), size);
        id = desk.write(CALL, address(stock), size, strike, premium, expiry, buyBy);
        _open.push(id);
        emit OptionWritten(roundId, id, CALL, size, strike, premium, expiry);
    }

    /// @notice Takes an unsold offer off the desk; its collateral comes back to the vault.
    function cancelOption(uint256 id) external onlyManager nonReentrant {
        if (!_isOpen(id)) revert UnknownOption();
        desk.cancel(id);
        emit OptionCancelled(roundId, id);
    }

    /**
     * @notice Ends the round: expires every option that ran to expiry, collects any payment the desk is holding,
     *         pays the performance fee from the round's premiums and opens the exit window. Anyone can call it once
     *         every option is settled or past expiry (the manager can cancel unsold offers sooner).
     */
    function endRound() external nonReentrant {
        if (!active) revert NoRound();
        uint256[] memory ids = _open;
        // An empty round can't be ended at once, so a round can't be closed under the manager before it writes.
        if (ids.length == 0 && block.timestamp < roundStart + 1 days && block.timestamp < roundEnd) revert NotSettled();
        uint256 premiums;
        for (uint256 i; i < ids.length; ++i) {
            IElystrikeOptions.Option memory o = desk.get(ids[i]);
            if (o.state == OFFERED || o.state == ACTIVE) {
                if (block.timestamp < o.expiry) revert NotSettled();
                desk.expire(ids[i]);
            }
            if (o.holder != address(0)) premiums += o.premium - Math.mulDiv(o.premium, o.feeBps, 10_000);
        }
        _collectOwed();

        uint256 fee = Math.min(Math.mulDiv(premiums, settings.perfFeeBps, 10_000), address(this).balance);
        if (fee != 0) {
            (bool ok,) = feeRecipient.call{value: fee}("");
            if (!ok) {
                emit FeeNotDelivered(feeRecipient, fee);
                fee = 0;
            }
        }
        active = false;
        nextStart = uint40(block.timestamp + settings.minWindow);
        emit RoundEnded(roundId, premiums, fee, address(this).balance, stock.balanceOf(address(this)), totalSupply());
    }

    /*//////////////////////////////////////////////////////////////
                                 VIEWS
    //////////////////////////////////////////////////////////////*/

    function poolKey() public view returns (PoolKey memory) {
        return PoolKey({
            currency0: Currency.wrap(address(0)),
            currency1: Currency.wrap(address(stock)),
            fee: poolFee,
            tickSpacing: tickSpacing,
            hooks: IHooks(hooks)
        });
    }

    /// @notice The pool's current price of one whole stock token, in HYPE wei (the unit of Elystrike strikes).
    function spotStrike() public view returns (uint256) {
        (uint160 sqrtP,,,) = poolManager.getSlot0(poolKey().toId());
        if (sqrtP == 0) revert NoPoolPrice();
        return Math.mulDiv(Math.mulDiv(10 ** stockDecimals, Q96, sqrtP), Q96, sqrtP);
    }

    /// @notice This round's options on the desk.
    function openOptions() external view returns (uint256[] memory) {
        return _open;
    }

    /// @notice HYPE and stock held by the vault (between rounds, that's everything; during one, collateral sits on
    ///         the desk).
    function holdings() external view returns (uint256 hype, uint256 stockBalance) {
        return (address(this).balance, stock.balanceOf(address(this)));
    }

    /// @notice What a deposit of `hypeIn` and `stockIn` would mint now, and how much of each it would take.
    function previewDeposit(uint256 hypeIn, uint256 stockIn) external view returns (uint256 shares, uint256 hypeUsed, uint256 stockUsed) {
        return _quote(address(this).balance, stock.balanceOf(address(this)), hypeIn, stockIn);
    }

    function previewWithdraw(uint256 shares) public view returns (uint256 hypeOut, uint256 stockOut) {
        uint256 supply = totalSupply();
        if (supply == 0 || shares > supply) return (0, 0);
        hypeOut = Math.mulDiv(address(this).balance, shares, supply);
        stockOut = Math.mulDiv(stock.balanceOf(address(this)), shares, supply);
    }

    /*//////////////////////////////////////////////////////////////
                                 OWNER
    //////////////////////////////////////////////////////////////*/

    function setManager(address m) external onlyOwner {
        if (m == address(0)) revert InvalidConfig();
        manager = m;
        emit ManagerSet(m);
    }

    function setFeeRecipient(address r) external onlyOwner {
        if (r == address(0)) revert InvalidConfig();
        feeRecipient = r;
        emit FeeRecipientSet(r);
    }

    function setSettings(Settings calldata s) external onlyOwner {
        _setSettings(s);
    }

    /*//////////////////////////////////////////////////////////////
                               UNISWAP V4
    //////////////////////////////////////////////////////////////*/

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotAllowed();
        (bool hypeIn, uint256 amountIn) = abi.decode(data, (bool, uint256));
        BalanceDelta delta = poolManager.swap(
            poolKey(),
            SwapParams({
                zeroForOne: hypeIn,
                amountSpecified: -amountIn.toInt256(),
                sqrtPriceLimitX96: hypeIn ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
            }),
            ""
        );
        (int128 inDelta, int128 outDelta) = hypeIn ? (delta.amount0(), delta.amount1()) : (delta.amount1(), delta.amount0());
        // Signs checked before each cast: the input is owed by the vault (negative), the output owed to it.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 paid = inDelta < 0 ? uint256(uint128(-inDelta)) : 0;
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 got = outDelta > 0 ? uint256(uint128(outDelta)) : 0;
        if (hypeIn) {
            if (paid != 0) poolManager.settle{value: paid}();
            if (got != 0) poolManager.take(Currency.wrap(address(stock)), address(this), got);
        } else {
            if (paid != 0) {
                poolManager.sync(Currency.wrap(address(stock)));
                stock.safeTransfer(address(poolManager), paid);
                poolManager.settle();
            }
            if (got != 0) poolManager.take(Currency.wrap(address(0)), address(this), got);
        }
        return abi.encode(paid, got);
    }

    /*//////////////////////////////////////////////////////////////
                                INTERNAL
    //////////////////////////////////////////////////////////////*/

    /// @dev Shares for an in-kind deposit against holdings H (HYPE) and S (stock), and the amounts that match.
    function _quote(uint256 H, uint256 S, uint256 h, uint256 s) private view returns (uint256 shares, uint256 hUsed, uint256 sUsed) {
        uint256 supply = totalSupply();
        if (supply == 0) {
            // First deposit: HYPE only, a little of it locked for good.
            if (s != 0 || h <= LOCKED_SHARES) return (0, 0, 0);
            return (h - LOCKED_SHARES, h, 0);
        }
        if (H == 0 && S == 0) {
            // Emptied out (only the locked shares are left): start again from HYPE.
            if (s != 0 || h == 0) return (0, 0, 0);
            return (h, h, 0);
        }
        if (S == 0) {
            if (s != 0) return (0, 0, 0);
            shares = Math.mulDiv(supply, h, H);
        } else if (H == 0) {
            if (h != 0) return (0, 0, 0);
            shares = Math.mulDiv(supply, s, S);
        } else {
            shares = Math.min(Math.mulDiv(supply, h, H), Math.mulDiv(supply, s, S));
        }
        hUsed = Math.mulDiv(shares, H, supply, Math.Rounding.Ceil);
        sUsed = Math.mulDiv(shares, S, supply, Math.Rounding.Ceil);
        if (hUsed > h || sUsed > s) return (0, 0, 0);
    }

    function _mintShares(address to, uint256 shares) private {
        if (totalSupply() == 0) _mint(DEAD, LOCKED_SHARES);
        _mint(to, shares);
        uint256 cap = settings.maxSupply;
        if (cap != 0 && totalSupply() > cap) revert CapReached();
    }

    function _redeem(uint256 shares) private returns (uint256 hypeOut, uint256 stockOut) {
        if (shares == 0) revert BadAmounts();
        (hypeOut, stockOut) = previewWithdraw(shares);
        _burn(msg.sender, shares);
    }

    function _swap(bool hypeIn, uint256 amountIn) private returns (uint256 paid, uint256 got) {
        (paid, got) = abi.decode(poolManager.unlock(abi.encode(hypeIn, amountIn)), (uint256, uint256));
    }

    function _checkWrite(uint256 expiry) private view {
        if (!active) revert NoRound();
        if (expiry > roundEnd) revert BadTerms();
        if (_open.length >= settings.maxOptions) revert TooManyOptions();
    }

    function _checkPremium(uint256 premium, uint256 notional) private view {
        if (premium * 10_000 < notional * settings.minPremiumBps) revert BadTerms();
    }

    function _isOpen(uint256 id) private view returns (bool) {
        for (uint256 i; i < _open.length; ++i) {
            if (_open[i] == id) return true;
        }
        return false;
    }

    /// @dev Payments the desk couldn't deliver at the time (kept for us to claim).
    function _collectOwed() private {
        uint256 w = desk.owed(_whype, address(this));
        if (w != 0) {
            desk.claim(IERC20(_whype));
            (bool ok,) = _whype.call(abi.encodeWithSignature("withdraw(uint256)", w));
            if (!ok) revert TransferFailed();
        }
        if (desk.owed(address(stock), address(this)) != 0) desk.claim(stock);
    }

    function _pullExact(address from, uint256 amount) private {
        uint256 before = stock.balanceOf(address(this));
        stock.safeTransferFrom(from, address(this), amount);
        if (stock.balanceOf(address(this)) - before != amount) revert ShortTransfer();
    }

    function _sendHype(address to, uint256 amount) private {
        if (amount == 0) return;
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function _setSettings(Settings memory s) private {
        if (
            s.roundLength == 0 || s.roundLength > MAX_ROUND || s.minWindow < MIN_WINDOW_FLOOR || s.putBandBps > MAX_BAND_BPS
                || s.callBandBps > MAX_BAND_BPS || s.perfFeeBps > MAX_PERF_FEE_BPS || s.maxOptions == 0 || s.maxOptions > MAX_OPTIONS
                || s.minPremiumBps > 10_000
        ) revert InvalidConfig();
        settings = s;
        emit SettingsSet(s);
    }
}
