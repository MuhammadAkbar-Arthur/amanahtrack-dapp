// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/**
 * @title AmanahTrack
 * @notice Multi-campaign humanitarian donation tracker using Milestone Escrow,
 *         O(1) Quadratic Voting, SHA-256 proof commitments, Pull-over-Push Vault,
 *         EIP-1153 transient reentrancy protection, and 32-byte storage packing.
 */
contract AmanahTrack is ReentrancyGuardTransient {
    uint48 public constant MIN_DURATION = 60;
    uint48 public constant MAX_DURATION = 365 days;
    uint48 public constant VOTING_DURATION = 3 days;
    uint256 public constant MAX_MILESTONES = 10;
    uint8 public constant MAX_CATEGORY = 3;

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

    // Slot 0: creator (20B) + category (1B) + status (1B) + deadline (6B) + milestoneCount (4B) = 32B
    // Slot 1: targetAmount (12B) + totalRaised (12B) + releasedMilestones (4B) = 28B
    // Slot 2: totalQuadraticWeight (32B)
    // Slot 3: title (dynamic)
    struct Campaign {
        address creator;
        uint8 category;
        CampaignStatus status;
        uint48 deadline;
        uint32 milestoneCount;
        uint96 targetAmount;
        uint96 totalRaised;
        uint32 releasedMilestones;
        uint256 totalQuadraticWeight;
        string title;
    }

    // Slot 0: amount (12B) + status (1B) + votingDeadline (6B) + proposalNonce (8B) = 27B
    // Slot 1: votesFor (16B) + votesAgainst (16B) = 32B
    // Slot 2: proofHash (32B)
    // Slot 3: title (dynamic)
    struct Milestone {
        uint96 amount;
        MilestoneStatus status;
        uint48 votingDeadline;
        uint64 proposalNonce;
        uint128 votesFor;
        uint128 votesAgainst;
        bytes32 proofHash;
        string title;
    }

    uint256 public campaignCount;

    mapping(uint256 => Campaign) private _campaigns;
    mapping(uint256 => mapping(uint256 => Milestone)) private _milestones;
    mapping(uint256 => mapping(address => uint256)) public donations;
    mapping(uint256 => mapping(uint256 => mapping(uint64 => mapping(address => bool)))) private _hasVoted;
    mapping(address => uint256) public pendingWithdrawals;

    // Custom Errors (Solidity 0.8.26 safe `if (!cond) revert` pattern only)
    error EmptyTitle();
    error InvalidCategory();
    error InvalidTargetAmount();
    error InvalidDuration();
    error InvalidMilestoneCount();
    error MilestoneArrayMismatch();
    error InvalidMilestoneAmount();
    error MilestoneSumMismatch();
    error CampaignNotFound();
    error MilestoneNotFound();
    error CampaignNotActive();
    error CampaignDeadlinePassed();
    error ZeroDonation();
    error DonationOverflow();
    error UnauthorizedCreator();
    error TargetNotReached();
    error InvalidProofHash();
    error InvalidMilestoneStatus();
    error VotingClosed();
    error NotADonor();
    error AlreadyVoted();
    error VotingNotPassed();
    error VotingNotRejected();
    error RefundNotAvailable();
    error NothingToRefund();
    error NoPendingWithdrawal();
    error TransferFailed();

    event CampaignCreated(
        uint256 indexed campaignId,
        address indexed creator,
        string title,
        uint8 category,
        uint96 targetAmount,
        uint48 deadline,
        uint32 milestoneCount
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
        uint64 indexed proposalNonce,
        bytes32 proofHash,
        uint48 votingDeadline
    );
    event Voted(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        uint64 proposalNonce,
        address indexed donor,
        bool support,
        uint256 weight
    );
    event MilestoneReleased(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        address indexed creator,
        uint96 amount
    );
    event MilestoneRejected(
        uint256 indexed campaignId,
        uint256 indexed milestoneId,
        uint64 proposalNonce
    );
    event CampaignCompleted(uint256 indexed campaignId);
    event CampaignFailed(uint256 indexed campaignId);
    event RefundClaimed(
        uint256 indexed campaignId,
        address indexed donor,
        uint256 amount
    );
    event FundsWithdrawn(address indexed account, uint256 amount);

    /**
     * @notice Creates a new campaign with locked milestones whose allocations sum to targetAmount.
     */
    function createCampaign(
        string calldata title,
        uint8 category,
        uint96 targetAmount,
        uint48 durationSeconds,
        string[] calldata milestoneTitles,
        uint96[] calldata milestoneAmounts
    ) external returns (uint256 campaignId) {
        if (bytes(title).length == 0) revert EmptyTitle();
        if (category > MAX_CATEGORY) revert InvalidCategory();
        if (targetAmount == 0) revert InvalidTargetAmount();
        if (durationSeconds < MIN_DURATION || durationSeconds > MAX_DURATION) {
            revert InvalidDuration();
        }

        uint256 count = milestoneTitles.length;
        if (count == 0 || count > MAX_MILESTONES) revert InvalidMilestoneCount();
        if (count != milestoneAmounts.length) revert MilestoneArrayMismatch();

        campaignId = campaignCount;
        campaignCount = campaignId + 1;

        uint48 deadline = uint48(block.timestamp + durationSeconds);
        uint256 allocatedSum;

        for (uint256 i = 0; i < count; ++i) {
            if (bytes(milestoneTitles[i]).length == 0) revert EmptyTitle();
            uint96 mAmount = milestoneAmounts[i];
            if (mAmount == 0) revert InvalidMilestoneAmount();
            allocatedSum += mAmount;

            _milestones[campaignId][i] = Milestone({
                amount: mAmount,
                status: MilestoneStatus.Pending,
                votingDeadline: 0,
                proposalNonce: 0,
                votesFor: 0,
                votesAgainst: 0,
                proofHash: bytes32(0),
                title: milestoneTitles[i]
            });
        }

        if (allocatedSum != targetAmount) revert MilestoneSumMismatch();

        _campaigns[campaignId] = Campaign({
            creator: msg.sender,
            category: category,
            status: CampaignStatus.Active,
            deadline: deadline,
            milestoneCount: uint32(count),
            targetAmount: targetAmount,
            totalRaised: 0,
            releasedMilestones: 0,
            totalQuadraticWeight: 0,
            title: title
        });

        emit CampaignCreated(
            campaignId,
            msg.sender,
            title,
            category,
            targetAmount,
            deadline,
            uint32(count)
        );
    }

    /**
     * @notice Donates ETH to an active campaign and updates totalQuadraticWeight in O(1).
     */
    function donate(uint256 campaignId) external payable {
        if (campaignId >= campaignCount) revert CampaignNotFound();
        if (msg.value == 0) revert ZeroDonation();

        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive();
        if (block.timestamp > campaign.deadline) revert CampaignDeadlinePassed();

        uint256 newRaised = uint256(campaign.totalRaised) + msg.value;
        if (newRaised > type(uint96).max) revert DonationOverflow();

        uint256 prevDonation = donations[campaignId][msg.sender];
        uint256 newDonation = prevDonation + msg.value;

        uint256 oldWeight = prevDonation == 0 ? 0 : Math.sqrt(prevDonation);
        uint256 newWeight = Math.sqrt(newDonation);

        donations[campaignId][msg.sender] = newDonation;
        campaign.totalRaised = uint96(newRaised);
        campaign.totalQuadraticWeight = campaign.totalQuadraticWeight - oldWeight + newWeight;

        emit Donated(campaignId, msg.sender, msg.value, newWeight);
    }

    /**
     * @notice Submits SHA-256 proof hash for a milestone once the campaign goal is met.
     */
    function proposeMilestone(
        uint256 campaignId,
        uint256 milestoneId,
        bytes32 proofHash
    ) external {
        if (campaignId >= campaignCount) revert CampaignNotFound();

        Campaign storage campaign = _campaigns[campaignId];
        if (msg.sender != campaign.creator) revert UnauthorizedCreator();
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive();
        if (milestoneId >= campaign.milestoneCount) revert MilestoneNotFound();
        if (campaign.totalRaised < campaign.targetAmount) revert TargetNotReached();
        if (proofHash == bytes32(0)) revert InvalidProofHash();

        Milestone storage milestone = _milestones[campaignId][milestoneId];
        if (
            milestone.status != MilestoneStatus.Pending &&
            milestone.status != MilestoneStatus.Rejected
        ) {
            revert InvalidMilestoneStatus();
        }

        uint64 nextNonce = milestone.proposalNonce + 1;
        uint48 votingDeadline = uint48(block.timestamp + VOTING_DURATION);

        milestone.proofHash = proofHash;
        milestone.proposalNonce = nextNonce;
        milestone.votesFor = 0;
        milestone.votesAgainst = 0;
        milestone.status = MilestoneStatus.Proposed;
        milestone.votingDeadline = votingDeadline;

        emit MilestoneProposed(
            campaignId,
            milestoneId,
            nextNonce,
            proofHash,
            votingDeadline
        );
    }

    /**
     * @notice Casts a quadratic vote (sqrt of donated wei) for or against a proposed milestone.
     */
    function voteMilestone(
        uint256 campaignId,
        uint256 milestoneId,
        bool support
    ) external {
        if (campaignId >= campaignCount) revert CampaignNotFound();

        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive();
        if (milestoneId >= campaign.milestoneCount) revert MilestoneNotFound();

        uint256 donorAmount = donations[campaignId][msg.sender];
        if (donorAmount == 0) revert NotADonor();

        Milestone storage milestone = _milestones[campaignId][milestoneId];
        if (milestone.status != MilestoneStatus.Proposed) revert InvalidMilestoneStatus();
        if (block.timestamp > milestone.votingDeadline) revert VotingClosed();

        uint64 nonce = milestone.proposalNonce;
        if (_hasVoted[campaignId][milestoneId][nonce][msg.sender]) revert AlreadyVoted();

        _hasVoted[campaignId][milestoneId][nonce][msg.sender] = true;

        uint128 weight = uint128(Math.sqrt(donorAmount));
        if (support) {
            milestone.votesFor += weight;
        } else {
            milestone.votesAgainst += weight;
        }

        emit Voted(campaignId, milestoneId, nonce, msg.sender, support, weight);
    }

    /**
     * @notice Credits milestone allocation to creator's pull-vault if quadratic vote passes.
     */
    function releaseMilestone(uint256 campaignId, uint256 milestoneId) external {
        if (campaignId >= campaignCount) revert CampaignNotFound();

        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive();
        if (milestoneId >= campaign.milestoneCount) revert MilestoneNotFound();

        Milestone storage milestone = _milestones[campaignId][milestoneId];
        if (milestone.status != MilestoneStatus.Proposed) revert InvalidMilestoneStatus();

        uint256 vFor = milestone.votesFor;
        uint256 vAgainst = milestone.votesAgainst;
        uint256 totalWeight = campaign.totalQuadraticWeight;

        bool instantPass = vFor * 2 > totalWeight;
        bool deadlinePass = block.timestamp > milestone.votingDeadline &&
            vFor > vAgainst &&
            (vFor + vAgainst) * 4 >= totalWeight;

        if (!instantPass && !deadlinePass) revert VotingNotPassed();

        milestone.status = MilestoneStatus.Released;
        campaign.releasedMilestones += 1;
        pendingWithdrawals[campaign.creator] += milestone.amount;

        emit MilestoneReleased(
            campaignId,
            milestoneId,
            campaign.creator,
            milestone.amount
        );

        if (campaign.releasedMilestones == campaign.milestoneCount) {
            campaign.status = CampaignStatus.Completed;
            emit CampaignCompleted(campaignId);
        }
    }

    /**
     * @notice Marks a proposed milestone as Rejected so the creator can resubmit updated proof.
     */
    function rejectMilestone(uint256 campaignId, uint256 milestoneId) external {
        if (campaignId >= campaignCount) revert CampaignNotFound();

        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive();
        if (milestoneId >= campaign.milestoneCount) revert MilestoneNotFound();

        Milestone storage milestone = _milestones[campaignId][milestoneId];
        if (milestone.status != MilestoneStatus.Proposed) revert InvalidMilestoneStatus();

        uint256 vFor = milestone.votesFor;
        uint256 vAgainst = milestone.votesAgainst;
        uint256 totalWeight = campaign.totalQuadraticWeight;

        bool instantReject = vAgainst * 2 >= totalWeight;
        bool deadlineReject = block.timestamp > milestone.votingDeadline &&
            (vAgainst >= vFor || (vFor + vAgainst) * 4 < totalWeight);

        if (!instantReject && !deadlineReject) revert VotingNotRejected();

        milestone.status = MilestoneStatus.Rejected;
        emit MilestoneRejected(campaignId, milestoneId, milestone.proposalNonce);
    }

    /**
     * @notice Credits 100% of a donor's contribution to their pull-vault if the campaign failed.
     */
    function claimRefund(uint256 campaignId) external {
        if (campaignId >= campaignCount) revert CampaignNotFound();

        Campaign storage campaign = _campaigns[campaignId];
        if (
            block.timestamp <= campaign.deadline ||
            campaign.totalRaised >= campaign.targetAmount
        ) {
            revert RefundNotAvailable();
        }

        uint256 donated = donations[campaignId][msg.sender];
        if (donated == 0) revert NothingToRefund();

        // CEI: zero donor balance before crediting vault
        donations[campaignId][msg.sender] = 0;
        if (campaign.status == CampaignStatus.Active) {
            campaign.status = CampaignStatus.Failed;
            emit CampaignFailed(campaignId);
        }
        pendingWithdrawals[msg.sender] += donated;

        emit RefundClaimed(campaignId, msg.sender, donated);
    }

    /**
     * @notice Withdraws credited funds using EIP-1153 ReentrancyGuardTransient and strict CEI.
     */
    function withdrawFunds() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NoPendingWithdrawal();

        pendingWithdrawals[msg.sender] = 0;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit FundsWithdrawn(msg.sender, amount);
    }

    /**
     * @notice Returns full campaign metadata and aggregate counters.
     */
    function getCampaign(
        uint256 campaignId
    )
        external
        view
        returns (
            address creator,
            string memory title,
            uint8 category,
            CampaignStatus status,
            uint48 deadline,
            uint32 milestoneCount,
            uint96 targetAmount,
            uint96 totalRaised,
            uint32 releasedMilestones,
            uint256 totalQuadraticWeight
        )
    {
        if (campaignId >= campaignCount) revert CampaignNotFound();
        Campaign storage c = _campaigns[campaignId];
        return (
            c.creator,
            c.title,
            c.category,
            c.status,
            c.deadline,
            c.milestoneCount,
            c.targetAmount,
            c.totalRaised,
            c.releasedMilestones,
            c.totalQuadraticWeight
        );
    }

    /**
     * @notice Returns full milestone details including proof hash and quadratic vote tallies.
     */
    function getMilestone(
        uint256 campaignId,
        uint256 milestoneId
    )
        external
        view
        returns (
            string memory title,
            uint96 amount,
            MilestoneStatus status,
            uint48 votingDeadline,
            uint64 proposalNonce,
            uint128 votesFor,
            uint128 votesAgainst,
            bytes32 proofHash
        )
    {
        if (campaignId >= campaignCount) revert CampaignNotFound();
        if (milestoneId >= _campaigns[campaignId].milestoneCount) {
            revert MilestoneNotFound();
        }
        Milestone storage m = _milestones[campaignId][milestoneId];
        return (
            m.title,
            m.amount,
            m.status,
            m.votingDeadline,
            m.proposalNonce,
            m.votesFor,
            m.votesAgainst,
            m.proofHash
        );
    }

    /**
     * @notice Returns a donor's current quadratic voting weight for a campaign.
     */
    function getDonorWeight(
        uint256 campaignId,
        address donor
    ) external view returns (uint256) {
        if (campaignId >= campaignCount) revert CampaignNotFound();
        uint256 donated = donations[campaignId][donor];
        return donated == 0 ? 0 : Math.sqrt(donated);
    }

    /**
     * @notice Returns whether a donor has voted on a specific milestone proposal round.
     */
    function hasVoted(
        uint256 campaignId,
        uint256 milestoneId,
        uint64 proposalNonce,
        address donor
    ) external view returns (bool) {
        return _hasVoted[campaignId][milestoneId][proposalNonce][donor];
    }
}
