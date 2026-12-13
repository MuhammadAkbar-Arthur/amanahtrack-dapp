# Templat Handoff Data Empiris & Paper J-COSINE (`HANDOFF_PAPER_TEMPLATE.md`)

> [!CAUTION]
> Dokumen ini **HANYA boleh diisi menggunakan data empiris aktual** hasil eksekusi kode, pengujian Hardhat, deployment Sepolia, output Slither, dan tangkapan layar aplikasi AmanahTrack. Dilarang mengisi angka estimasi atau data karangan (lihat `CLAUDE.md`).

---

## (a) Identitas Repositori GitHub & Alamat Kontrak Sepolia Terverifikasi

| Komponen | Nilai Aktual | Keterangan / Tautan |
| :--- | :--- | :--- |
| URL Repositori GitHub | `[ISI_URL_REPO_GITHUB]` | Branch utama: `[main]` |
| Commit Hash Terakhir | `[ISI_COMMIT_HASH]` | Hash commit rilis uji |
| Jaringan Target | Ethereum Sepolia Testnet | Chain ID: `11155111` (`0xaa36a7`) |
| Versi Kompiler Solidity | `0.8.26` | Optimizer: `true, runs: 200`, `evmVersion: "cancun"` |
| Alamat Kontrak `AmanahTrack` | `[0x...]` | `[https://sepolia.etherscan.io/address/0x...]` |
| Tx Hash Deployment | `[0x...]` | `[https://sepolia.etherscan.io/tx/0x...]` |
| Status Verifikasi Source Code | `[Verified / Pending]` | Sepolia Etherscan Sourcify/Etherscan |

---

## (b) Rekapitulasi 12–15 Kasus Uji *Black-Box* & *Transaction Hash*

| ID | Skenario Uji | Aktor | Input / Kondisi Uji | Hasil yang Diharapkan | Hasil Aktual | Status | Tx Hash (Sepolia / Local) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-01 | Buat kampanye baru + milestone | Creator | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-02 | Validasi input tidak sah (*Custom Error*) | Creator | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[N/A - Revert]` |
| TC-03 | Donasi pada kampanye aktif (`0.001–0.005 ETH`) | Donor 1 | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-04 | Perhitungan *Quadratic Voting* (`Math.sqrt`) | Donor 1 vs Whale | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-05 | Tolak *double voting* pada milestone sama | Donor 1 | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[N/A - Revert]` |
| TC-06 | Tolak voting oleh akun non-donatur | Non-Donor | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[N/A - Revert]` |
| TC-07 | Unggah bukti penyaluran (`bytes32 proofHash`) | Creator | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-08 | Persetujuan milestone & kredit ke Pull-Vault | Voter / System | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-09 | Penarikan dana melalui `withdrawFunds()` | Creator | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-10 | Verifikasi SHA-256 kuitansi *drag-and-drop* di UI | Public User | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[Off-chain Check]` |
| TC-11 | Kampanye kedaluwarsa/gagal & klaim *refund* | Donor 2 | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[0x...]` |
| TC-12 | Simulasi serangan **Reentrancy** pada Vault | Attacker Contract | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[N/A - Blocked]` |
| TC-13 | Simulasi serangan **DoS (SWC-113)** penerima ETH | Malicious Receiver | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[N/A - Isolated]` |
| TC-14 | *Public Explorer* `/` tanpa koneksi MetaMask | Public Guest | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[Read-Only RPC]` |
| TC-15 | *Auto-switch* jaringan Sepolia (`0xaa36a7`) | Wallet User | `[...]` | `[...]` | `[...]` | `[PASS/FAIL]` | `[EIP-3326]` |

---

## (c) *Benchmark* Konsumsi Gas (*Hardhat Gas Reporter* vs Sepolia Etherscan)

### 1. Profil Konsumsi Gas `AmanahTrack` (Sumber: `audit/gas-report.txt`)

