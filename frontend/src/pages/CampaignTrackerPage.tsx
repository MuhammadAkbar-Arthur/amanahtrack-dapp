import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ZeroHash, parseEther } from "ethers";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  Scale,
  ThumbsDown,
  ThumbsUp,
  Unlock,
  XCircle,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { useWeb3 } from "../context/Web3Context";
import { useToast } from "../context/ToastContext";
import { fetchCampaignWithMilestones } from "../hooks/useCampaigns";
import { Sha256Verifier } from "../components/Sha256Verifier";
import {
  CampaignData,
  CampaignStatus,
  MilestoneData,
  MilestoneStatus,
} from "../types/amanah";
import {
  ETHERSCAN_BASE,
  bigIntSqrt,
  formatDateTime,
  formatEthAmount,
  formatRemainingTime,
  getCampaignStatusMeta,
  getCategoryMeta,
  getMilestoneStatusMeta,
  shortenAddress,
} from "../utils/format";
import { parseContractError } from "../utils/errors";

const PRESET_AMOUNTS = ["0.001", "0.002", "0.005"];

export const CampaignTrackerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const campaignId = Number(id ?? "0");

  const {
    account,
    isCorrectNetwork,
    readProvider,
    readContract,
    writeContract,
    contractInterface,
    connectWallet,
    switchToSepolia,
    refreshBalance,
  } = useWeb3();
  const { showToast } = useToast();

  const [campaign, setCampaign] = useState<CampaignData | null>(null);
  const [milestones, setMilestones] = useState<MilestoneData[]>([]);
  const [chainTimestamp, setChainTimestamp] = useState<number>(() =>
    Math.floor(Date.now() / 1000)
  );
  const [myDonationWei, setMyDonationWei] = useState<bigint>(0n);
  const [donorWeight, setDonorWeight] = useState<bigint>(0n);
  const [votedMap, setVotedMap] = useState<Record<number, boolean>>({});
  const [donorLoading, setDonorLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [donationInput, setDonationInput] = useState("0.002");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadCampaignData = useCallback(async () => {
    if (Number.isNaN(campaignId) || campaignId < 0) {
      setLoadError("ID kampanye tidak valid.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const reader = writeContract ?? readContract;
      let result: { campaign: CampaignData; milestones: MilestoneData[] };
      try {
        result = await fetchCampaignWithMilestones(reader, campaignId);
      } catch {
        result = await fetchCampaignWithMilestones(readContract, campaignId);
      }
      setCampaign(result.campaign);
      setMilestones(result.milestones);
      try {
        const latestBlock = await readProvider.getBlock("latest");
        if (latestBlock) {
          setChainTimestamp(Number(latestBlock.timestamp));
        }
      } catch {
        // Keep browser timestamp fallback if latest block fetch fails
      }
    } catch (err) {
      setLoadError(parseContractError(err, contractInterface));
    } finally {
      setLoading(false);
    }
  }, [campaignId, contractInterface, readContract, readProvider, writeContract]);

  const loadDonorState = useCallback(async () => {
    if (!account || Number.isNaN(campaignId) || campaignId < 0) {
      setMyDonationWei(0n);
      setDonorWeight(0n);
      setVotedMap({});
      setDonorLoading(false);
      return;
    }

    setDonorLoading(true);
    const reader = writeContract ?? readContract;

    const readWithFallback = async <T,>(
      fn: (c: typeof readContract) => Promise<T>
    ): Promise<T> => {
      try {
        return await fn(reader);
      } catch {
        return await fn(readContract);
      }
    };

    try {
      const [donatedRaw, weightRaw] = await Promise.all([
        readWithFallback((c) => c.donations(BigInt(campaignId), account)),
        readWithFallback((c) => c.getDonorWeight(BigInt(campaignId), account)),
      ]);
      const donated = BigInt(donatedRaw);
      const weight = BigInt(weightRaw);
      setMyDonationWei(donated);
      setDonorWeight(weight);

      const voteChecks = await Promise.all(
        milestones.map(async (m) => {
          const nonce = BigInt(m.proposalNonce);
          if (nonce === 0n) return [m.id, false] as const;
          try {
            const voted = await readWithFallback((c) =>
              c.hasVoted(BigInt(campaignId), BigInt(m.id), nonce, account)
            );
            return [m.id, Boolean(voted)] as const;
          } catch {
            return [m.id, false] as const;
          }
        })
      );
      setVotedMap(Object.fromEntries(voteChecks));
    } catch {
      setMyDonationWei(0n);
      setDonorWeight(0n);
      setVotedMap({});
    } finally {
      setDonorLoading(false);
    }
  }, [account, campaignId, milestones, readContract, writeContract]);

  const loadData = useCallback(async () => {
    await loadCampaignData();
  }, [loadCampaignData]);

  useEffect(() => {
    void loadCampaignData();
  }, [loadCampaignData]);

  useEffect(() => {
    void loadDonorState();
  }, [account, loadDonorState]);

  const donationPreview = useMemo(() => {
    try {
      const val = donationInput.trim();
      if (!val || Number(val) <= 0)
        return { wei: 0n, weight: 0n, combinedWeight: donorWeight };
      const wei = parseEther(val);
      const weight = bigIntSqrt(wei);
      const combinedWeight = bigIntSqrt(myDonationWei + wei);
      return { wei, weight, combinedWeight };
    } catch {
      return { wei: 0n, weight: 0n, combinedWeight: donorWeight };
    }
  }, [donationInput, myDonationWei, donorWeight]);

  const ensureWriteReady = async (): Promise<boolean> => {
    if (!account) {
      await connectWallet();
      return false;
    }
    if (!isCorrectNetwork) {
      await switchToSepolia();
      return false;
    }
    if (!writeContract) return false;
    return true;
  };

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await ensureWriteReady()) || !writeContract) return;
    if (donationPreview.wei <= 0n) {
      showToast({
        type: "error",
        title: "Nominal Tidak Valid",
        message: "Masukkan nominal donasi lebih dari 0 ETH.",
      });
      return;
    }

    setBusyAction("donate");
    try {
      const tx = await writeContract.donate(campaignId, {
        value: donationPreview.wei,
      });
      showToast({
        type: "info",
        title: "Transaksi Donasi Dikirim",
        message: "Menunggu konfirmasi blok Sepolia...",
        txHash: tx.hash,
      });
      await tx.wait();
      showToast({
        type: "success",
        title: "Donasi Berhasil Tercatat",
        message: `Terima kasih! Bobot Quadratic Voting Anda kini ${donationPreview.combinedWeight.toString()}.`,
        txHash: tx.hash,
      });
      await Promise.all([loadData(), refreshBalance()]);
    } catch (err) {
      showToast({
        type: "error",
        title: "Donasi Gagal",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleVote = async (milestoneId: number, support: boolean) => {
    if (!(await ensureWriteReady()) || !writeContract) return;
    setBusyAction(`vote-${milestoneId}-${support}`);
    try {
      const tx = await writeContract.voteMilestone(campaignId, milestoneId, support);
      showToast({
        type: "info",
        title: "Suara Dikirim",
        message: "Menunggu konfirmasi Sepolia...",
        txHash: tx.hash,
      });
      await tx.wait();
      showToast({
        type: "success",
        title: "Quadratic Vote Tercatat",
        message: `Suara ${support ? "SETUJU" : "TOLAK"} untuk milestone #${milestoneId + 1} berhasil disimpan.`,
        txHash: tx.hash,
      });
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Voting Gagal",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRelease = async (milestoneId: number) => {
    if (!(await ensureWriteReady()) || !writeContract) return;
    setBusyAction(`release-${milestoneId}`);
    try {
      const tx = await writeContract.releaseMilestone(campaignId, milestoneId);
      await tx.wait();
      showToast({
        type: "success",
        title: "Milestone Dicairkan ke Pull-Vault",
        message: "Alokasi dana milestone telah dikreditkan ke pendingWithdrawals creator.",
        txHash: tx.hash,
      });
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Pencairan Ditolak",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReject = async (milestoneId: number) => {
    if (!(await ensureWriteReady()) || !writeContract) return;
    setBusyAction(`reject-${milestoneId}`);
    try {
      const tx = await writeContract.rejectMilestone(campaignId, milestoneId);
      await tx.wait();
      showToast({
        type: "info",
        title: "Milestone Ditolak",
        message: "Status milestone kembali ke Rejected agar creator dapat mengunggah bukti baru.",
        txHash: tx.hash,
      });
      await loadData();
    } catch (err) {
      showToast({
        type: "error",
        title: "Penolakan Gagal",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          Memuat data kampanye & milestone dari Ethereum Sepolia...
        </div>
      </div>
    );
  }

  if (loadError || !campaign) {
    return (
      <div className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
        <p className="font-semibold">{loadError || "Kampanye tidak ditemukan."}</p>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Public Explorer
        </Link>
      </div>
    );
  }

  const cat = getCategoryMeta(campaign.category);
  const statusMeta = getCampaignStatusMeta(campaign.status);
  const progressPct =
    campaign.targetAmount > 0n
      ? Math.min(100, Number((campaign.totalRaised * 10000n) / campaign.targetAmount) / 100)
      : 0;
  const nowSec = chainTimestamp;
  const canDonate =
    campaign.status === CampaignStatus.Active && nowSec <= campaign.deadline;

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Explorer
        </Link>
      </div>

      {/* Top Grid: Campaign Summary + Quick Donate */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${cat.badge}`}>
              {cat.label}
            </span>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.className}`}
            >
              {statusMeta.label}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-medium text-slate-600">
              Kampanye #{campaign.id}
            </span>
          </div>

          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {campaign.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              Creator:
              <a
                href={`${ETHERSCAN_BASE}/address/${campaign.creator}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 hover:underline"
              >
                {shortenAddress(campaign.creator, 6)}
                <ExternalLink className="h-3 w-3" />
              </a>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              Tenggat: {formatDateTime(campaign.deadline)} ({formatRemainingTime(campaign.deadline)})
            </span>
          </div>

          {/* Progress */}
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Dana Terkumpul</p>
                <p className="num-mono text-2xl font-bold text-emerald-700">
                  {formatEthAmount(campaign.totalRaised, 6)} ETH
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-slate-500">Target Pendanaan</p>
                <p className="num-mono text-lg font-bold text-slate-800">
                  {formatEthAmount(campaign.targetAmount, 6)} ETH
                </p>
              </div>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="num-mono mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>{progressPct.toFixed(1)}% dari target</span>
              <span>
                {campaign.releasedMilestones}/{campaign.milestoneCount} Milestone Cair
              </span>
            </div>
          </div>

          {/* Quadratic Weight Info */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Scale className="h-4 w-4 text-emerald-600" />
                Total Bobot Quadratic Voting (On-Chain)
              </p>
              <p className="num-mono mt-1 text-lg font-bold text-slate-900">
                {campaign.totalQuadraticWeight.toString()}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Pembaruan eksak O(1): Σ √(donasi dalam wei)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold text-slate-500">
                Kontribusi & Hak Suara Anda
              </p>
              {account ? (
                <>
                  <p className="num-mono mt-1 text-lg font-bold text-slate-900">
                    {formatEthAmount(myDonationWei, 6)} ETH
                  </p>
                  <p className="num-mono mt-0.5 text-[11px] text-emerald-700">
                    Bobot Suara Anda: {donorWeight.toString()}
                  </p>
                </>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  Hubungkan MetaMask untuk melihat donasi dan hak suara Anda.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Quick Donate Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">Donasi Cepat</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Dana langsung terkunci di smart contract escrow Sepolia dan hanya cair jika
            milestone disetujui donatur.
          </p>

          <form onSubmit={handleDonate} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Pilih Preset (Sesuai Faucet Sepolia)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDonationInput(preset)}
                    className={`num-mono rounded-xl border py-2 text-xs font-semibold transition ${
                      donationInput === preset
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {preset} ETH
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Nominal Donasi (ETH)
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={donationInput}
                onChange={(e) => setDonationInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
              <p className="font-semibold text-emerald-900">
                Pratinjau Bobot Quadratic Voting (√donasi)
              </p>
              <p className="mt-1 font-mono text-emerald-800">
                +√({donationInput || "0"} ETH) ≈ {donationPreview.weight.toString()} poin
              </p>
              {myDonationWei > 0n && (
                <p className="mt-0.5 font-mono text-[11px] text-emerald-700">
                  Total bobot gabungan Anda: {donationPreview.combinedWeight.toString()}
                </p>
              )}
            </div>

            {!canDonate && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Penggalangan dana tidak aktif atau sudah melewati tenggat waktu.
                </span>
              </div>
            )}

            {!account ? (
              <button
                type="button"
                onClick={() => void connectWallet()}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                Hubungkan MetaMask untuk Berdonasi
              </button>
            ) : !isCorrectNetwork ? (
              <button
                type="button"
                onClick={() => void switchToSepolia()}
                className="w-full rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
              >
                Pindah ke Sepolia untuk Berdonasi
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canDonate || busyAction === "donate"}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyAction === "donate" && <Loader2 className="h-4 w-4 animate-spin" />}
                {busyAction === "donate" ? "Memproses Donasi..." : "Kirim Donasi Sekarang"}
              </button>
            )}
          </form>
        </section>
      </div>

      {/* Milestone Timeline + SHA-256 Verifier */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Timeline Pencairan Milestone & Verifikasi Bukti
            </h2>
            <p className="text-xs text-slate-500">
              Milestone cair jika suara setuju &gt; 50% total bobot (instan) atau unggul
              pasca-tenggat dengan kuorum minimal 25%.
            </p>
          </div>
          {account && campaign.creator.toLowerCase() === account.toLowerCase() && (
            <Link
              to="/dashboard"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              Ajukan Bukti Milestone di Dashboard →
            </Link>
          )}
        </div>

        <div className="space-y-4">
          {milestones.map((m) => {
            const mStatus = getMilestoneStatusMeta(m.status);
            const hasProof = m.proofHash !== ZeroHash;
            const totalWeight = campaign.totalQuadraticWeight;
            const totalVotes = m.votesFor + m.votesAgainst;
            const forPct =
              totalVotes > 0n ? Number((m.votesFor * 1000n) / totalVotes) / 10 : 0;
            const againstPct = totalVotes > 0n ? 100 - forPct : 0;

            const instantPass = totalWeight > 0n && m.votesFor * 2n > totalWeight;
            const deadlinePass =
              nowSec > m.votingDeadline &&
              m.votesFor > m.votesAgainst &&
              (m.votesFor + m.votesAgainst) * 4n >= totalWeight;
            const canRelease =
              m.status === MilestoneStatus.Proposed && (instantPass || deadlinePass);

            const instantReject =
              totalWeight > 0n && m.votesAgainst * 2n >= totalWeight;
            const deadlineReject =
              nowSec > m.votingDeadline &&
              (m.votesAgainst >= m.votesFor ||
                (m.votesFor + m.votesAgainst) * 4n < totalWeight);
            const canReject =
              m.status === MilestoneStatus.Proposed && (instantReject || deadlineReject);

            const alreadyVoted = Boolean(votedMap[m.id]);
            const votingOpen =
              m.status === MilestoneStatus.Proposed && nowSec <= m.votingDeadline;
            const hasVotingPower = donorWeight > 0n;
            const canVote =
              Boolean(account) &&
              isCorrectNetwork &&
              votingOpen &&
              hasVotingPower &&
              !alreadyVoted &&
              !donorLoading &&
              busyAction === null;

            return (
              <div
                key={m.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        Tahap {m.id + 1}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${mStatus.className}`}
                      >
                        {mStatus.label}
                      </span>
                      {m.proposalNonce > 0n && (
                        <span className="font-mono text-[11px] text-slate-500">
                          Putaran #{m.proposalNonce.toString()}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900">{m.title}</h3>
                  </div>

                  <div className="sm:text-right">
                    <p className="text-xs font-medium text-slate-500">Alokasi Dana</p>
                    <p className="num-mono text-lg font-bold text-emerald-700">
                      {formatEthAmount(m.amount, 6)} ETH
                    </p>
                  </div>
                </div>

                {hasProof && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700">
                        SHA-256 Proof Hash (On-Chain):
                      </span>
                      {m.votingDeadline > 0 && (
                        <span className="text-slate-500">
                          Tenggat Voting: {formatDateTime(m.votingDeadline)}
                        </span>
                      )}
                    </div>
                    <p className="num-mono mt-1 break-all text-[11px] text-slate-700">
                      {m.proofHash}
                    </p>
                  </div>
                )}

                {/* Voting Tally & Controls */}
                {(m.status === MilestoneStatus.Proposed ||
                  m.status === MilestoneStatus.Released ||
                  m.status === MilestoneStatus.Rejected) &&
                  m.proposalNonce > 0n && (
                    <div className="mt-4 space-y-3">
                      <div className="num-mono flex items-center justify-between text-xs font-medium">
                        <span className="text-emerald-700">
                          Setuju: {m.votesFor.toString()} ({forPct.toFixed(1)}%)
                        </span>
                        <span className="text-rose-700">
                          Tolak: {m.votesAgainst.toString()} ({againstPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="bg-emerald-500 transition-all"
                          style={{ width: `${forPct}%` }}
                        />
                        <div
                          className="bg-rose-500 transition-all"
                          style={{ width: `${againstPct}%` }}
                        />
                      </div>

                      {m.status === MilestoneStatus.Proposed && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!canVote}
                            onClick={() => void handleVote(m.id, true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            {alreadyVoted ? "Sudah Vote" : "Vote Setuju"}
                          </button>

                          <button
                            type="button"
                            disabled={!canVote}
                            onClick={() => void handleVote(m.id, false)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            Vote Tolak
                          </button>

                          <button
                            type="button"
                            disabled={!canRelease || busyAction !== null}
                            onClick={() => void handleRelease(m.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            Cairkan Milestone
                          </button>

                          <button
                            type="button"
                            disabled={!canReject || busyAction !== null}
                            onClick={() => void handleReject(m.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Tolak Milestone
                          </button>

                          {!account ? (
                            <span className="text-[11px] text-slate-500">
                              Hubungkan MetaMask untuk memberikan suara.
                            </span>
                          ) : !isCorrectNetwork ? (
                            <span className="text-[11px] text-amber-700">
                              Pindah ke jaringan Sepolia untuk memberikan suara.
                            </span>
                          ) : donorLoading ? (
                            <span className="text-[11px] text-slate-500">
                              Memeriksa bobot donatur & status voting...
                            </span>
                          ) : !votingOpen ? (
                            <span className="text-[11px] text-amber-700">
                              Masa voting milestone ini telah berakhir.
                            </span>
                          ) : !hasVotingPower ? (
                            <span className="text-[11px] text-slate-500">
                              Berdonasi terlebih dahulu untuk membuka hak suara.
                            </span>
                          ) : alreadyVoted ? (
                            <span className="text-[11px] text-emerald-700">
                              Anda sudah memberikan suara pada putaran #{m.proposalNonce.toString()}.
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}

                {m.status === MilestoneStatus.Released && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Dana telah dikreditkan ke Pull-Vault creator.
                  </p>
                )}

                {hasProof && <Sha256Verifier expectedHash={m.proofHash} />}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
