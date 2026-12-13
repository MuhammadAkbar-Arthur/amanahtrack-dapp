# Handoff Data Empiris & Referensi Paper J-COSINE (`HANDOFF_PAPER.md`)

> Dokumen ini disusun 100% berdasarkan data empiris aktual dari `docs/BLUEPRINT_AMANAHTRACK.md`, `docs/deployed-sepolia.json`, `audit/gas-report.txt`, `audit/slither-report.txt`, `contracts-hardhat/test/AmanahTrack.test.ts`, `docs/screenshots/`, serta transaksi *live* Ethereum Sepolia. Seluruh bagian yang belum tersedia ditandai secara eksplisit tanpa angka estimasi.

---

## 1. Identitas Proyek & Kontrak Sepolia Terverifikasi

| Komponen | Nilai Aktual | Keterangan / Tautan |
| :--- | :--- | :--- |
| Nama Proyek | **AmanahTrack** | DApp Pelacakan Donasi Kemanusiaan Berbasis *Milestone Escrow*, *Quadratic Voting*, & *Pull-over-Push Vault* |
| Studi Kasus Unggulan | **Bantuan Kemanusiaan Darurat Gaza - Paket Pangan & Medis** | Mendukung multi-kategori (`0`: Kemanusiaan/Gaza, `1`: Bencana Alam, `2`: Medis, `3`: Pendidikan) |
| URL Repositori GitHub | `https://github.com/MuhammadAkbar-Arthur/amanahtrack-dapp` | Branch utama: `main` ([Buka Repositori](https://github.com/MuhammadAkbar-Arthur/amanahtrack-dapp)) |
| Jaringan Target | Ethereum Sepolia Testnet | Chain ID: `11155111` (`0xaa36a7`) |
| Versi Kompiler Solidity | `0.8.26` | `optimizer: { enabled: true, runs: 200 }`, `evmVersion: "cancun"` |
| Alamat Kontrak `AmanahTrack` | `0x22E692487254C1F1C98647AFDC71F635d5E16bea` | https://sepolia.etherscan.io/address/0x22E692487254C1F1C98647AFDC71F635d5E16bea |
| Tx Hash Deployment | `0xbcb3b31ee98b25445eadd2006fd71d67caddb511d5baa705f899420297f68f80` | https://sepolia.etherscan.io/tx/0xbcb3b31ee98b25445eadd2006fd71d67caddb511d5baa705f899420297f68f80 |
| Gas Deployment Aktual (Sepolia Receipt) | `14,990,097` | Tercatat di `docs/deployed-sepolia.json` (`deployedAt: 2026-12-08T07:28:01.380Z`) |
| Status Verifikasi Source Code | `[ISI_STATUS_VERIFIKASI_ETHERSCAN]` | Sepolia Etherscan |

---

## 2. Ringkasan Arsitektur Teknis Aktual

### 2.1 Smart Contract (`contracts-hardhat/contracts/AmanahTrack.sol`)
- **Lingkungan Kompiler & Library**: Solidity `0.8.26` dengan `evmVersion: "cancun"`, Hardhat `^2.22.17`, dan OpenZeppelin Contracts v5.x (`ReentrancyGuardTransient`, `Math.sqrt`).
- **32-Byte Storage Struct Packing**:
  - `Campaign`: mengemas `address creator` (20B) + `uint8 category` (1B) + `CampaignStatus status` (1B) + `uint48 deadline` (6B) + `uint32 milestoneCount` (4B) ke dalam tepat **1 slot 32-byte**, diikuti `uint96 targetAmount` (12B) + `uint96 totalRaised` (12B) + `uint32 releasedMilestones` (4B), `uint256 totalQuadraticWeight`, serta `string title`.
  - `Milestone`: mengemas `uint96 amount` (12B) + `MilestoneStatus status` (1B) + `uint48 votingDeadline` (6B) + `uint64 proposalNonce` (8B) dalam 1 slot (27B), `uint128 votesFor` + `uint128 votesAgainst` dalam 1 slot (32B), `bytes32 proofHash` (32B), dan `string title`.
- **Pola Custom Errors Aman (`0.8.26`)**: Seluruh validasi menggunakan `if (!cond) revert CustomError();` (menghindari bug `require(cond, CustomError())` di Solidity `0.8.26`).
- **Quadratic Voting $O(1)$ (`Math.sqrt`)**: Fungsi `donate()` memperbarui `totalQuadraticWeight` dalam kompleksitas waktu konstan $O(1)$ melalui selisih bobot lama dan baru (`totalQuadraticWeight - oldWeight + newWeight` dengan `Math.sqrt(donasiWei)`), sehingga mencegah dominasi *whale*.
- **Bukti Penyaluran SHA-256 & `proposalNonce`**: `proposeMilestone()` menyimpan komitmen `bytes32 proofHash` dan menaikkan `proposalNonce` setiap putaran pengajuan ulang agar pemetaan suara `_hasVoted[campaignId][milestoneId][proposalNonce][donor]` bersih tanpa iterasi *loop*.
- **Keamanan Dana (EIP-1153 & Pull-over-Push Vault)**: `releaseMilestone()` dan `claimRefund()` hanya mengkreditkan saldo ke `pendingWithdrawals[account]`. Penarikan dilakukan melalui `withdrawFunds()` yang dilindungi `ReentrancyGuardTransient` (`TLOAD`/`TSTORE` EIP-1153) dan pola **Checks-Effects-Interactions (CEI)** ketat.

### 2.2 Antarmuka Web3 (`frontend/`)
- **Stack**: Vite + React + TypeScript + Tailwind CSS + React Router + Ethers.js v6 + Lucide React.
- **Dual Provider**: Menggunakan `JsonRpcProvider` publik (`https://ethereum-sepolia-rpc.publicnode.com` dengan fallback `https://sepolia.drpc.org` dan `https://1rpc.io/sepolia` pada modul audit) untuk akses baca publik tanpa login MetaMask, serta `BrowserProvider` + `Signer` setelah pengguna menghubungkan MetaMask.
- **Auto-Switch Sepolia & Custom Error Decoder**: Memeriksa `chainId === 11155111n` (`0xaa36a7`), mendukung perpindahan jaringan otomatis via EIP-3326 (`wallet_switchEthereumChain`) + fallback EIP-3085 (`wallet_addEthereumChain` untuk error `4902`), *listener* `accountsChanged` & `chainChanged`, serta dekode *Custom Errors* memakai `iface.parseError()`.
- **Verifikasi Integritas Lokal (Web Crypto API)**: Fungsi `computeFileSha256(file)` menghitung digest SHA-256 berkas kuitansi/foto di browser (`crypto.subtle.digest("SHA-256", buffer)`) dan mencocokkannya dengan `bytes32 proofHash` *on-chain* tanpa server eksternal.

---

## 3. Hasil Unit Test & Benchmark Konsumsi Gas (`audit/gas-report.txt`)

Pengujian otomatis (`contracts-hardhat/test/AmanahTrack.test.ts`) dijalankan pada Hardhat lokal dengan **16 dari 16 kasus uji lulus (100% passing)**.

### 3.1 Profil Konsumsi Gas `AmanahTrack.sol` (Hardhat Gas Reporter)

Sumber: `audit/gas-report.txt` (Solc `0.8.26`, Optimizer `enabled: true`, `runs: 200`, `Block limit: 60,000,000 gas`).

| Fungsi / Operasi Kontrak | Min Gas | Avg Gas | Max Gas | Jumlah Panggilan | Keterangan Teknis |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Deployment `AmanahTrack` | 2,120,233 | 2,120,233 | 2,120,233 | 1 | `3.5 %` dari *block limit* |
| `createCampaign(...)` | 172,503 | 226,778 | 276,924 | 17 | *32-byte struct packing* `Campaign` & `Milestone` |
| `donate(...)` | 45,322 | 69,783 | 78,884 | 28 | Pembaruan `totalQuadraticWeight` $O(1)$ via `Math.sqrt` |
| `proposeMilestone(...)` | 42,672 | 58,905 | 61,621 | 14 | Commit `bytes32 proofHash` + inkremen `proposalNonce` |
| `voteMilestone(...)` | 62,808 | 71,897 | 80,032 | 17 | Pemetaan berbasis `proposalNonce` (tanpa loop reset) |
| `releaseMilestone(...)` | 49,598 | 63,570 | 70,867 | 14 | Kredit ke `pendingWithdrawals` (*Pull-Vault*) |
| `rejectMilestone(...)` | 37,958 | 37,958 | 37,958 | 2 | Status ke `Rejected` untuk pengajuan ulang |
| `claimRefund(...)` | 52,751 | 55,262 | 56,932 | 5 | Nolkan donasi (CEI) → kredit *Pull-Vault* |
| `withdrawFunds()` | 30,468 | 30,468 | 30,468 | 12 | EIP-1153 `ReentrancyGuardTransient` (`TLOAD`/`TSTORE`) + CEI |

### 3.2 Perbandingan Efisiensi Gas: `AmanahTrack` vs `AmanahTrackNaive`

Sumber: Kasus Uji #16 (`AmanahTrack.test.ts`) dan `audit/gas-report.txt` dengan skenario identik 3 milestone. `AmanahTrackNaive` menggunakan struct tanpa *packing*, `string proofHash`, `ReentrancyGuard` berbasis `SSTORE`, dan `require` string.

| Operasi Uji (3 Milestone) | `AmanahTrack` (Optimized) | `AmanahTrackNaive` (Unoptimized) | Selisih Penghematan (Gas) | Persentase Penghematan |
| :--- | ---: | ---: | ---: | ---: |
| `createCampaign(...)` | 276,912 | 355,141 | 78,229 | 22.03% |
| `donate(...)` | 78,884 | 97,709 | 18,825 | 19.27% |
| `proposeMilestone(...)` | 61,609 | 200,560 | 138,951 | 69.28% |
| **Total Gabungan 3 Operasi** | **417,405** | **653,410** | **236,005** | **36.12%** |

---

## 4. Audit Statis Slither & Pemetaan SWC (`audit/slither-report.txt`)

- **Cakupan Analisis**: `contracts/AmanahTrack.sol analyzed (6 contracts with 102 detectors), 43 result(s) found` (menggunakan `solc 0.8.26`, `--evm-version cancun`).
- **Ringkasan Tingkat Keparahan**: **High = 0**, **Medium = 0**, seluruh keluaran berlabel **`INFO:Detectors`** (Informational/Low pada detektor bawaan Slither & OpenZeppelin `Math.sol` / `TransientSlot.sol`).
- **Rincian Detektor yang Tercatat di `audit/slither-report.txt`**:
  - `incorrect-exp` & `divide-before-multiply`: berasal dari pustaka standar OpenZeppelin `Math.mulDiv` dan `Math.invMod` (`^` XOR pada ekspresi Newton-Raphson serta pembagian sebelum perkalian di `Math.sol`).
  - `uninitialized-local`: variabel lokal `allocatedSum` di `AmanahTrack.createCampaign()` (otomatis bernilai `0` pada Solidity).
  - `timestamp`: penggunaan `block.timestamp` untuk perbandingan tenggat di `donate`, `voteMilestone`, `releaseMilestone`, `rejectMilestone`, `claimRefund`, serta deteksi pada `getMilestone`.
  - `assembly`: penggunaan *inline assembly* pada pustaka OpenZeppelin `Panic.sol`, `TransientSlot.sol` (`tload`/`tstore` EIP-1153), `Math.sol`, dan `SafeCast.sol`.
  - `pragma` & `solc-version`: perbedaan *pragma* `0.8.26` pada `AmanahTrack.sol` dengan `^0.8.20`/`^0.8.24` pada pustaka OpenZeppelin.
  - `low-level-calls`: penggunaan `address(msg.sender).call{value: amount}("")` pada `AmanahTrack.withdrawFunds()` (baris 430–440).
  - `too-many-digits`: konstanta heksadesimal pada OpenZeppelin `Math.log2()`.

### Pemetaan SWC (*Smart Contract Weakness Classification*) & Uji Simulasi Serangan

| Kode SWC | Nama Kerentanan | Mekanisme Mitigasi di `AmanahTrack.sol` | Status Slither | Bukti Unit Test Hardhat |
| :--- | :--- | :--- | :--- | :--- |
| **SWC-107** | *Reentrancy* | `ReentrancyGuardTransient` (EIP-1153) + pola CEI ketat pada `withdrawFunds()` | **0 High/Medium** (aman) | **Test #14 LULUS**: `ReentrancyAttacker` memanggil ulang `withdrawFunds()` di `receive()`; `reentrancyBlocked == true`, `reentrancySucceeded == false`, saldo donatur lain (`0.005 ETH`) tetap utuh |
| **SWC-113** | *DoS with Failed Call* | Pola *Pull-over-Push Vault* (`pendingWithdrawals[account]` + `withdrawFunds()`) | **0 High/Medium** (aman) | **Test #15 LULUS**: `RejectEtherReceiver` yang me-*revert* di `receive()` sebagai creator maupun donatur tidak memblokir `releaseMilestone()` maupun penarikan akun lain |
| **SWC-105** | *Unprotected Ether Withdrawal* | Hak tarik hanya milik `msg.sender` berbasis saldo `pendingWithdrawals[msg.sender]` yang dinolkan sebelum transfer | **0 Temuan** | **Test #11 LULUS**: `withdrawFunds()` memindahkan saldo milik pemanggil lalu me-*reset* `pendingWithdrawals` ke `0`; panggilan kedua *revert* `NoPendingWithdrawal` |
| **SWC-104** | *Unchecked Call Return Value* | Nilai balik `(bool ok, )` dari `.call{value: amount}("")` diperiksa dan melempar `revert TransferFailed()` bila `false` | *Info* (`low-level-calls` terkontrol) | Terverifikasi di `AmanahTrack.withdrawFunds()` (baris 436–437) |
| **SWC-101** | *Integer Overflow / Underflow* | Aritmetika terperiksa bawaan Solidity `0.8.26` + validasi `DonationOverflow()` untuk kapasitas `uint96` | **0 Temuan** | Terverifikasi pada seluruh 16 unit test Hardhat (`solc 0.8.26`) |
| **SWC-116** | *Block Values as a Proxy for Time* | Jendela durasi kampanye (`60` detik – `365 hari`) dan masa voting (`3 hari`) berskala panjang sehingga tahan manipulasi *miner* beberapa detik | *Info* (`timestamp`) | **Test #12 & #13 LULUS**: `claimRefund()` hanya aktif bila melewati `deadline` dan di bawah `targetAmount` |

---

## 5. Rekapitulasi Pengujian *Black-Box End-to-End* Live Sepolia

Seluruh transaksi *live* berikut dieksekusi terhadap kontrak `AmanahTrack` di alamat `0x22E692487254C1F1C98647AFDC71F635d5E16bea` (Chain ID `11155111`).

| ID | Skenario Uji | Aktor | Status | Tx Hash Sepolia / Bukti | Tautan Sepolia Etherscan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| E2E-00 | Deployment kontrak `AmanahTrack` | Deployer | **PASS** | `0xbcb3b31ee98b25445eadd2006fd71d67caddb511d5baa705f899420297f68f80` | [Lihat Tx](https://sepolia.etherscan.io/tx/0xbcb3b31ee98b25445eadd2006fd71d67caddb511d5baa705f899420297f68f80) |
| E2E-01 | `CampaignCreated` (Seed Kampanye Flagship Gaza) | Account 1 (Creator) | **PASS** | `0x96c4c7953c46400a8596cb5d8bf332ce163a1926f825dfeffe0d980dcc20cd87` | [Lihat Tx](https://sepolia.etherscan.io/tx/0x96c4c7953c46400a8596cb5d8bf332ce163a1926f825dfeffe0d980dcc20cd87) |
| E2E-02 | `Donated` (Donasi ke Kampanye #0 & perhitungan bobot $\sqrt{\text{donasi}}$) | Account 2 (Donor) | **PASS** | `0xef290f2dd8671cfeedc7deace6a9a7effab44a6eb5a9a96d70e1c326eb0b3f38` | [Lihat Tx](https://sepolia.etherscan.io/tx/0xef290f2dd8671cfeedc7deace6a9a7effab44a6eb5a9a96d70e1c326eb0b3f38) |
| E2E-03 | `MilestoneRejected` (Penolakan putaran #1 pasca-tenggat untuk membuka pengajuan ulang) | Publik / Donor | **PASS** | `0xc69dd5bfdf0952de706f0540ec0b35fd63df10084fbf028537e877649799648a` | [Lihat Tx](https://sepolia.etherscan.io/tx/0xc69dd5bfdf0952de706f0540ec0b35fd63df10084fbf028537e877649799648a) |
| E2E-04 | `MilestoneProposed` (Unggah `kuitansi_gaza_asli.txt` → `bytes32 proofHash` SHA-256, Milestone 0 `0.002 ETH`) | Account 1 (Creator) | **PASS** | `0x6ec1307fddfab655ca88ca4442877cf1b0e5a838db45b83defa9da34ce8114f5` | [Lihat Tx](https://sepolia.etherscan.io/tx/0x6ec1307fddfab655ca88ca4442877cf1b0e5a838db45b83defa9da34ce8114f5) |
| E2E-05 | Verifikasi SHA-256 *drag-and-drop* lokal (`kuitansi_gaza_palsu.txt` ditolak vs `kuitansi_gaza_asli.txt` cocok) | Account 2 (Donor) | **PASS** | `Off-chain Web Crypto API` | `05a_sha256_palsu.png` & `05b_sha256_asli.png` |
| E2E-06 | `Voted` (Quadratic Voting Setuju pada Milestone 0) | Account 2 (Donor) | **PASS** | `0x2a436ee76bba74aad04e7556493e5516e8c07709170f6f4b0fdfd67f7ef2514b` | [Lihat Tx](https://sepolia.etherscan.io/tx/0x2a436ee76bba74aad04e7556493e5516e8c07709170f6f4b0fdfd67f7ef2514b) |
| E2E-07 | `MilestoneReleased` (Pencairan Milestone 0 ke `pendingWithdrawals` Pull-Vault) | Account 2 | **PASS** | `0x9c8b3111027b02535935f9e35cd6e79c5ce75422270253f8284be151c4dacc8f` | [Lihat Tx](https://sepolia.etherscan.io/tx/0x9c8b3111027b02535935f9e35cd6e79c5ce75422270253f8284be151c4dacc8f) |
| E2E-08 | `FundsWithdrawn` (Penarikan `0.002 ETH` dari Pull-Vault ke dompet Creator) | Account 1 (Creator) | **PASS** | `0x4f2173b2740bd9b15590cfd55b253d7990257dc7b2187e6edf2f4b18ed67c31d` | [Lihat Tx](https://sepolia.etherscan.io/tx/0x4f2173b2740bd9b15590cfd55b253d7990257dc7b2187e6edf2f4b18ed67c31d) |
| E2E-09 | Tampilan publik `/` tanpa login MetaMask, *auto-switch* EIP-3326, & `/audit` | Publik / Wallet | **PASS** | `Read-Only Sepolia RPC` | `01_explorer_publik.png`, `02_proteksi_jaringan.png`, `07_audit_trail.png` |

---

## 6. Inventaris Berkas Screenshot (`docs/screenshots/`)

Seluruh tangkapan layar aktual berikut tersedia di direktori `docs/screenshots/` sebagai bukti visual Paper J-COSINE:

| Nomor Gambar | Nama Berkas Aktual | Rute Halaman | Saran Keterangan Gambar (*Caption*) untuk Paper J-COSINE |
| :--- | :--- | :--- | :--- |
| **Fig. 1** | `docs/screenshots/01_explorer_publik.png` | `/` | Halaman *Public Explorer* AmanahTrack yang menampilkan kampanye *flagship* Gaza secara *read-only* tanpa login MetaMask. |
| **Fig. 2** | `docs/screenshots/02_proteksi_jaringan.png` | Navbar (MetaMask) | Mekanisme proteksi jaringan dan tombol *auto-switch* ke Ethereum Sepolia (`Chain ID 11155111` / EIP-3326). |
| **Fig. 3a** | `docs/screenshots/03_donasi_quadratic1.png` | MetaMask (`/campaign/0`) | Konfirmasi transaksi MetaMask pada donasi tahap pertama sebesar `0,003 SepoliaETH` (`0x626b6...548d7`) menuju kontrak *escrow* AmanahTrack. |
| **Fig. 3b** | `docs/screenshots/03_donasi_quadratic2.png` | MetaMask (`/campaign/0`) | Konfirmasi transaksi MetaMask pada donasi lanjutan sebesar `0,001 SepoliaETH` (`0xbe76c...bfb4f`) untuk memverifikasi pembaruan bobot $O(1)$. |
| **Fig. 4** | `docs/screenshots/04_propose_milestone.png` | MetaMask (`/dashboard`) | Konfirmasi interaksi kontrak MetaMask saat *Creator* mengajukan proposal pencairan milestone putaran pertama (`0xac9d3...d3b56`). |
| **Fig. 5a** | `docs/screenshots/05a_sha256_palsu.png` | `/campaign/0` | Verifikator integritas kuitansi lokal mendeteksi ketidakcocokan hash (`TIDAK COCOK / TERUBAH`) saat diuji dengan berkas `kuitansi_gaza_palsu.txt`. |
| **Fig. 5b** | `docs/screenshots/05b_sha256_asli.png` | `/campaign/0` | Verifikator integritas kuitansi lokal mengonfirmasi kesesuaian hash (`COCOK / ASLI`) saat diuji dengan berkas `kuitansi_gaza_asli.txt.txt`. |
| **Fig. 5c** | `docs/screenshots/05c_quadratic_voting_release.png` | `/campaign/0` | Eksekusi *Quadratic Voting* setuju oleh donatur serta pencairan milestone ke saldo *Pull-Vault*. |
| **Fig. 6** | `docs/screenshots/06_pull_vault.png` | `/dashboard` | Panel brankas *Pull-over-Push Vault* (`pendingWithdrawals`) dan penarikan dana `withdrawFunds()` oleh *Creator*. |
| **Fig. 7** | `docs/screenshots/07_audit_trail.png` | `/audit` | Halaman *On-Chain Audit Trail* yang menampilkan riwayat peristiwa kontrak secara kronologis beserta tautan verifikasi Sepolia Etherscan. |

---

## 7. Daftar 10–12 Referensi Primer Gaya IEEE (Siap Verifikasi Akhir Penulisan)

1. `[1]` V. Buterin, "A Next-Generation Smart Contract and Decentralized Application Platform," *Ethereum White Paper*, 2014. [Daring]. Tersedia: https://ethereum.org/en/whitepaper/
2. `[2]` G. Wood, "Ethereum: A Secure Decentralised Generalised Transaction Ledger," *Ethereum Project Yellow Paper*, 2014.
3. `[3]` V. Buterin, Z. Hitzig, dan E. G. Weyl, "A Flexible Design for Funding Public Goods," *Management Science*, vol. 65, no. 11, hlm. 5171–5187, Nov. 2019.
4. `[4]` N. Atzei, M. Bartoletti, dan T. Cimoli, "A Survey of Attacks on Ethereum Smart Contracts (SoK)," dalam *Proc. Principles of Security and Trust (POST)*, 2017, hlm. 164–186.
5. `[5]` Smart Contract Weakness Classification (SWC Registry), "SWC-107 (Reentrancy) & SWC-113 (DoS with Failed Call)." [Daring]. Tersedia: https://swcregistry.io/
6. `[6]` OpenZeppelin, "OpenZeppelin Contracts v5.x Documentation (`ReentrancyGuardTransient`, `Math.sqrt`)." [Daring]. Tersedia: https://docs.openzeppelin.com/contracts/5.x/
7. `[7]` A. Akhunov dan M. Salem, "EIP-1153: Transient Storage Opcodes," *Ethereum Improvement Proposals*, 2022. [Daring]. Tersedia: https://eips.ethereum.org/EIPS/eip-1153
8. `[8]` W3C, "Web Cryptography API (SHA-256 Digest)," *W3C Recommendation*, 2017. [Daring]. Tersedia: https://www.w3.org/TR/WebCryptoAPI/
9. `[9]` J. Feist, G. Grieco, dan A. Groce, "Slither: A Static Analysis Framework for Smart Contracts," dalam *Proc. IEEE/ACM 2nd Int. Workshop on Emerging Trends in Software Engineering for Blockchain (WETSEB)*, 2019, hlm. 8–15.
10. `[10]` E. Marks dkk., "EIP-3326: Wallet Switch Ethereum Chain RPC Method (`wallet_switchEthereumChain`)," *Ethereum Improvement Proposals*, 2021. [Daring]. Tersedia: https://eips.ethereum.org/EIPS/eip-3326
