import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  ExternalLink,
  ArrowRight,
  Clock,
  Layers,
  RefreshCw,
  ShieldCheck,
  Coins,
  FolderHeart,
} from "lucide-react";
import { useAllCampaigns } from "../hooks/useCampaigns";
import { CONTRACT_ADDRESS } from "../context/Web3Context";
import {
  CATEGORIES,
  ETHERSCAN_BASE,
  formatEthAmount,
  formatRemainingTime,
  getCampaignStatusMeta,
  getCategoryMeta,
  shortenAddress,
} from "../utils/format";

export const ExplorerPage: React.FC = () => {
  const { campaigns, loading, error, reload } = useAllCampaigns();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<number | "ALL">("ALL");

  const metrics = useMemo(() => {
    const totalCampaigns = campaigns.length;
    const totalRaisedWei = campaigns.reduce((acc, c) => acc + c.totalRaised, 0n);
    return { totalCampaigns, totalRaisedWei };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      const matchesCategory =
        selectedCategory === "ALL" || c.category === selectedCategory;
      const matchesQuery =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.creator.toLowerCase().includes(q) ||
        String(c.id) === q;
      return matchesCategory && matchesQuery;
    });
  }, [campaigns, searchQuery, selectedCategory]);

  return (
    <div className="space-y-8">
      {/* Clean Light Header Panel (Anti-AI-Slop) */}
      <section className="rounded-2xl border border-slate-200 border-l-4 border-l-emerald-600 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Ethereum Sepolia · Chain ID <span className="num-mono">11155111</span>
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Pelacakan Donasi Kemanusiaan Berbasis Milestone Escrow & Quadratic Voting
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Setiap wei donasi terkunci di smart contract, dicairkan bertahap atas
              persetujuan bobot suara kuadratik donatur, serta dapat diaudit publik secara
              real-time tanpa wajib koneksi MetaMask.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/create"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              Galang Dana Baru
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/audit"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Lihat Audit On-Chain
            </Link>
          </div>
        </div>
      </section>

      {/* Metrics */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Kampanye
            </span>
            <FolderHeart className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="num-mono mt-2 text-2xl font-bold text-slate-900">
            {loading ? "..." : metrics.totalCampaigns}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tercatat permanen di AmanahTrack.sol
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total ETH Terkumpul
            </span>
            <Coins className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="num-mono mt-2 text-2xl font-bold text-slate-900">
            {loading ? "..." : `${formatEthAmount(metrics.totalRaisedWei, 5)} ETH`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Diamankan dengan Pull-over-Push Vault
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Kontrak Sepolia
            </span>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="num-mono mt-2 text-lg font-bold text-slate-900">
            {shortenAddress(CONTRACT_ADDRESS, 6)}
          </p>
          <a
            href={`${ETHERSCAN_BASE}/address/${CONTRACT_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            Buka di Sepolia Etherscan
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      {/* Search & Category Filter */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul kampanye, ID, atau alamat creator (0x...)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
              selectedCategory === "ALL"
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Semua
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                selectedCategory === cat.id
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void reload()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            title="Muat ulang data on-chain"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
        </div>
      </section>

      {/* Error / Loading / Grid */}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Gagal memuat data Sepolia: {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="h-4 w-28 rounded bg-slate-200" />
              <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
              <div className="mt-6 h-3 w-full rounded bg-slate-200" />
              <div className="mt-10 h-10 w-full rounded-xl bg-slate-200" />
            </div>
          ))}
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-800">
            Belum ada kampanye yang sesuai filter
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Ubah kata kunci pencarian atau buat kampanye kemanusiaan baru.
          </p>
        </div>
      ) : (
        <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredCampaigns.map((c) => {
            const cat = getCategoryMeta(c.category);
            const status = getCampaignStatusMeta(c.status);
            const progressPct =
              c.targetAmount > 0n
                ? Math.min(100, Number((c.totalRaised * 10000n) / c.targetAmount) / 100)
                : 0;

            const isFlagshipGaza = c.category === 0;

            return (
              <article
                key={c.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                  isFlagshipGaza
                    ? "border-emerald-300 ring-1 ring-emerald-500/20 hover:border-emerald-400"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cat.badge}`}
                      >
                        {cat.label}
                      </span>
                      {isFlagshipGaza && (
                        <span className="rounded-full border border-emerald-300 bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Flagship
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <h2 className="mt-3 line-clamp-2 text-lg font-bold text-slate-900">
                    <span className="num-mono text-slate-500">#{c.id}</span> — {c.title}
                  </h2>

                  <p className="num-mono mt-1 text-xs text-slate-500">
                    Creator: {shortenAddress(c.creator, 5)}
                  </p>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="num-mono font-semibold text-emerald-700">
                        {formatEthAmount(c.totalRaised, 5)} ETH
                      </span>
                      <span className="num-mono text-slate-500">
                        Target {formatEthAmount(c.targetAmount, 5)} ETH
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <p className="num-mono text-right text-[11px] font-semibold text-slate-500">
                      {progressPct.toFixed(1)}% terdanai
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="mb-4 flex items-center justify-between text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {formatRemainingTime(c.deadline)}
                    </span>
                    <span className="num-mono inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-slate-400" />
                      {c.releasedMilestones}/{c.milestoneCount} Milestone
                    </span>
                  </div>

                  <Link
                    to={`/campaign/${c.id}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    Lacak & Donasi
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
