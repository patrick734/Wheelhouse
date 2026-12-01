// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @notice The parts of Elystrike's options desk the vault uses (physically settled covered calls and
///         cash-secured puts on tokenized stocks, paid in HYPE).
interface IElystrikeOptions {
    /// @dev Same layout as ElystrikeOptions.Option; `state` is its State enum
    ///      (0 None, 1 Offered, 2 Active, 3 Exercised, 4 Expired, 5 Cancelled).
    struct Option {
        address writer;
        uint40 expiry;
        uint40 buyBy;
        uint8 kind;
        uint8 state;
        address holder;
        uint16 feeBps;
        address token;
        uint128 size;
        uint128 strike;
        uint128 premium;
        uint128 collateral;
    }

    function write(uint8 kind, address token, uint256 size, uint256 strike, uint256 premium, uint256 expiry, uint256 buyBy)
        external
        payable
        returns (uint256 id);

    function cancel(uint256 id) external;

    function expire(uint256 id) external;

    function claim(IERC20 token) external;

    function get(uint256 id) external view returns (Option memory);

    function owed(address token, address account) external view returns (uint256);

    function whype() external view returns (address);

    function markets(address token) external view returns (bool listed, bool known, uint8 decimals);
}
