// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

interface IAmanahTrackFull {
    function createCampaign(
        string calldata title,
        uint8 category,
        uint96 targetAmount,
        uint48 durationSeconds,
        string[] calldata milestoneTitles,
        uint96[] calldata milestoneAmounts
    ) external returns (uint256);

    function donate(uint256 campaignId) external payable;
    function proposeMilestone(uint256 campaignId, uint256 milestoneId, bytes32 proofHash) external;
    function claimRefund(uint256 campaignId) external;
}

/**
 * @title RejectEtherReceiver
 * @notice Security test mock simulating SWC-113 (DoS with Failed Call) by rejecting all ETH transfers.
 */
contract RejectEtherReceiver {
    IAmanahTrackFull public immutable amanahTrack;

    error RejectAllEther();

    constructor(address targetAddress) {
        amanahTrack = IAmanahTrackFull(targetAddress);
    }

    function createCampaignAsContract(
        string calldata title,
        uint8 category,
        uint96 targetAmount,
        uint48 durationSeconds,
        string[] calldata milestoneTitles,
        uint96[] calldata milestoneAmounts
    ) external returns (uint256) {
        return
            amanahTrack.createCampaign(
                title,
                category,
                targetAmount,
                durationSeconds,
                milestoneTitles,
                milestoneAmounts
            );
    }

    function donateAsContract(uint256 campaignId) external payable {
        amanahTrack.donate{value: msg.value}(campaignId);
    }

    function proposeMilestoneAsContract(
        uint256 campaignId,
        uint256 milestoneId,
        bytes32 proofHash
    ) external {
        amanahTrack.proposeMilestone(campaignId, milestoneId, proofHash);
    }

    function claimRefundAsContract(uint256 campaignId) external {
        amanahTrack.claimRefund(campaignId);
    }

    receive() external payable {
        revert RejectAllEther();
    }

    fallback() external payable {
        revert RejectAllEther();
    }
}
