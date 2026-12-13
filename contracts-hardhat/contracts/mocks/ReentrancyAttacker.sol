// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

interface IAmanahTrackTarget {
    function donate(uint256 campaignId) external payable;
    function claimRefund(uint256 campaignId) external;
    function withdrawFunds() external;
}

/**
 * @title ReentrancyAttacker
 * @notice Security test mock simulating SWC-107 reentrancy attack on withdrawFunds().
 */
contract ReentrancyAttacker {
    IAmanahTrackTarget public immutable amanahTrack;
    bool public attackAttempted;
    bool public reentrancySucceeded;
    bool public reentrancyBlocked;
    uint256 public reenterCount;

    constructor(address targetAddress) {
        amanahTrack = IAmanahTrackTarget(targetAddress);
    }

    function donateTo(uint256 campaignId) external payable {
        amanahTrack.donate{value: msg.value}(campaignId);
    }

    function claimRefundFrom(uint256 campaignId) external {
        amanahTrack.claimRefund(campaignId);
    }

    function attackWithdraw() external {
        attackAttempted = true;
        amanahTrack.withdrawFunds();
    }

    receive() external payable {
        if (reenterCount < 2) {
            reenterCount += 1;
            try amanahTrack.withdrawFunds() {
                reentrancySucceeded = true;
            } catch {
                reentrancyBlocked = true;
            }
        }
    }
}
