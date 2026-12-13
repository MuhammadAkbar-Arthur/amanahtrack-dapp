// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/**
 * @title AmanahTrackNaive
 * @notice Unoptimized baseline contract for J-COSINE gas efficiency comparison:
 *         no struct packing, string proofHash, storage ReentrancyGuard, and require strings.
 */
contract AmanahTrackNaive is ReentrancyGuard {
    uint256 public constant MIN_DURATION = 60;
    uint256 public constant MAX_DURATION = 365 days;
    uint256 public constant VOTING_DURATION = 3 days;
    uint256 public constant MAX_MILESTONES = 10;
    uint256 public constant MAX_CATEGORY = 3;

    enum CampaignStatus {
        Active,
        Completed,
        Failed
    }

    enum MilestoneStatus {
        Pending,
        Proposed,
        Released,
        Rejected
    }

    // Intentionally unpacked across separate 32-byte slots
    struct NaiveCampaign {
        address creator;
        string title;
        uint256 category;
        CampaignStatus status;
        uint256 deadline;
        uint256 milestoneCount;
        uint256 targetAmount;
        uint256 totalRaised;
        uint256 releasedMilestones;
        uint256 totalQuadraticWeight;
    }

    // Intentionally unpacked with string proofHash
    struct NaiveMilestone {
        string title;
        uint256 amount;
        MilestoneStatus status;
        uint256 votingDeadline;
        uint256 proposalNonce;
        uint256 votesFor;
        uint256 votesAgainst;
        string proofHash;
    }

    uint256 public campaignCount;

    mapping(uint256 => NaiveCampaign) private _campaigns;
    mapping(uint256 => mapping(uint256 => NaiveMilestone)) private _milestones;
    mapping(uint256 => mapping(address => uint256)) public donations;
    mapping(uint256 => mapping(uint256 => mapping(uint256 => mapping(address => bool)))) private _hasVoted;
    mapping(address => uint256) public pendingWithdrawals;

    event CampaignCreated(
        uint256 indexed campaignId,
        address indexed creator,
        string title,
        uint256 category,
        uint256 targetAmount,
        uint256 deadline,
        uint256 milestoneCount
    );
    event Donated(
        uint256 indexed campaignId,
        address indexed donor,
        uint256 amount,
        uint256 newWeight
    );
    event MilestoneProposed(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        uint256 indexed proposalNonce,
        string proofHash,
        uint256 votingDeadline
    );
    event Voted(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        uint256 proposalNonce,
        address indexed donor,
        bool support,
        uint256 weight
    );
    event MilestoneReleased(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        address indexed creator,
        uint256 amount
    );
    event FundsWithdrawn(address indexed account, uint256 amount);

    function createCampaign(
        string memory title,
        uint256 category,
        uint256 targetAmount,
        uint256 durationSeconds,
        string[] memory milestoneTitles,
        uint256[] memory milestoneAmounts
    ) external returns (uint256 campaignId) {
        require(bytes(title).length > 0, "Title cannot be empty");
        require(category <= MAX_CATEGORY, "Invalid campaign category");
        require(targetAmount > 0, "Target amount must be greater than zero");
        require(
            durationSeconds >= MIN_DURATION && durationSeconds <= MAX_DURATION,
            "Invalid campaign duration"
        );
        require(
            milestoneTitles.length > 0 && milestoneTitles.length <= MAX_MILESTONES,
            "Invalid milestone count"
        );
        require(
            milestoneTitles.length == milestoneAmounts.length,
            "Milestone arrays length mismatch"
        );

        campaignId = campaignCount;
        campaignCount = campaignId + 1;

        uint256 deadline = block.timestamp + durationSeconds;
        uint256 allocatedSum = 0;

        for (uint256 i = 0; i < milestoneTitles.length; i++) {
            require(bytes(milestoneTitles[i]).length > 0, "Milestone title cannot be empty");
            require(milestoneAmounts[i] > 0, "Milestone amount must be positive");
            allocatedSum += milestoneAmounts[i];

            _milestones[campaignId][i] = NaiveMilestone({
                title: milestoneTitles[i],
                amount: milestoneAmounts[i],
                status: MilestoneStatus.Pending,
                votingDeadline: 0,
                proposalNonce: 0,
                votesFor: 0,
                votesAgainst: 0,
                proofHash: ""
            });
        }

        require(allocatedSum == targetAmount, "Milestone sum must equal targetAmount");

        _campaigns[campaignId] = NaiveCampaign({
            creator: msg.sender,
            title: title,
            category: category,
            status: CampaignStatus.Active,
            deadline: deadline,
            milestoneCount: milestoneTitles.length,
            targetAmount: targetAmount,
            totalRaised: 0,
            releasedMilestones: 0,
            totalQuadraticWeight: 0
        });

        emit CampaignCreated(
            campaignId,
            msg.sender,
            title,
            category,
            targetAmount,
            deadline,
            milestoneTitles.length
        );
    }

    function donate(uint256 campaignId) external payable {
        require(campaignId < campaignCount, "Campaign does not exist");
        require(msg.value > 0, "Donation must be greater than zero");

        NaiveCampaign storage campaign = _campaigns[campaignId];
        require(campaign.status == CampaignStatus.Active, "Campaign is not active");
        require(block.timestamp <= campaign.deadline, "Campaign deadline has passed");

        uint256 prevDonation = donations[campaignId][msg.sender];
        uint256 newDonation = prevDonation + msg.value;

        uint256 oldWeight = prevDonation == 0 ? 0 : Math.sqrt(prevDonation);
        uint256 newWeight = Math.sqrt(newDonation);

        donations[campaignId][msg.sender] = newDonation;
        campaign.totalRaised += msg.value;
        campaign.totalQuadraticWeight = campaign.totalQuadraticWeight - oldWeight + newWeight;

        emit Donated(campaignId, msg.sender, msg.value, newWeight);
    }

    function proposeMilestone(
        uint256 campaignId,
        uint256 milestoneId,
        string memory proofHash
    ) external {
        require(campaignId < campaignCount, "Campaign does not exist");

        NaiveCampaign storage campaign = _campaigns[campaignId];
        require(msg.sender == campaign.creator, "Only campaign creator can propose");
        require(campaign.status == CampaignStatus.Active, "Campaign is not active");
        require(milestoneId < campaign.milestoneCount, "Milestone does not exist");
        require(campaign.totalRaised >= campaign.targetAmount, "Funding target not reached");
        require(bytes(proofHash).length > 0, "Proof hash cannot be empty");

        NaiveMilestone storage milestone = _milestones[campaignId][milestoneId];
        require(
            milestone.status == MilestoneStatus.Pending ||
                milestone.status == MilestoneStatus.Rejected,
            "Milestone cannot be proposed in current status"
        );

        milestone.proofHash = proofHash;
        milestone.proposalNonce += 1;
        milestone.votesFor = 0;
        milestone.votesAgainst = 0;
        milestone.status = MilestoneStatus.Proposed;
        milestone.votingDeadline = block.timestamp + VOTING_DURATION;

        emit MilestoneProposed(
            campaignId,
            milestoneId,
            milestone.proposalNonce,
            proofHash,
            milestone.votingDeadline
        );
    }

    function voteMilestone(
        uint256 campaignId,
        uint256 milestoneId,
        bool support
    ) external {
        require(campaignId < campaignCount, "Campaign does not exist");

        NaiveCampaign storage campaign = _campaigns[campaignId];
        require(campaign.status == CampaignStatus.Active, "Campaign is not active");
        require(milestoneId < campaign.milestoneCount, "Milestone does not exist");

        uint256 donorAmount = donations[campaignId][msg.sender];
        require(donorAmount > 0, "Caller is not a donor to this campaign");

        NaiveMilestone storage milestone = _milestones[campaignId][milestoneId];
        require(milestone.status == MilestoneStatus.Proposed, "Milestone is not proposed");
        require(block.timestamp <= milestone.votingDeadline, "Voting deadline has passed");

        uint256 nonce = milestone.proposalNonce;
        require(
            !_hasVoted[campaignId][milestoneId][nonce][msg.sender],
            "Donor already voted in this round"
        );

        _hasVoted[campaignId][milestoneId][nonce][msg.sender] = true;

        uint256 weight = Math.sqrt(donorAmount);
        if (support) {
            milestone.votesFor += weight;
        } else {
            milestone.votesAgainst += weight;
        }

        emit Voted(campaignId, milestoneId, nonce, msg.sender, support, weight);
    }

    function releaseMilestone(uint256 campaignId, uint256 milestoneId) external {
        require(campaignId < campaignCount, "Campaign does not exist");

        NaiveCampaign storage campaign = _campaigns[campaignId];
        require(campaign.status == CampaignStatus.Active, "Campaign is not active");
        require(milestoneId < campaign.milestoneCount, "Milestone does not exist");

        NaiveMilestone storage milestone = _milestones[campaignId][milestoneId];
        require(milestone.status == MilestoneStatus.Proposed, "Milestone is not proposed");

        bool instantPass = milestone.votesFor * 2 > campaign.totalQuadraticWeight;
        bool deadlinePass = block.timestamp > milestone.votingDeadline &&
            milestone.votesFor > milestone.votesAgainst &&
            (milestone.votesFor + milestone.votesAgainst) * 4 >= campaign.totalQuadraticWeight;

        require(instantPass || deadlinePass, "Quadratic vote threshold not met");

        milestone.status = MilestoneStatus.Released;
        campaign.releasedMilestones += 1;
        pendingWithdrawals[campaign.creator] += milestone.amount;

        emit MilestoneReleased(campaignId, milestoneId, campaign.creator, milestone.amount);

        if (campaign.releasedMilestones == campaign.milestoneCount) {
            campaign.status = CampaignStatus.Completed;
        }
    }

    function withdrawFunds() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "No pending withdrawal balance");

        pendingWithdrawals[msg.sender] = 0;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "ETH transfer failed");

        emit FundsWithdrawn(msg.sender, amount);
    }
}
