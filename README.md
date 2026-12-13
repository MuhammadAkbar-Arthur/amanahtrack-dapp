# AmanahTrack DApp

**AmanahTrack** adalah aplikasi terdesentralisasi (*Decentralized Application / DApp*) untuk pelacakan donasi kemanusiaan multi-kampanye berbasis **Milestone Escrow**, **Quadratic Voting**, dan **Pull-over-Push Vault** di jaringan **Ethereum Sepolia (Chain ID `11155111`)**.

Studi kasus unggulan (*flagship case*) proyek ini adalah **Bantuan Kemanusiaan Darurat Gaza - Paket Pangan & Medis**, serta mendukung kampanye kategori **Bencana Alam**, **Medis**, dan **Pendidikan**.

---

## Alamat Kontrak Sepolia Terverifikasi

| Parameter | Nilai Aktual |
| :--- | :--- |
| Jaringan | Ethereum Sepolia Testnet (`Chain ID: 11155111` / `0xaa36a7`) |
| Alamat Kontrak `AmanahTrack` | `0x22E692487254C1F1C98647AFDC71F635d5E16bea` |
| Tautan Sepolia Etherscan | https://sepolia.etherscan.io/address/0x22E692487254C1F1C98647AFDC71F635d5E16bea |
| Tx Hash Deployment | `0xbcb3b31ee98b25445eadd2006fd71d67caddb511d5baa705f899420297f68f80` |
| Kompiler | Solidity `0.8.26` (`optimizer: true, runs: 200`, `evmVersion: "cancun"`) |

---

## Ringkasan Arsitektur & Fitur 5 Halaman

### Smart Contract (`contracts-hardhat/contracts/AmanahTrack.sol`)
- **Milestone Escrow Terkunci**: Alokasi seluruh milestone (`1–10` tahap) dikunci saat kampanye dibuat dan wajib berjumlah tepat sama dengan `targetAmount`.
- **Quadratic Voting $O(1)$ (`Math.sqrt`)**: Bobot suara donatur dihitung secara kuadratik dan diperbarui konstan dalam $O(1)$ untuk mencegah dominasi *whale*.
- **Keamanan EVM & Gas Optimization**:
  - **32-byte storage struct packing** pada `Campaign` dan `Milestone`.
  - **EIP-1153 `ReentrancyGuardTransient`** (`TLOAD`/`TSTORE`) dan pola **Checks-Effects-Interactions (CEI)**.
  - **Pull-over-Push Vault (`withdrawFunds()`)** untuk memitigasi *DoS with Failed Call* (`SWC-113`).
  - Pola *Custom Errors* aman Solidity `0.8.26` (`if (!cond) revert CustomError();`).
- **Bukti Penyaluran SHA-256 (`bytes32 proofHash`)**: Komitmen hash berkas kuitansi/foto penyaluran tersimpan permanen *on-chain* dengan mekanisme `proposalNonce` per putaran voting.

### Antarmuka Web3 (`frontend/` — Vite + React + TypeScript + Tailwind CSS + Ethers.js v6)
1. **`/` — Public Explorer**: Menampilkan ringkasan metrik *on-chain*, pencarian & filter kategori, serta daftar kampanye aktif/selesai/gagal secara *read-only* tanpa wajib login MetaMask.
2. **`/campaign/:id` — Campaign & Fund Tracker**: Detail kampanye, form donasi cepat dengan pratinjau bobot $\sqrt{\text{donasi}}$, timeline milestone, tombol *Quadratic Voting* (`Vote Setuju` / `Vote Tolak`), pencairan/penolakan milestone, dan verifikator integritas kuitansi SHA-256 *drag-and-drop* lokal via Web Crypto API.
3. **`/create` — Create Campaign & Milestone**: Pembuatan kampanye baru dan milestone dinamis dengan validasi *real-time* kesesuaian total alokasi.
4. **`/dashboard` — Disbursement, Refund, & Pull-Vault**: Panel penarikan brankas `pendingWithdrawals` (`withdrawFunds()`), tab pengajuan bukti milestone oleh *Creator* (`proposeMilestone()`), dan tab donasi + klaim *refund* pasca-tenggat (`claimRefund()`).
5. **`/audit` — On-Chain Audit Trail**: Log transaksi *on-chain* kronologis yang diambil per *chunk* 2.000 blok sejak blok deploy dengan fallback RPC publik Sepolia dan tautan langsung ke Sepolia Etherscan.

---

## Ringkasan Pengujian, Optimasi Gas, & Audit Statis

- **Unit Test Hardhat (`npx hardhat test`)**: **16 / 16 lulus (100%)**, termasuk simulasi serangan **Reentrancy (`SWC-107`)**, **DoS Failed Call (`SWC-113`)**, dan pembuktian anti-whale *Quadratic Voting*.
- **Optimasi Gas (`audit/gas-report.txt` — `AmanahTrack` vs `AmanahTrackNaive`)**:
  - `createCampaign`: `276,912` vs `355,141` gas (**hemat 22.03%**)
  - `donate`: `78,884` vs `97,709` gas (**hemat 19.27%**)
  - `proposeMilestone`: `61,609` vs `200,560` gas (**hemat 69.28%**)
  - Total 3 operasi utama: hemat **236,005 gas (36.12%)**.
- **Audit Statis Slither (`audit/slither-report.txt`)**: **0 temuan High** dan **0 temuan Medium** dari 102 detektor yang dijalankan.

---

## Panduan Instalasi & Menjalankan Lokal

### 1. Smart Contract & Unit Test (`contracts-hardhat/`)
```powershell
cd contracts-hardhat
npm install
npx hardhat compile
npx hardhat test
```
*(Untuk deployment ke Sepolia, salin `.env.example` menjadi `.env`, isi `SEPOLIA_RPC_URL`, `PRIVATE_KEY`, dan `ETHERSCAN_API_KEY`, lalu jalankan `npx hardhat run scripts/deploy.ts --network sepolia`.)*

### 2. Aplikasi Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev
```
Untuk memverifikasi *production build*:
```powershell
cd frontend
npm run build
```

---

## Struktur Direktori

```text
amanahtrack-dapp/
├── .gitignore
├── README.md
├── GEMINI.md                        # Aturan permanen pengembangan untuk Google Antigravity
├── CLAUDE.md                        # Aturan sinkronisasi penulisan Paper J-COSINE
├── contracts-hardhat/               # Smart contract AmanahTrack.sol, naive benchmark, mocks, & 16 tests
├── frontend/                        # Aplikasi web Vite + React + TypeScript + Tailwind + Ethers.js v6
├── audit/                           # gas-report.txt & slither-report.txt
└── docs/
    ├── BLUEPRINT_AMANAHTRACK.md     # Cetak biru sistem (Single Source of Truth)
    ├── deployed-sepolia.json        # Alamat kontrak & ABI deployment Sepolia
    ├── HANDOFF_PAPER.md             # Kompilasi data empiris aktual untuk Paper J-COSINE
    ├── HANDOFF_PAPER_TEMPLATE.md    # Templat awal handoff data
    └── screenshots/                 # Bukti tangkapan layar uji E2E Sepolia (10 berkas)
```
