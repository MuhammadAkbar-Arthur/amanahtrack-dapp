import { Interface } from "ethers";

const CUSTOM_ERROR_MESSAGES: Record<string, string> = {
  EmptyTitle: "Judul kampanye atau milestone tidak boleh kosong.",
  InvalidCategory: "Kategori kampanye tidak valid (pilih 0–3).",
  InvalidTargetAmount: "Target dana kampanye harus lebih besar dari 0 ETH.",
  InvalidDuration: "Durasi kampanye harus antara 60 detik hingga 365 hari.",
  InvalidMilestoneCount: "Jumlah milestone harus antara 1 sampai 10 tahap.",
  MilestoneArrayMismatch: "Jumlah judul dan nominal milestone tidak cocok.",
  InvalidMilestoneAmount: "Nominal setiap milestone harus lebih besar dari 0.",
  MilestoneSumMismatch: "Total alokasi seluruh milestone harus sama persis dengan target dana.",
  CampaignNotFound: "Kampanye tidak ditemukan di kontrak.",
  MilestoneNotFound: "Milestone tidak ditemukan pada kampanye ini.",
  CampaignNotActive: "Kampanye sudah tidak aktif (selesai atau gagal).",
  CampaignDeadlinePassed: "Batas waktu penggalangan dana kampanye telah berakhir.",
  ZeroDonation: "Nominal donasi harus lebih besar dari 0 ETH.",
  DonationOverflow: "Nominal donasi melebihi batas kapasitas penyimpanan kontrak.",
  UnauthorizedCreator: "Hanya pembuat kampanye (creator) yang diizinkan melakukan aksi ini.",
  TargetNotReached: "Target pendanaan kampanye belum tercapai untuk mengajukan milestone.",
  InvalidProofHash: "Hash bukti SHA-256 (proofHash) tidak boleh kosong.",
  InvalidMilestoneStatus: "Status milestone saat ini tidak mengizinkan aksi tersebut.",
  VotingClosed: "Batas waktu pemungutan suara untuk milestone ini telah berakhir.",
  NotADonor: "Hanya donatur kampanye ini yang memiliki hak suara Quadratic Voting.",
  AlreadyVoted: "Anda sudah memberikan suara pada putaran proposal milestone ini.",
  VotingNotPassed: "Kuorum atau mayoritas suara setuju Quadratic Voting belum terpenuhi.",
  VotingNotRejected: "Suara penolakan belum memenuhi syarat penolakan milestone.",
  RefundNotAvailable: "Refund belum tersedia (kampanye belum melewati tenggat atau target sudah tercapai).",
  NothingToRefund: "Tidak ada saldo donasi Anda yang dapat di-refund pada kampanye ini.",
  NoPendingWithdrawal: "Saldo brankas Pull-Vault Anda saat ini adalah 0 ETH.",
  TransferFailed: "Pengiriman ETH gagal dilakukan oleh kontrak penerima.",
  ReentrancyGuardReentrantCall: "Terdeteksi percobaan panggilan ulang (reentrancy) dan diblokir EIP-1153.",
};

function extractHexErrorData(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const e = err as Record<string, unknown>;

  const candidates = [
    e.data,
    (e.info as Record<string, unknown> | undefined)?.error &&
      ((e.info as Record<string, unknown>).error as Record<string, unknown>).data,
    (e.error as Record<string, unknown> | undefined)?.data,
    (e.cause as Record<string, unknown> | undefined)?.data,
  ];

  for (const c of candidates) {
    if (typeof c === "string" && c.startsWith("0x") && c.length >= 10) {
      return c;
    }
  }
  return null;
}

export function parseContractError(err: unknown, iface: Interface): string {
  if (!err) return "Terjadi kesalahan tidak dikenal.";

  if (typeof err === "object" && err !== null) {
    const record = err as Record<string, unknown>;
    if (record.code === "ACTION_REJECTED" || record.code === 4001) {
      return "Transaksi dibatalkan oleh pengguna di MetaMask.";
    }
    if (record.code === "INSUFFICIENT_FUNDS") {
      return "Saldo SepoliaETH Anda tidak mencukupi untuk nilai transaksi dan biaya gas.";
    }
  }

  const hexData = extractHexErrorData(err);
  if (hexData) {
    try {
      const parsed = iface.parseError(hexData);
      if (parsed && CUSTOM_ERROR_MESSAGES[parsed.name]) {
        return CUSTOM_ERROR_MESSAGES[parsed.name];
      }
      if (parsed) {
        return `Eksekusi kontrak ditolak: ${parsed.name}`;
      }
    } catch {
      // Fallback to raw message parsing below
    }
  }

  if (err instanceof Error) {
    if (err.message.includes("user rejected")) {
      return "Transaksi dibatalkan oleh pengguna di MetaMask.";
    }
    if (err.message.includes("insufficient funds")) {
      return "Saldo SepoliaETH Anda tidak mencukupi untuk transaksi dan gas.";
    }
    return err.message.length > 180 ? `${err.message.slice(0, 180)}...` : err.message;
  }

  return "Gagal memproses transaksi smart contract.";
}
