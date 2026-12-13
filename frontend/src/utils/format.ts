import { formatEther } from "ethers";
import { CampaignStatus, MilestoneStatus } from "../types/amanah";

export const SEPOLIA_CHAIN_ID = 11155111n;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";
export const SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";
export const SEPOLIA_AUDIT_RPC_URLS = [
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://sepolia.drpc.org",
  "https://1rpc.io/sepolia",
] as const;
export const ETHERSCAN_BASE = "https://sepolia.etherscan.io";

export const CATEGORIES = [
  { id: 0, label: "Kemanusiaan / Gaza", badge: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  { id: 1, label: "Bencana Alam", badge: "bg-amber-100 text-amber-800 border-amber-200" },
  { id: 2, label: "Medis", badge: "bg-sky-100 text-sky-800 border-sky-200" },
  { id: 3, label: "Pendidikan", badge: "bg-indigo-100 text-indigo-800 border-indigo-200" },
] as const;

export function getCategoryMeta(category: number) {
  return CATEGORIES[category] ?? { id: category, label: "Lainnya", badge: "bg-slate-100 text-slate-700 border-slate-200" };
}

export function getCampaignStatusMeta(status: CampaignStatus) {
  switch (status) {
    case CampaignStatus.Active:
      return { label: "Aktif", className: "bg-emerald-100 text-emerald-800 border-emerald-200" };
    case CampaignStatus.Completed:
      return { label: "Selesai", className: "bg-teal-100 text-teal-800 border-teal-200" };
    case CampaignStatus.Failed:
      return { label: "Gagal / Refund", className: "bg-rose-100 text-rose-800 border-rose-200" };
    default:
      return { label: "Tidak Diketahui", className: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}

export function getMilestoneStatusMeta(status: MilestoneStatus) {
  switch (status) {
    case MilestoneStatus.Pending:
      return { label: "Menunggu Bukti", className: "bg-slate-100 text-slate-700 border-slate-200" };
    case MilestoneStatus.Proposed:
      return { label: "Sedang Voting", className: "bg-amber-100 text-amber-800 border-amber-200" };
    case MilestoneStatus.Released:
      return { label: "Cair ke Vault", className: "bg-emerald-100 text-emerald-800 border-emerald-200" };
    case MilestoneStatus.Rejected:
      return { label: "Ditolak", className: "bg-rose-100 text-rose-800 border-rose-200" };
    default:
      return { label: "Tidak Diketahui", className: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address) return "";
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

export function shortenHash(hash: string, chars = 8): string {
  if (!hash) return "";
  return `${hash.slice(0, chars + 2)}...${hash.slice(-chars)}`;
}

export function formatEthAmount(wei: bigint, maxDecimals = 5): string {
  const full = formatEther(wei);
  const [intPart, decPart] = full.split(".");
  if (!decPart) return intPart;
  const trimmed = decPart.slice(0, maxDecimals).replace(/0+$/, "");
  return trimmed ? `${intPart}.${trimmed}` : intPart;
}

export function formatRemainingTime(deadlineSeconds: number): string {
  const now = Math.floor(Date.now() / 1000);
  const diff = deadlineSeconds - now;
  if (diff <= 0) return "Berakhir";
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  if (days > 0) return `${days} hari ${hours} jam`;
  if (hours > 0) return `${hours} jam ${mins} mnt`;
  return `${Math.max(1, mins)} menit`;
}

export function formatDateTime(unixSeconds: number): string {
  if (!unixSeconds) return "-";
  return new Date(unixSeconds * 1000).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function bigIntSqrt(value: bigint): bigint {
  if (value <= 0n) return 0n;
  if (value < 2n) return value;
  let x0 = value / 2n;
  let x1 = (x0 + value / x0) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) / 2n;
  }
  return x0;
}
