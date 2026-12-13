# Cetak Biru Proyek AmanahTrack (`BLUEPRINT_AMANAHTRACK.md`)

> [!IMPORTANT]
> Dokumen ini adalah **Single Source of Truth** proyek **AmanahTrack**. Proyek ini merupakan **100% proyek baru** dan terpisah total dari proyek sewa alat sebelumnya.

---

## 1. Identitas & Tujuan Proyek

- **Nama Proyek**: **AmanahTrack**
- **Deskripsi Singkat**: Aplikasi Terdesentralisasi (DApp) Pelacakan Donasi Kemanusiaan Multi-Kampanye Berbasis *Milestone Escrow* dan *Quadratic Voting* di jaringan **Ethereum Sepolia (Chain ID `11155111`)**.
- **Studi Kasus Unggulan (*Flagship Case*)**: **Bantuan Kemanusiaan Gaza/Palestina**, dengan arsitektur multi-kategori yang juga mendukung kampanye kemanusiaan lain seperti **bencana alam lokal**, **bantuan medis**, dan **pendidikan**.
- **Target Kualitas & Luaran**:
  - Kualitas rekayasa setara **Tugas Akhir 1 (TA1)** untuk memenuhi 100% rubrik Mata Kuliah Blockchain.
  - Siap menjadi fondasi eksperimen dan data empiris untuk naskah **Paper J-COSINE** (Bahasa Indonesia ilmiah, target kemiripan Turnitin <= 25%).

---

## 2. Justifikasi Penggunaan Public Blockchain

Pengelolaan donasi kemanusiaan pada sistem database konvensional (*centralized ledger*) memiliki kelemahan struktural berikut:

1. ***Single Point of Trust***: Seluruh pencatatan saldo, validasi penyaluran, dan riwayat mutasi dikontrol penuh oleh satu operator/server pusat sehingga rentan terhadap manipulasi internal (*insider threat*) maupun perubahan data sepihak.
2. ***Asimetri Informasi***: Donatur tidak memiliki mekanisme verifikasi independen untuk memastikan apakah dana yang dikirim benar-benar tersimpan sesuai alokasi kampanye dan dicairkan bertahap sesuai capaian di lapangan.
3. **Ketiadaan Jaminan Eksekusi Otomatis**: Penyaluran bertahap maupun pengembalian dana (*refund*) bila target tidak tercapai bergantung sepenuhnya pada kebijakan manual pengelola.

Dengan memanfaatkan **Ethereum Public Blockchain (Sepolia Testnet)**, AmanahTrack menghadirkan:
- **On-Chain Vault Escrow**: Dana donasi terkunci langsung di dalam *smart contract* dan hanya dapat dilepas melalui transisi status *milestone* yang tervalidasi.
- **Permissionless Auditability**: Siapa pun (donatur, auditor, maupun publik tanpa perlu login) dapat memverifikasi jumlah dana masuk, bobot suara *Quadratic Voting*, bukti hash penyaluran, dan pencairan dana secara langsung pada buku besar publik.
- **Immutability & Cryptographic Proof**: Setiap transaksi dan `bytes32 proofHash` laporan penyaluran tercatat permanen dan dapat diverifikasi ulang secara kriptografis.

---

## 3. Spesifikasi Smart Contract (`AmanahTrack.sol`)

### 3.1 Lingkungan & Kompiler
- **Kompiler**: Solidity **`0.8.26`**
- **Framework**: **Hardhat** (`contracts-hardhat/`)
- **Library Standar**: **OpenZeppelin Contracts v5.x** (termasuk `Math.sqrt` dan utilitas keamanan EIP-1153)
- **Jaringan Target**: **Ethereum Sepolia (Chain ID `11155111` / `0xaa36a7`)**

### 3.2 Denominasi & Skala Pengujian Realistis
- Seluruh penyimpanan dan kalkulasi nilai di kontrak memakai **`wei`** (dengan tampilan UI dalam `ETH` / `milliether`).
- Nilai uji dirancang agar seluruh siklus hidup kampanye (*create campaign -> donate -> quadratic vote -> milestone proof & approval -> disbursement / refund -> pull-vault withdrawal*) dapat dijalankan berulang kali dengan saldo *faucet* **`0.05 SepoliaETH`** per akun:
  - **Target Kampanye Uji**: `0.01 – 0.02 ETH` (`10 – 20 milliether`)
  - **Donasi Uji**: `0.001 – 0.005 ETH` (`1 – 5 milliether`)

