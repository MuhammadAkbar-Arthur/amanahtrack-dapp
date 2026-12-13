export enum CampaignStatus {
  Active = 0,
  Completed = 1,
  Failed = 2,
}

export enum MilestoneStatus {
  Pending = 0,
  Proposed = 1,
  Released = 2,
  Rejected = 3,
}

export interface CampaignData {
  id: number;
  creator: string;
  title: string;
  category: number;
  status: CampaignStatus;
  deadline: number;
  milestoneCount: number;
  targetAmount: bigint;
  totalRaised: bigint;
  releasedMilestones: number;
  totalQuadraticWeight: bigint;
}

export interface MilestoneData {
  id: number;
  title: string;
  amount: bigint;
  status: MilestoneStatus;
  votingDeadline: number;
  proposalNonce: bigint;
  votesFor: bigint;
  votesAgainst: bigint;
  proofHash: string;
}

export type AuditEventType =
  | "CampaignCreated"
  | "Donated"
  | "MilestoneProposed"
  | "Voted"
  | "MilestoneReleased"
  | "MilestoneRejected"
  | "CampaignCompleted"
  | "CampaignFailed"
  | "RefundClaimed"
  | "FundsWithdrawn";

export interface AuditEventItem {
  id: string;
  eventType: AuditEventType;
  blockNumber: number;
  logIndex: number;
  txHash: string;
  summary: string;
  actor: string;
}
