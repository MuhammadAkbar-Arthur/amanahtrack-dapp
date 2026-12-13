import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Landmark,
  ShieldCheck,
  Upload,
  Loader2,
  ArrowUpRight,
  RotateCcw,
  Wallet,
  FileCheck2,
  Send,
} from "lucide-react";
import { useWeb3 } from "../context/Web3Context";
import { useToast } from "../context/ToastContext";
import { fetchCampaignWithMilestones } from "../hooks/useCampaigns";
import {
  CampaignData,
  CampaignStatus,
  MilestoneData,
  MilestoneStatus,
} from "../types/amanah";
import {
  bigIntSqrt,
  formatDateTime,
  formatEthAmount,
  getCampaignStatusMeta,
  getMilestoneStatusMeta,
} from "../utils/format";
import { computeFileSha256 } from "../utils/hash";
import { parseContractError } from "../utils/errors";

interface CreatorCampaignItem {
  campaign: CampaignData;
  milestones: MilestoneData[];
}

interface DonorContributionItem {
  campaign: CampaignData;
  donatedWei: bigint;
  weight: bigint;
}

export const DashboardPage: React.FC = () => {
  const {
    account,
    isCorrectNetwork,
    readContract,
    writeContract,
    contractInterface,
    connectWallet,
    switchToSepolia,
    refreshBalance,
  } = useWeb3();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<"creator" | "donor">("creator");
  const [pendingWei, setPendingWei] = useState<bigint>(0n);
  const [creatorCampaigns, setCreatorCampaigns] = useState<CreatorCampaignItem[]>([]);
  const [donorItems, setDonorItems] = useState<DonorContributionItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Per-campaign milestone selection & SHA-256 proof state
  const [selectedMilestones, setSelectedMilestones] = useState<Record<number, number>>({});
  const [proofHashes, setProofHashes] = useState<Record<number, string>>({});
  const [proofFileNames, setProofFileNames] = useState<Record<number, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!account) {
      setPendingWei(0n);
      setCreatorCampaigns([]);
      setDonorItems([]);
      return;
    }

    setLoading(true);
    try {
      const [vaultBal, totalCampaignsBig] = await Promise.all([
        readContract.pendingWithdrawals(account),
        readContract.campaignCount(),
      ]);
      setPendingWei(BigInt(vaultBal));

      const count = Number(totalCampaignsBig);
      const mine: CreatorCampaignItem[] = [];
      const donated: DonorContributionItem[] = [];

      const tasks: Promise<void>[] = [];
      for (let i = 0; i < count; i++) {
        tasks.push(
          (async () => {
            const [{ campaign, milestones }, userDonated] = await Promise.all([
              fetchCampaignWithMilestones(readContract, i),
              readContract.donations(i, account),
            ]);

            if (campaign.creator.toLowerCase() === account.toLowerCase()) {
              mine.push({ campaign, milestones });
            }

            const donatedWei = BigInt(userDonated);
            if (donatedWei > 0n) {
              donated.push({
                campaign,
                donatedWei,
                weight: bigIntSqrt(donatedWei),
              });
            }
          })()
        );
      }

      await Promise.all(tasks);
      mine.sort((a, b) => b.campaign.id - a.campaign.id);
      donated.sort((a, b) => b.campaign.id - a.campaign.id);

      setCreatorCampaigns(mine);
      setDonorItems(donated);

      // Set default selected milestone per creator campaign
      setSelectedMilestones((prev) => {
        const next = { ...prev };
        for (const item of mine) {
          if (next[item.campaign.id] === undefined) {
            const firstProposable = item.milestones.find(
              (m) =>
                m.status === MilestoneStatus.Pending ||
                m.status === MilestoneStatus.Rejected
            );
            if (firstProposable) next[item.campaign.id] = firstProposable.id;
          }
        }
        return next;
      });
    } catch (err) {
      showToast({
        type: "error",
        title: "Gagal Memuat Dashboard",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setLoading(false);
    }
  }, [account, contractInterface, readContract, showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleWithdraw = async () => {
    if (!writeContract) {
      if (!account) await connectWallet();
      else if (!isCorrectNetwork) await switchToSepolia();
      return;
    }

    setBusyKey("withdraw");
    try {
      const tx = await writeContract.withdrawFunds();
      showToast({
        type: "info",
        title: "Menarik Dana dari Pull-Vault",
        message: "Menunggu konfirmasi Sepolia...",
        txHash: tx.hash,
      });
      await tx.wait();
      showToast({
        type: "success",
        title: "Penarikan Vault Berhasil",
        message: "Dana ETH telah dikirim ke dompet Anda dengan aman.",
        txHash: tx.hash,
      });
      await Promise.all([loadDashboard(), refreshBalance()]);
    } catch (err) {
      showToast({
        type: "error",
        title: "Penarikan Gagal",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleProofFile = async (campaignId: number, file: File) => {
    const sha = await computeFileSha256(file);
    setProofHashes((prev) => ({ ...prev, [campaignId]: sha }));
    setProofFileNames((prev) => ({ ...prev, [campaignId]: file.name }));
  };

  const handlePropose = async (campaignId: number) => {
    if (!writeContract) {
      if (!isCorrectNetwork) await switchToSepolia();
      return;
    }
    const milestoneId = selectedMilestones[campaignId];
    const proofHash = proofHashes[campaignId];

    if (milestoneId === undefined || !proofHash) {
      showToast({
        type: "error",
        title: "Bukti Belum Lengkap",
        message: "Pilih milestone dan unggah berkas kuitansi/foto untuk menghasilkan hash SHA-256.",
      });
      return;
    }

    setBusyKey(`propose-${campaignId}`);
    try {
      const tx = await writeContract.proposeMilestone(
        campaignId,
        milestoneId,
        proofHash
      );
      showToast({
        type: "info",
        title: "Mengajukan Milestone",
        message: "Menyimpan proofHash SHA-256 ke Sepolia...",
        txHash: tx.hash,
      });
      await tx.wait();
      showToast({
        type: "success",
        title: "Milestone Diajukan untuk Voting",
        message: "Donatur kini dapat memeriksa bukti SHA-256 dan melakukan Quadratic Voting.",
        txHash: tx.hash,
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: "error",
        title: "Pengajuan Milestone Gagal",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimRefund = async (campaignId: number) => {
    if (!writeContract) {
      if (!isCorrectNetwork) await switchToSepolia();
      return;
    }

    setBusyKey(`refund-${campaignId}`);
    try {
      const tx = await writeContract.claimRefund(campaignId);
      await tx.wait();
      showToast({
        type: "success",
        title: "Refund Dikreditkan ke Pull-Vault",
        message: "Klik 'Tarik Dana' pada panel Brankas di atas untuk menarik ETH ke dompet.",
        txHash: tx.hash,
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: "error",
        title: "Klaim Refund Gagal",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!account) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Wallet className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Hubungkan MetaMask untuk Mengakses Dashboard & Pull-Vault
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Kelola pengajuan bukti milestone (Creator), klaim refund kampanye gagal, dan
          tarik dana dari brankas Pull-over-Push Vault Anda.
        </p>
        <button
          type="button"
          onClick={() => void connectWallet()}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Wallet className="h-4 w-4" />
          Hubungkan MetaMask
        </button>
      </div>
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);

  return (
    <div className="space-y-8">
      {/* Pull-over-Push Vault Panel (Clean Light Surface) */}
      <section className="rounded-2xl border border-slate-200 border-l-4 border-l-emerald-600 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              EIP-1153 ReentrancyGuardTransient & Pola CEI
            </span>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Brankas Pull-over-Push Vault Anda
            </h1>
            <p className="text-xs text-slate-600">
              Seluruh hasil pencairan milestone maupun klaim refund dikreditkan aman ke
              saldo brankas internal sebelum ditarik oleh penerima.
            </p>
          </div>

          <div className="flex flex-col items-start gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                Saldo Siap Tarik (pendingWithdrawals)
              </p>
              <p className="num-mono text-2xl font-bold text-slate-900">
                {formatEthAmount(pendingWei, 6)} ETH
              </p>
            </div>
            <button
              type="button"
              disabled={pendingWei === 0n || busyKey === "withdraw" || !isCorrectNetwork}
              onClick={() => void handleWithdraw()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyKey === "withdraw" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Landmark className="h-4 w-4" />
              )}
              Tarik Dana (Withdraw Funds)
            </button>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("creator")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "creator"
                ? "bg-emerald-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            Kampanye Saya ({creatorCampaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("donor")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "donor"
                ? "bg-emerald-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            Donasi & Refund Saya ({donorItems.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RotateCcw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Segarkan
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
          Memuat riwayat dompet Anda...
        </div>
      ) : activeTab === "creator" ? (
        creatorCampaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Anda belum membuat kampanye dengan alamat ini.
            </p>
            <Link
              to="/create"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Buat kampanye baru <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {creatorCampaigns.map(({ campaign, milestones }) => {
              const targetMet = campaign.totalRaised >= campaign.targetAmount;
              const proposable = milestones.filter(
                (m) =>
                  m.status === MilestoneStatus.Pending ||
                  m.status === MilestoneStatus.Rejected
              );
              const statusMeta = getCampaignStatusMeta(campaign.status);
              const selectedId = selectedMilestones[campaign.id];
              const hash = proofHashes[campaign.id];
              const fileName = proofFileNames[campaign.id];

              return (
                <div
                  key={campaign.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500">
                          #{campaign.id}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <h2 className="mt-1 text-lg font-bold text-slate-900">
                        {campaign.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-600">
                        Terkumpul{" "}
                        <span className="font-semibold text-emerald-700">
                          {formatEthAmount(campaign.totalRaised, 6)} ETH
                        </span>{" "}
                        / Target {formatEthAmount(campaign.targetAmount, 6)} ETH
                      </p>
                    </div>
                    <Link
                      to={`/campaign/${campaign.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Buka Halaman Kampanye
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {/* Milestones status chips */}
                  <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    {milestones.map((m) => {
                      const ms = getMilestoneStatusMeta(m.status);
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-700">
                              Tahap {m.id + 1}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${ms.className}`}
                            >
                              {ms.label}
                            </span>
                          </div>
                          <p className="mt-1 truncate font-medium text-slate-800">
                            {m.title}
                          </p>
                          <p className="num-mono mt-0.5 text-emerald-700">
                            {formatEthAmount(m.amount, 5)} ETH
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Proposal form */}
                  {campaign.status === CampaignStatus.Active && proposable.length > 0 && (
                    <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                      <h3 className="text-sm font-bold text-slate-900">
                        Ajukan Pencairan Milestone & Unggah Bukti SHA-256
                      </h3>
                      {!targetMet ? (
                        <p className="mt-1 text-xs text-amber-800">
                          Pengajuan bukti baru dibuka setelah total donasi mencapai target
                          ({formatEthAmount(campaign.targetAmount, 5)} ETH).
                        </p>
                      ) : (
                        <div className="mt-3 space-y-3">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Pilih Milestone
                            </label>
                            <select
                              value={selectedId ?? ""}
                              onChange={(e) =>
                                setSelectedMilestones((prev) => ({
                                  ...prev,
                                  [campaign.id]: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                            >
                              {proposable.map((m) => (
                                <option key={m.id} value={m.id}>
                                  Tahap {m.id + 1}: {m.title} ({formatEthAmount(m.amount, 5)}{" "}
                                  ETH)
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700">
                              Unggah Berkas Kuitansi / Foto Penyaluran
                            </label>
                            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-white px-4 py-3 text-xs font-medium text-slate-700 hover:border-emerald-500">
                              <Upload className="h-4 w-4 text-emerald-600" />
                              <span>
                                {fileName
                                  ? `Berkas dipilih: ${fileName}`
                                  : "Klik untuk pilih berkas bukti (SHA-256 otomatis dihitung)"}
                              </span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleProofFile(campaign.id, f);
                                }}
                              />
                            </label>
                          </div>

                          {hash && (
                            <div className="rounded-lg border border-emerald-200 bg-white p-2.5 text-xs">
                              <p className="flex items-center gap-1.5 font-semibold text-emerald-800">
                                <FileCheck2 className="h-4 w-4" />
                                bytes32 proofHash siap dikirim:
                              </p>
                              <p className="mt-1 break-all font-mono text-[11px] text-slate-700">
                                {hash}
                              </p>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={
                              !hash ||
                              busyKey === `propose-${campaign.id}` ||
                              !isCorrectNetwork
                            }
                            onClick={() => void handlePropose(campaign.id)}
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busyKey === `propose-${campaign.id}` ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            Ajukan Milestone (proposeMilestone)
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : donorItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Anda belum memiliki saldo donasi aktif pada kampanye mana pun.
          </p>
          <Link
            to="/"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            Jelajahi kampanye kemanusiaan <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {donorItems.map(({ campaign, donatedWei, weight }) => {
            const statusMeta = getCampaignStatusMeta(campaign.status);
            const refundable =
              nowSec > campaign.deadline && campaign.totalRaised < campaign.targetAmount;

            return (
              <div
                key={campaign.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-500">
                      Kampanye #{campaign.id}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">
                    {campaign.title}
                  </h3>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="text-slate-500">Donasi Anda</p>
                      <p className="num-mono text-sm font-bold text-emerald-700">
                        {formatEthAmount(donatedWei, 6)} ETH
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Bobot Quadratic Voting</p>
                      <p className="num-mono text-sm font-bold text-slate-900">
                        {weight.toString()}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Tenggat: {formatDateTime(campaign.deadline)} • Terkumpul{" "}
                    {formatEthAmount(campaign.totalRaised, 5)} /{" "}
                    {formatEthAmount(campaign.targetAmount, 5)} ETH
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Link
                    to={`/campaign/${campaign.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Detail & Vote
                  </Link>
                  <button
                    type="button"
                    disabled={
                      !refundable ||
                      busyKey === `refund-${campaign.id}` ||
                      !isCorrectNetwork
                    }
                    onClick={() => void handleClaimRefund(campaign.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {busyKey === `refund-${campaign.id}` && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Klaim Refund
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