### 3.3 Mekanisme Inti
1. **Multi-Kampanye & Kategori Kemanusiaan**:
   - Mendukung pembuatan banyak kampanye secara paralel dengan kategori terstruktur (mis. `GAZA_RELIEF`, `DISASTER_RELIEF`, `MEDICAL_AID`, `EDUCATION`), tenggat waktu (*deadline*), target dana (*goal*), dan daftar *milestone* bertahap.
2. **Pencairan Bertahap Berbasis *Milestone Escrow***:
   - Dana kampanye dibagi ke dalam beberapa *milestone* dengan alokasi nilai masing-masing.
   - Pengelola kampanye mengunggah hash bukti penyaluran untuk *milestone* aktif sebelum dapat disetujui dan dicairkan ke saldo *vault* penerima.
3. ***Quadratic Voting* oleh Donatur (`Math.sqrt(donasiWei)`)**:
   - Hak suara (*voting power*) donatur terhadap persetujuan *milestone* dihitung secara kuadratik menggunakan **`Math.sqrt(donasiWei)`** (OpenZeppelin `Math.sqrt`).
   - Pendekatan ini mencegah dominasi *whale* (donatur tunggal bermodal sangat besar) atas keputusan mayoritas donatur ritel/komunitas.
   - Bobot suara hanya dihitung untuk akun yang benar-benar berdonasi pada kampanye terkait dan hanya dapat memberikan suara satu kali per *milestone*.
4. **Mekanisme *Refund* Otomatis Saat Kampanye Gagal / Kedaluwarsa**:
   - Apabila batas waktu kampanye berakhir sebelum target tercapai (atau status kampanye gagal/dibatalkan sesuai aturan kontrak), status beralih ke kondisi *refundable*.
   - Donatur dapat mengklaim pengembalian donasi melalui mekanisme *vault* aman tanpa mengunci dana selamanya.

### 3.4 Bukti Penyaluran Hibrida (`bytes32 proofHash`)
- Untuk menjaga efisiensi biaya gas, berkas kuitansi, dokumen serah-terima, atau foto penyaluran tidak disimpan mentah *on-chain*.
- Browser menghitung **hash SHA-256** dari berkas bukti menggunakan **Web Crypto API** (`crypto.subtle.digest('SHA-256', buffer)`), lalu menyimpan nilai **`bytes32 proofHash`** ke dalam *smart contract*.
- Pada halaman pelacak publik, pengguna dapat melakukan *drag-and-drop* berkas untuk mencocokkan hash SHA-256 lokal terhadap `proofHash` *on-chain* sebagai verifikasi anti-manipulasi (*tamper-evident*).
- Desain metadata juga disiapkan agar kompatibel untuk perluasan penyimpanan terdesentralisasi ke **Pinata IPFS** (CID referensi) pada pengembangan lanjutan.

### 3.5 Keamanan & Efisiensi Gas EVM
- **Pull-over-Push Vault (`withdrawFunds()`)**:
  - Pencairan dana *milestone* maupun *refund* donatur tidak langsung mengirim ETH menggunakan `.call` di dalam loop atau fungsi status. Dana dikreditkan ke saldo internal (`pendingWithdrawals[account]`), lalu ditarik sendiri oleh penerima melalui `withdrawFunds()`.
  - Pola ini memitigasi kerentanan **DoS with Failed Call (SWC-113)** dan kegagalan pengiriman ke kontrak penerima yang menolak ETH.
- **EIP-1153 `ReentrancyGuardTransient` + Pola CEI**:
  - Memanfaatkan *transient storage* EIP-1153 (`ReentrancyGuardTransient` dari OpenZeppelin v5.x) yang jauh lebih hemat gas dibanding penyimpanan permanen `SSTORE`.
  - Seluruh fungsi eksternal yang mengubah saldo menerapkan pola **Checks-Effects-Interactions (CEI)** secara ketat.
- **32-Byte Storage Struct Packing**:
  - Atribut pada `struct` (*address*, `uint96`/`uint64` timestamp, `uint8` status/kategori, `bool`, dll.) disusun rapat agar masuk dalam batas slot **32-byte** untuk meminimalkan operasi `SSTORE`/`SLOAD`.
- **Aturan Wajib Custom Errors Solidity `0.8.26`**:
  - Semua validasi kesalahan wajib menggunakan pola aman:
    ```solidity
    if (!cond) revert CustomError();
    ```
  - **DILARANG** menggunakan `require(cond, CustomError())` karena bug kompiler pada Solidity `0.8.26` saat menggabungkan `require` dengan *Custom Error*.

