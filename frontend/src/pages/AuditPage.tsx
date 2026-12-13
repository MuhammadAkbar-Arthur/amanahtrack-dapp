import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Contract, JsonRpcProvider } from "ethers";
import { ExternalLink, RefreshCw, FileSearch, Loader2, Info } from "lucide-react";
import {
  CONTRACT_ABI,
  CONTRACT_ADDRESS,
  DEPLOY_TX_HASH,
  useWeb3,
} from "../context/Web3Context";
import { AuditEventItem, AuditEventType } from "../types/amanah";
import {
  ETHERSCAN_BASE,
  SEPOLIA_AUDIT_RPC_URLS,
  formatEthAmount,
  shortenAddress,
} from "../utils/format";

type BlockRangeMode = "since_deploy" | "last_2000" | "last_5000";

const RANGE_OPTIONS: Array<{ key: BlockRangeMode; label: string }> = [
  { key: "since_deploy", label: "Sejak Deploy" },
  { key: "last_2000", label: "2.000 Blok Terakhir" },
  { key: "last_5000", label: "5.000 Blok Terakhir" },
];

const EVENT_FILTERS: Array<{ key: "ALL" | AuditEventType; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "CampaignCreated", label: "CampaignCreated" },
  { key: "Donated", label: "Donated" },
  { key: "MilestoneProposed", label: "MilestoneProposed" },
  { key: "Voted", label: "Voted" },
  { key: "MilestoneReleased", label: "MilestoneReleased" },
  { key: "FundsWithdrawn", label: "FundsWithdrawn" },
  { key: "RefundClaimed", label: "RefundClaimed" },
];

const EVENT_BADGE_STYLES: Record<AuditEventType, string> = {
  CampaignCreated: "bg-indigo-100 text-indigo-800 border-indigo-200",
  Donated: "bg-emerald-100 text-emerald-800 border-emerald-200",
  MilestoneProposed: "bg-amber-100 text-amber-800 border-amber-200",
  Voted: "bg-sky-100 text-sky-800 border-sky-200",
  MilestoneReleased: "bg-teal-100 text-teal-800 border-teal-200",
  MilestoneRejected: "bg-rose-100 text-rose-800 border-rose-200",
  CampaignCompleted: "bg-emerald-100 text-emerald-900 border-emerald-300",
  CampaignFailed: "bg-rose-100 text-rose-800 border-rose-200",
  RefundClaimed: "bg-orange-100 text-orange-800 border-orange-200",
  FundsWithdrawn: "bg-slate-200 text-slate-800 border-slate-300",
};

const CHUNK_SIZE = 2000;

function isPrunedOrRangeError(err: unknown): boolean {
  const text =
    err instanceof Error
      ? err.message.toLowerCase()
      : JSON.stringify(err ?? "").toLowerCase();
  return (
    text.includes("4444") ||
    text.includes("pruned") ||
    text.includes("unavailable") ||
    text.includes("block range") ||
    text.includes("more than") ||
    text.includes("exceed")
  );
}