| Fungsi / Operasi Kontrak | Hardhat Gas Reporter (Min) | Hardhat Gas Reporter (Avg) | Hardhat Gas Reporter (Max) | Gas Aktual Sepolia Etherscan | Tx Hash Sepolia | Catatan Efisiensi |
| :--- | ---: | ---: | ---: | :--- | :--- | :--- |
| Deployment `AmanahTrack` | 2,120,233 | 2,120,233 | 2,120,233 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | `3.5 %` dari *block limit* |
| `createCampaign(...)` | 172,503 | 226,778 | 276,924 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | *32-byte struct packing* `Campaign` & `Milestone` |
| `donate(...)` | 45,322 | 69,783 | 78,884 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | Pembaruan `totalQuadraticWeight` $O(1)$ via `Math.sqrt` |
| `proposeMilestone(...)` | 42,672 | 58,905 | 61,621 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | Commit `bytes32 proofHash` + inkremen `proposalNonce` |
| `voteMilestone(...)` | 62,808 | 71,897 | 80,032 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | Pemetaan berbasis `proposalNonce` (tanpa loop reset) |
| `releaseMilestone(...)` | 49,598 | 63,570 | 70,867 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | Kredit *Pull-Vault* tanpa transfer ETH langsung |
| `rejectMilestone(...)` | 37,958 | 37,958 | 37,958 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | Ubah status ke `Rejected` untuk pengajuan ulang |
| `claimRefund(...)` | 52,751 | 55,262 | 56,932 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | Nolkan saldo donatur (CEI) -> kredit *Pull-Vault* |
| `withdrawFunds()` | 30,468 | 30,468 | 30,468 | `[ISI_GAS_SEPOLIA]` | `[0x...]` | EIP-1153 `ReentrancyGuardTransient` (`TLOAD`/`TSTORE`) + CEI |

### 2. Perbandingan Efisiensi Gas: `AmanahTrack` vs `AmanahTrackNaive` (`audit/gas-report.txt`)

| Fungsi Uji (Skenario Identik 3 Milestone) | `AmanahTrack` (Optimized) | `AmanahTrackNaive` (Unpacked + `string` + `SSTORE` Guard) | Penghematan Gas | Persentase Penghematan |
| :--- | ---: | ---: | ---: | ---: |
| `createCampaign(...)` | 276,912 | 355,141 | 78,229 | 22.03% |
| `donate(...)` | 78,884 | 97,709 | 18,825 | 19.27% |
| `proposeMilestone(...)` | 61,609 | 200,560 | 138,951 | 69.28% |

---

## (d) Audit Statis Slither & Pemetaan SWC (*Smart Contract Weakness Classification*)

- **Versi Slither**: `[ISI_VERSI_SLITHER]`
- **Lokasi Berkas Log Lengkap**: `audit/[nama_file_log_slither]`
- **Ringkasan Temuan**: High = `[0]`, Medium = `[0]`, Low = `[...]`, Informational = `[...]`

| Kode SWC / Kategori | Nama Kerentanan | Mekanisme Mitigasi di `AmanahTrack.sol` | Status Pemeriksaan Slither | Bukti Pengujian / Referensi Kode |
| :--- | :--- | :--- | :--- | :--- |
| SWC-107 | Reentrancy | EIP-1153 `ReentrancyGuardTransient` + pola CEI | `[0 Temuan / Aman]` | `[Baris kode & TC-12]` |
| SWC-113 | DoS with Failed Call | Pola *Pull-over-Push Vault* (`withdrawFunds()`) | `[0 Temuan / Aman]` | `[Baris kode & TC-13]` |
| SWC-101 | Integer Overflow / Underflow | Solidity `0.8.26` *built-in checked arithmetic* | `[0 Temuan / Aman]` | `[Versi compiler]` |
| SWC-105 / SWC-106 | Unprotected Ether Withdrawal / Selfdestruct | Validasi kepemilikan saldo `pendingWithdrawals` & hak akses | `[0 Temuan / Aman]` | `[Baris kode]` |
| SWC-114 | Transaction Order Dependence | *Quadratic Voting* berbasis saldo donasi & tenggat waktu | `[Catatan / Aman]` | `[Baris kode & TC-04]` |

---

## (e) Daftar *Screenshot* 5 Halaman UI