### 3.6 Target Pengujian & Audit Keamanan
- **Unit Test Hardhat (`contracts-hardhat/test/`)**:
  - Minimal **12–15 kasus uji** terstruktur yang mencakup alur normal, batas waktu, kegagalan validasi (*Custom Errors*), serta **simulasi serangan**:
    - Serangan **Reentrancy** terhadap fungsi donasi/penarikan (*vault*).
    - Serangan **DoS (SWC-113)** dari kontrak penerima jahat yang merevert transfer ETH.
    - Pengujian **Quadratic Voting** (`Math.sqrt(donasiWei)`) untuk memverifikasi ketahanan terhadap dominasi *whale* dan pencegahan *double voting*.
- **Analisis Biaya Gas**:
  - Menggunakan **Hardhat Gas Reporter** untuk mencatat biaya gas setiap fungsi utama dan membandingkannya dengan data transaksi riil di Sepolia Etherscan.
- **Audit Statis Slither**:
  - Seluruh kode kontrak diaudit dengan **Slither** dengan target **0 temuan tingkat High dan Medium** (*High = 0, Medium = 0*).

---

## 4. Spesifikasi Frontend (`frontend/`)

### 4.1 Stack Teknologi
- **Build Tool & UI**: **Vite** + **React** + **TypeScript**
- **Styling & Routing**: **Tailwind CSS** + **React Router**
- **Web3 Client**: **Ethers.js v6**

### 4.2 Lima Modul Halaman Utama
1. **`/` — Public Explorer**:
   - Menampilkan daftar kampanye aktif, selesai, dan gagal (termasuk *flagship case* Bantuan Kemanusiaan Gaza/Palestina serta kategori bencana lokal, medis, pendidikan).
   - **Dapat dibaca publik (*read-only*) tanpa login MetaMask** menggunakan RPC publik/fallback Sepolia agar transparansi publik tetap terjamin.
2. **`/campaign/:id` — Campaign & Fund Tracker**:
   - Menampilkan detail kampanye, progres pendanaan, **timeline dana & milestone**, form donasi, antarmuka ***Quadratic Voting*** untuk persetujuan *milestone*, serta fitur ***drag-and-drop* Verifikasi SHA-256 Kuitansi** via *Web Crypto API*.
3. **`/create` — Create Campaign & Milestone**:
   - Formulir terstruktur bagi pengelola untuk membuat kampanye baru beserta rincian *milestone* bertahap, target dana (`ETH`/`milliether`), kategori, dan tenggat waktu.
4. **`/dashboard` — Disbursement, Refund, & Pull-Vault**:
   - Panel kerja untuk pengelola kampanye (mengajukan/mengunggah `proofHash` *milestone* & mengkreditkan pencairan) serta panel donatur (klaim *refund* kampanye gagal) dan tombol penarikan saldo **`withdrawFunds()`** dari *Pull-over-Push Vault*.
5. **`/audit` — On-Chain Audit Trail**:
   - Log peristiwa *on-chain* (donasi, *vote*, unggah bukti, pencairan, *refund*, penarikan *vault*) yang tersinkronisasi dari event kontrak dengan **tautan langsung ke Sepolia Etherscan** (`https://sepolia.etherscan.io/tx/...`).

### 4.3 Standar UX Web3
- **Auto-Switch Jaringan Sepolia**: Memeriksa `chainId` dompet pengguna dan memicu permintaan perpindahan jaringan otomatis ke Sepolia (**EIP-3326**, `chainId: "0xaa36a7"`).
- **Event Listener Dompet**: Mendengarkan event `accountsChanged` dan `chainChanged` untuk memperbarui state akun dan jaringan secara reaktif tanpa menyisakan state usang.
- **Dekode Custom Errors**: Menangkap error transaksi dan mendekode *Custom Error* Solidity secara ramah pengguna melalui `contract.interface.parseError()`.

---

## 5. Struktur Direktori Repositori

```text
amanahtrack-dapp/
├── .gitignore
├── README.md
├── GEMINI.md
├── CLAUDE.md
├── contracts-hardhat/      # Smart contract AmanahTrack.sol, deploy script, unit test & Gas Reporter
├── frontend/               # Aplikasi web Vite + React + TypeScript + Tailwind + Ethers.js v6
├── audit/                  # Hasil log Slither, laporan Gas Reporter, dan catatan verifikasi SWC
└── docs/
    ├── BLUEPRINT_AMANAHTRACK.md
    └── HANDOFF_PAPER_TEMPLATE.md
```
