import { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "../context/Web3Context";
import { CampaignData, MilestoneData } from "../types/amanah";

export async function fetchCampaignWithMilestones(
  readContract: ReturnType<typeof useWeb3>["readContract"],
  campaignId: number
): Promise<{ campaign: CampaignData; milestones: MilestoneData[] }> {
  const c = await readContract.getCampaign(campaignId);
  const milestoneCount = Number(c[5]);

  const campaign: CampaignData = {
    id: campaignId,
    creator: c[0],
    title: c[1],
    category: Number(c[2]),
    status: Number(c[3]),
    deadline: Number(c[4]),
    milestoneCount,
    targetAmount: BigInt(c[6]),
    totalRaised: BigInt(c[7]),
    releasedMilestones: Number(c[8]),
    totalQuadraticWeight: BigInt(c[9]),
  };

  const milestonePromises: Promise<MilestoneData>[] = [];
  for (let i = 0; i < milestoneCount; i++) {
    milestonePromises.push(
      readContract.getMilestone(campaignId, i).then((m) => ({
        id: i,
        title: m[0],
        amount: BigInt(m[1]),
        status: Number(m[2]),
        votingDeadline: Number(m[3]),
        proposalNonce: BigInt(m[4]),
        votesFor: BigInt(m[5]),
        votesAgainst: BigInt(m[6]),
        proofHash: m[7],
      }))
    );
  }

  const milestones = await Promise.all(milestonePromises);
  return { campaign, milestones };
}

export function useAllCampaigns() {
  const { readContract } = useWeb3();
  const [campaigns, setCampaigns] = useState<CampaignData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const count = Number(await readContract.campaignCount());
      const list: CampaignData[] = [];
      const calls: Promise<CampaignData>[] = [];
      for (let i = 0; i < count; i++) {
        calls.push(
          readContract.getCampaign(i).then((c) => ({
            id: i,
            creator: c[0],
            title: c[1],
            category: Number(c[2]),
            status: Number(c[3]),
            deadline: Number(c[4]),
            milestoneCount: Number(c[5]),
            targetAmount: BigInt(c[6]),
            totalRaised: BigInt(c[7]),
            releasedMilestones: Number(c[8]),
            totalQuadraticWeight: BigInt(c[9]),
          }))
        );
      }
      const resolved = await Promise.all(calls);
      list.push(...resolved);
      list.reverse(); // Tampilkan kampanye terbaru di atas
      setCampaigns(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membaca daftar kampanye dari RPC Sepolia."
      );
    } finally {
      setLoading(false);
    }
  }, [readContract]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { campaigns, loading, error, reload };
}
