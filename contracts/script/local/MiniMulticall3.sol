// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// The Multicall3 functions viem batches reads through (aggregate3, getEthBalance), for local chains without Multicall3.
contract MiniMulticall3 {
    struct Call3 {
        address target;
        bool allowFailure;
        bytes callData;
    }

    struct Result {
        bool success;
        bytes returnData;
    }

    function aggregate3(Call3[] calldata calls) external payable returns (Result[] memory out) {
        out = new Result[](calls.length);
        for (uint256 i; i < calls.length; ++i) {
            (bool ok, bytes memory data) = calls[i].target.call(calls[i].callData);
            require(ok || calls[i].allowFailure, "Multicall3: call failed");
            out[i] = Result({success: ok, returnData: data});
        }
    }

    function getEthBalance(address a) external view returns (uint256) {
        return a.balance;
    }

    function getBlockNumber() external view returns (uint256) {
        return block.number;
    }
}