export const AuditPage: React.FC = () => {
  const { readProvider, contractInterface } = useWeb3();

  const [events, setEvents] = useState<AuditEventItem[]>([]);
  const [filterType, setFilterType] = useState<"ALL" | AuditEventType>("ALL");
  const [rangeMode, setRangeMode] = useState<BlockRangeMode>("since_deploy");
  const [blockRangeText, setBlockRangeText] = useState<string>("");
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cachedDeployBlockRef = useRef<number | null>(null);

  const auditClients = useMemo(() => {
    return SEPOLIA_AUDIT_RPC_URLS.map((url, idx) => {
      const provider =
        idx === 0
          ? readProvider
          : new JsonRpcProvider(url, 11155111, { staticNetwork: true });
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
      return { url, provider, contract };
    });
  }, [readProvider]);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setScanNotice(null);

    try {
      // 1. Ambil latestBlock dengan fallback RPC
      let latestBlock: number | null = null;
      let activeRpcIdx = 0;

      for (let i = 0; i < auditClients.length; i++) {
        try {
          latestBlock = await auditClients[i].provider.getBlockNumber();
          activeRpcIdx = i;
          break;
        } catch {
          // Try next RPC
        }
      }

      if (latestBlock === null) {
        throw new Error("Seluruh RPC publik Sepolia gagal merespons nomor blok terbaru.");
      }

      // 2. Deteksi blok deploy dari deployTxHash (sekali & di-cache)
      let deployBlock = cachedDeployBlockRef.current;
      if (rangeMode === "since_deploy" && deployBlock === null && DEPLOY_TX_HASH) {
        for (let i = 0; i < auditClients.length; i++) {
          const client = auditClients[(activeRpcIdx + i) % auditClients.length];
          try {
            const receipt = await client.provider.getTransactionReceipt(DEPLOY_TX_HASH);
            if (receipt && receipt.blockNumber > 0) {
              deployBlock = receipt.blockNumber;
              cachedDeployBlockRef.current = deployBlock;
              break;
            }
          } catch {
            // Try next RPC
          }
        }
      }

      let startBlock = 0;
      let usingDeployFallback = false;
      if (rangeMode === "since_deploy") {
        if (deployBlock !== null) {
          startBlock = Math.min(deployBlock, latestBlock);
        } else {
          startBlock = Math.max(0, latestBlock - 5000);
          usingDeployFallback = true;
        }
      } else if (rangeMode === "last_2000") {
        startBlock = Math.max(0, latestBlock - 2000);
      } else {
        startBlock = Math.max(0, latestBlock - 5000);
      }

      // 3. Susun chunk <= 2000 blok dari TERBARU mundur ke TERLAMA
      const chunks: Array<[number, number]> = [];
      let cursorTo = latestBlock;
      while (cursorTo >= startBlock) {
        const cursorFrom = Math.max(startBlock, cursorTo - (CHUNK_SIZE - 1));
        chunks.push([cursorFrom, cursorTo]);
        cursorTo = cursorFrom - 1;
      }

      const items: AuditEventItem[] = [];
      const seenIds = new Set<string>();
      let lowestScannedBlock = latestBlock;
      let stoppedDueToPruned = false;
      let lastChunkError: unknown = null;

      for (const [from, to] of chunks) {
        let chunkLogs: Awaited<ReturnType<Contract["queryFilter"]>> | null = null;

        for (let attempt = 0; attempt < auditClients.length; attempt++) {
          const idx = (activeRpcIdx + attempt) % auditClients.length;
          try {
            chunkLogs = await auditClients[idx].contract.queryFilter("*", from, to);
            activeRpcIdx = idx;
            break;
          } catch (err) {
            lastChunkError = err;
          }
        }

        if (chunkLogs === null) {
          if (items.length > 0 || isPrunedOrRangeError(lastChunkError) || from < latestBlock) {
            stoppedDueToPruned = true;
            break;
          }
          throw lastChunkError instanceof Error
            ? lastChunkError
            : new Error("Gagal membaca log kontrak dari seluruh RPC Sepolia.");
        }

        lowestScannedBlock = Math.min(lowestScannedBlock, from);

        for (const log of chunkLogs) {
          const eventId = `${log.transactionHash}-${log.index}`;
          if (seenIds.has(eventId)) continue;
          seenIds.add(eventId);

          try {
            const parsed = contractInterface.parseLog({
              topics: [...log.topics],
              data: log.data,
            });
            if (!parsed) continue;

            const name = parsed.name as AuditEventType;
            let summary = "";
            let actor = "";

            switch (name) {
              case "CampaignCreated":
                actor = parsed.args.creator;
                summary = `Kampanye #${parsed.args.campaignId} "${parsed.args.title}" dibuat (Target ${formatEthAmount(BigInt(parsed.args.targetAmount), 5)} ETH, ${parsed.args.milestoneCount} milestone)`;
                break;
              case "Donated":
                actor = parsed.args.donor;
                summary = `Donasi ${formatEthAmount(BigInt(parsed.args.amount), 6)} ETH ke Kampanye #${parsed.args.campaignId} (Bobot baru: ${parsed.args.newWeight})`;
                break;
              case "MilestoneProposed":
                summary = `Milestone #${Number(parsed.args.milestoneId) + 1} Kampanye #${parsed.args.campaignId} diajukan (Putaran #${parsed.args.proposalNonce}, hash ${String(parsed.args.proofHash).slice(0, 14)}...)`;
                break;
              case "Voted":
                actor = parsed.args.donor;
                summary = `Vote ${parsed.args.support ? "SETUJU" : "TOLAK"} pada Kampanye #${parsed.args.campaignId} Milestone #${Number(parsed.args.milestoneId) + 1} (Bobot: ${parsed.args.weight})`;
                break;
              case "MilestoneReleased":
                actor = parsed.args.creator;
                summary = `Milestone #${Number(parsed.args.milestoneId) + 1} Kampanye #${parsed.args.campaignId} cair ke Vault (${formatEthAmount(BigInt(parsed.args.amount), 6)} ETH)`;
                break;
              case "MilestoneRejected":
                summary = `Milestone #${Number(parsed.args.milestoneId) + 1} Kampanye #${parsed.args.campaignId} ditolak pada Putaran #${parsed.args.proposalNonce}`;
                break;
              case "CampaignCompleted":
                summary = `Kampanye #${parsed.args.campaignId} selesai (seluruh milestone dicairkan)`;
                break;
              case "CampaignFailed":
                summary = `Kampanye #${parsed.args.campaignId} melewati tenggat di bawah target (status Refund)`;
                break;
              case "RefundClaimed":
                actor = parsed.args.donor;
                summary = `Refund ${formatEthAmount(BigInt(parsed.args.amount), 6)} ETH dikreditkan ke Vault dari Kampanye #${parsed.args.campaignId}`;
                break;
              case "FundsWithdrawn":
                actor = parsed.args.account;
                summary = `Penarikan Pull-Vault sebesar ${formatEthAmount(BigInt(parsed.args.amount), 6)} ETH`;
                break;
            }

            items.push({
              id: eventId,
              eventType: name,
              blockNumber: log.blockNumber,
              logIndex: log.index,
              txHash: log.transactionHash,
              summary,
              actor,
            });
          } catch {
            // Skip logs not matching AmanahTrack ABI
          }
        }
      }

      items.sort((a, b) =>
        b.blockNumber !== a.blockNumber
          ? b.blockNumber - a.blockNumber
          : b.logIndex - a.logIndex
      );
      setEvents(items);

      const prefix =
        rangeMode === "since_deploy" && deployBlock !== null && !stoppedDueToPruned
          ? "Sejak Blok Deploy "
          : "";
      setBlockRangeText(
        `${prefix}#${lowestScannedBlock.toLocaleString()} – #${latestBlock.toLocaleString()}`
      );

      if (stoppedDueToPruned) {
        setScanNotice(
          `Riwayat blok lebih lama dari #${lowestScannedBlock.toLocaleString()} dipangkas oleh RPC publik (pruned history). Menampilkan seluruh log terbaru yang tersedia.`
        );
      } else if (usingDeployFallback) {
        setScanNotice(
          "Blok deploy tidak dapat dideteksi dari RPC saat ini; memindai 5.000 blok terbaru sebagai fallback aman."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil event logs dari Sepolia RPC."
      );
    } finally {
      setLoading(false);
    }
  }, [auditClients, contractInterface, rangeMode]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  const filteredEvents = useMemo(() => {
    if (filterType === "ALL") return events;
    return events.filter((e) => e.eventType === filterType);
  }, [events, filterType]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <FileSearch className="h-5 w-5 text-emerald-600" />
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              On-Chain Audit Trail (Sepolia)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Log peristiwa immutable dari smart contract pada rentang blok{" "}
            <span className="num-mono font-semibold text-slate-700">
              {blockRangeText || "..."}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={loading}
                onClick={() => setRangeMode(opt.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  rangeMode === opt.key
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-white hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAuditLogs()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang Log
          </button>
        </div>
      </section>

      {scanNotice && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{scanNotice}</span>
        </div>
      )}

      {/* Filter Pills */}
      <section className="flex flex-wrap gap-2">
        {EVENT_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilterType(f.key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              filterType === f.key
                ? "bg-emerald-600 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Chronological Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
            Memindai event logs dari Ethereum Sepolia (potongan 2.000 blok)...
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Tidak ada transaksi event pada rentang blok atau filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Jenis Event</th>
                  <th className="px-4 py-3.5">Ringkasan Aktivitas</th>
                  <th className="px-4 py-3.5">Aktor</th>
                  <th className="px-4 py-3.5">Blok</th>
                  <th className="px-4 py-3.5 text-right">Bukti Tx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          EVENT_BADGE_STYLES[ev.eventType]
                        }`}
                      >
                        {ev.eventType}
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-3.5 text-slate-800">{ev.summary}</td>
                    <td className="num-mono whitespace-nowrap px-4 py-3.5 text-slate-600">
                      {ev.actor ? shortenAddress(ev.actor, 4) : "-"}
                    </td>
                    <td className="num-mono whitespace-nowrap px-4 py-3.5 text-slate-600">
                      #{ev.blockNumber}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <a
                        href={`${ETHERSCAN_BASE}/tx/${ev.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="num-mono inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                      >
                        {ev.txHash.slice(0, 10)}...
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
