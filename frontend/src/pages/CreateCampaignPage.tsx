import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { parseEther } from "ethers";
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useWeb3 } from "../context/Web3Context";
import { useToast } from "../context/ToastContext";
import { CATEGORIES, formatEthAmount } from "../utils/format";
import { parseContractError } from "../utils/errors";

interface MilestoneDraft {
  title: string;
  amount: string;
}

export const CreateCampaignPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    account,
    isCorrectNetwork,
    writeContract,
    contractInterface,
    connectWallet,
    switchToSepolia,
  } = useWeb3();
  const { showToast } = useToast();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(0);
  const [durationValue, setDurationValue] = useState("7");
  const [durationUnit, setDurationUnit] = useState<"minutes" | "days">("days");
  const [targetAmount, setTargetAmount] = useState("0.006");
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    { title: "Pengadaan Tahap 1", amount: "0.002" },
    { title: "Distribusi Tahap 2", amount: "0.002" },
    { title: "Pelaporan & Penyaluran Akhir", amount: "0.002" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const validation = useMemo(() => {
    let targetWei = 0n;
    try {
      if (targetAmount.trim() && Number(targetAmount) > 0) {
        targetWei = parseEther(targetAmount.trim());
      }
    } catch {
      targetWei = 0n;
    }

    let allocatedWei = 0n;
    const parsedAmounts: bigint[] = [];
    let allMilestonesValid = milestones.length >= 1 && milestones.length <= 10;

    for (const m of milestones) {
      if (!m.title.trim()) allMilestonesValid = false;
      try {
        if (!m.amount.trim() || Number(m.amount) <= 0) {
          allMilestonesValid = false;
          parsedAmounts.push(0n);
        } else {
          const w = parseEther(m.amount.trim());
          allocatedWei += w;
          parsedAmounts.push(w);
        }
      } catch {
        allMilestonesValid = false;
        parsedAmounts.push(0n);
      }
    }

    const durNum = Number(durationValue);
    const durationSeconds =
      durationUnit === "minutes" ? Math.floor(durNum * 60) : Math.floor(durNum * 86400);
    const durationValid = durationSeconds >= 60 && durationSeconds <= 365 * 86400;

    const sumMatches = targetWei > 0n && allocatedWei === targetWei;
    const diffWei = targetWei - allocatedWei;

    const isValid =
      title.trim().length > 0 &&
      targetWei > 0n &&
      durationValid &&
      allMilestonesValid &&
      sumMatches;

    return {
      targetWei,
      allocatedWei,
      parsedAmounts,
      durationSeconds,
      durationValid,
      sumMatches,
      diffWei,
      isValid,
    };
  }, [durationUnit, durationValue, milestones, targetAmount, title]);

  const addMilestone = () => {
    if (milestones.length >= 10) return;
    setMilestones((prev) => [...prev, { title: "", amount: "" }]);
  };

  const removeMilestone = (idx: number) => {
    if (milestones.length <= 1) return;
    setMilestones((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateMilestone = (idx: number, field: keyof MilestoneDraft, val: string) => {
    setMilestones((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      await connectWallet();
      return;
    }
    if (!isCorrectNetwork) {
      await switchToSepolia();
      return;
    }
    if (!writeContract || !validation.isValid) return;

    setSubmitting(true);
    try {
      const mTitles = milestones.map((m) => m.title.trim());
      const tx = await writeContract.createCampaign(
        title.trim(),
        category,
        validation.targetWei,
        validation.durationSeconds,
        mTitles,
        validation.parsedAmounts
      );

      showToast({
        type: "info",
        title: "Mengirim Transaksi Kampanye",
        message: "Menunggu konfirmasi blok Sepolia...",
        txHash: tx.hash,
      });

      const receipt = await tx.wait();
      let newCampaignId: string | null = null;
      if (receipt) {
        for (const log of receipt.logs) {
          try {
            const parsed = contractInterface.parseLog({
              topics: [...log.topics],
              data: log.data,
            });
            if (parsed && parsed.name === "CampaignCreated") {
              newCampaignId = parsed.args.campaignId.toString();
              break;
            }
          } catch {
            // Ignore non-matching logs
          }
        }
      }

      showToast({
        type: "success",
        title: "Kampanye Berhasil Dibuat",
        message: "Seluruh milestone terkunci secara permanen di smart contract.",
        txHash: tx.hash,
      });

      navigate(newCampaignId !== null ? `/campaign/${newCampaignId}` : "/");
    } catch (err) {
      showToast({
        type: "error",
        title: "Gagal Membuat Kampanye",
        message: parseContractError(err, contractInterface),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Buat Kampanye & Kunci Milestone
            </h1>
            <p className="text-xs text-slate-500">
              Alokasi seluruh milestone (1–10 tahap) harus tepat sama dengan target dana
              kampanye.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Judul Kampanye Kemanusiaan
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Bantuan Medis Darurat Gaza Tahap II"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Target Dana (ETH)
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="num-mono w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Durasi (60 dtk – 365 hari)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="1"
                  required
                  value={durationValue}
                  onChange={(e) => setDurationValue(e.target.value)}
                  className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
                <select
                  value={durationUnit}
                  onChange={(e) =>
                    setDurationUnit(e.target.value as "minutes" | "days")
                  }
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="minutes">Menit</option>
                  <option value="days">Hari</option>
                </select>
              </div>
              {!validation.durationValid && (
                <p className="mt-1 text-[11px] text-rose-600">
                  Durasi harus antara 1 menit hingga 365 hari.
                </p>
              )}
            </div>
          </div>

          {/* Dynamic Milestones */}
          <div className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Daftar Milestone ({milestones.length}/10)
                </h2>
                <p className="text-xs text-slate-500">
                  Rincian penyaluran bertahap yang dikunci on-chain.
                </p>
              </div>
              <button
                type="button"
                onClick={addMilestone}
                disabled={milestones.length >= 10}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Tahap
              </button>
            </div>

            <div className="space-y-2.5">
              {milestones.map((m, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center"
                >
                  <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-600 ring-1 ring-slate-200">
                    #{idx + 1}
                  </span>
                  <input
                    type="text"
                    required
                    value={m.title}
                    onChange={(e) => updateMilestone(idx, "title", e.target.value)}
                    placeholder={`Judul milestone tahap ${idx + 1}`}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      required
                      value={m.amount}
                      onChange={(e) => updateMilestone(idx, "amount", e.target.value)}
                      placeholder="ETH"
                      className="num-mono w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeMilestone(idx)}
                      disabled={milestones.length <= 1}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      title="Hapus milestone"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Real-time Sum Validation */}
            <div
              className={`flex items-center justify-between rounded-xl border p-3.5 text-xs ${
                validation.sumMatches
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {validation.sumMatches ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                )}
                <span className="num-mono">
                  Total: {formatEthAmount(validation.allocatedWei, 6)} ETH / Target:{" "}
                  {formatEthAmount(validation.targetWei, 6)} ETH
                </span>
              </div>
              <span className="num-mono font-bold">
                {validation.sumMatches
                  ? "COCOK 100%"
                  : validation.diffWei > 0n
                  ? `Kurang ${formatEthAmount(validation.diffWei, 6)} ETH`
                  : `Lebih ${formatEthAmount(-validation.diffWei, 6)} ETH`}
              </span>
            </div>
          </div>

          {!account ? (
            <button
              type="button"
              onClick={() => void connectWallet()}
              className="w-full rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              Hubungkan MetaMask untuk Membuat Kampanye
            </button>
          ) : !isCorrectNetwork ? (
            <button
              type="button"
              onClick={() => void switchToSepolia()}
              className="w-full rounded-xl bg-amber-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-amber-700"
            >
              Pindah ke Jaringan Sepolia Terlebih Dahulu
            </button>
          ) : (
            <button
              type="submit"
              disabled={!validation.isValid || submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? "Mengunci Kampanye di Sepolia..."
                : "Terbitkan Kampanye & Kunci Milestone"}
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