| No | Rute Halaman | Nama Modul UI | Nama Berkas Gambar | Deskripsi Konten yang Ditampilkan |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `/` | Public Explorer | `[audit/screenshots/01-public-explorer.png]` | Daftar kampanye kemanusiaan (termasuk Gaza/Palestina) terbaca publik tanpa login MetaMask |
| 2 | `/campaign/:id` | Campaign & Fund Tracker | `[audit/screenshots/02-campaign-tracker.png]` | Timeline dana, form donasi, *Quadratic Voting*, dan *drag-and-drop* verifikasi SHA-256 kuitansi |
| 3 | `/create` | Create Campaign & Milestone | `[audit/screenshots/03-create-campaign.png]` | Formulir pembuatan kampanye multi-milestone |
| 4 | `/dashboard` | Disbursement, Refund, & Pull-Vault | `[audit/screenshots/04-dashboard-vault.png]` | Panel pencairan milestone, refund, dan tombol `withdrawFunds()` |
| 5 | `/audit` | On-Chain Audit Trail | `[audit/screenshots/05-audit-trail.png]` | Log transaksi *on-chain* beserta tautan langsung ke Sepolia Etherscan |

---

## (f) Daftar 10–12 Referensi Primer Gaya IEEE

> Isi daftar berikut dengan referensi primer terverifikasi (jurnal/prosiding/standar EIP/dokumentasi resmi) sesuai gaya sitasi **IEEE** sebelum penulisan akhir Paper J-COSINE.

1. `[1]` V. Buterin, "A Next-Generation Smart Contract and Decentralized Application Platform," *Ethereum White Paper*, 2014. [Daring]. Tersedia: https://ethereum.org/en/whitepaper/
2. `[2]` G. Wood, "Ethereum: A Secure Decentralised Generalised Transaction Ledger," *Ethereum Project Yellow Paper*, `[Tahun]`.
3. `[3]` V. Buterin, Z. Hitzig, dan E. G. Weyl, "A Flexible Design for Funding Public Goods," *Management Science*, `[Vol, No, Hal, Tahun]`. (Referensi primer *Quadratic Funding / Quadratic Voting*).
4. `[4]` A. Moody dkk., "EIP-1153: Transient Storage Opcodes," *Ethereum Improvement Proposals*, `[Tahun]`. [Daring]. Tersedia: https://eips.ethereum.org/EIPS/eip-1153
5. `[5]` E. Marks dkk., "EIP-3326: Wallet Switch Ethereum Chain RPC Method (`wallet_switchEthereumChain`)," *Ethereum Improvement Proposals*, `[Tahun]`. [Daring]. Tersedia: https://eips.ethereum.org/EIPS/eip-3326
6. `[6]` J. Feist, G. Grieco, dan A. Groce, "Slither: A Static Analysis Framework for Smart Contracts," dalam *Proc. IEEE/ACM 2nd Int. Workshop on Emerging Trends in Software Engineering for Blockchain (WETSEB)*, 2019, hlm. 8–15.
7. `[7]` N. Atzei, M. Bartoletti, dan T. Cimoli, "A Survey of Attacks on Ethereum Smart Contracts (SoK)," dalam *Proc. Principles of Security and Trust (POST)*, 2017, hlm. 164–186.
8. `[8]` Smart Contract Weakness Classification (SWC Registry), "SWC-107 (Reentrancy) & SWC-113 (DoS with Failed Call)," `[Tahun]`. [Daring]. Tersedia: https://swcregistry.io/
9. `[9]` `[Penulis]`, `"[Judul Artikel Jurnal/Konferensi tentang Transparansi Donasi / Filantropi Berbasis Blockchain]"`, *Nama Jurnal/Prosiding*, `[Vol, No, Hal, Tahun]`.
10. `[10]` `[Penulis]`, `"[Judul Artikel Jurnal/Konferensi tentang Escrow Milestone / Humanitarian Supply Chain on Blockchain]"`, *Nama Jurnal/Prosiding*, `[Vol, No, Hal, Tahun]`.
11. `[11]` OpenZeppelin, "OpenZeppelin Contracts v5.x Documentation (`ReentrancyGuardTransient`, `Math.sqrt`)," `[Tahun]`. [Daring]. Tersedia: https://docs.openzeppelin.com/contracts/5.x/
12. `[12]` W3C, "Web Cryptography API (SHA-256 Digest)," *W3C Recommendation*, `[Tahun]`. [Daring]. Tersedia: https://www.w3.org/TR/WebCryptoAPI/
