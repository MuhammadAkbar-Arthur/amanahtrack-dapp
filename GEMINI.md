# GEMINI.md — Aturan Permanen Proyek AmanahTrack (Google Antigravity)

Dokumen ini merupakan aturan operasional permanen bagi agen AI di Google Antigravity selama pengembangan, pengujian, dan audit proyek **AmanahTrack**.

## 1. Single Source of Truth

- Seluruh desain arsitektur, spesifikasi *smart contract*, skema *frontend*, dan target kualitas mengacu pada **`docs/BLUEPRINT_AMANAHTRACK.md`** sebagai acuan tunggal (*Single Source of Truth*).
- Proyek **AmanahTrack** adalah 100% proyek baru dan terpisah total dari proyek sebelumnya. Dilarang menyalin atau mencampur logika, skema, maupun artefak dari proyek sewa alat.

## 2. Aturan Wajib Smart Contract (`contracts-hardhat/`)

- **Versi Kompiler & Library**: Wajib menggunakan **Solidity `0.8.26`**, Hardhat, dan **OpenZeppelin Contracts v5.x**.
- **Pola Custom Errors**: Setiap validasi yang melempar *Custom Error* **WAJIB** menggunakan pola aman:
  ```solidity
  if (!condition) revert CustomError();
  ```
  **DILARANG KERAS** menggunakan `require(condition, CustomError())` karena terdapat bug kompiler pada Solidity `0.8.26` untuk sintaks tersebut.
- **Keamanan & Arsitektur Dana**:
  - Wajib menerapkan pola **Pull-over-Push Vault** (`withdrawFunds()`) untuk penarikan dana pencairan maupun *refund* sehingga terhindar dari *DoS with Failed Call* (SWC-113).
  - Wajib menggunakan EIP-1153 **`ReentrancyGuardTransient`** dan pola **Checks-Effects-Interactions (CEI)** pada setiap fungsi pemindahan nilai/state krusial.
  - Wajib mengoptimalkan penyimpanan EVM dengan **32-byte storage struct packing**.
- **Denominasi & Parameter Uji**: Gunakan satuan `wei` / `milliether` dengan skenario uji realistis untuk saldo *faucet* Sepolia (`0.05 SepoliaETH` per akun), misalnya target kampanye `0.01–0.02 ETH` dan donasi uji `0.001–0.005 ETH`.

## 3. Aturan Jaringan & Keamanan Kredensial

- **Target Jaringan Tunggal**: Seluruh konfigurasi deployment dan integrasi Web3 hanya menargetkan **Ethereum Sepolia (Chain ID `11155111` / hex `0xaa36a7`)** (selain jaringan lokal Hardhat untuk *unit test*). Dilarang mengubah jaringan target ke mainnet atau testnet lain tanpa persetujuan eksplisit pemilik proyek.
- **Larangan Hardcode Rahasia**: **DILARANG KERAS** melakukan *hardcode* private key, mnemonic, seed phrase, atau API key (Alchemy/Infura/Etherscan/Pinata) di dalam kode sumber atau berkas yang dilacak Git. Semua kredensial wajib dibaca dari `.env` (yang dikecualikan di `.gitignore`).

## 4. Pemisahan Dependensi & Struktur Monorepo

- Pisahkan dependensi secara ketat antara **`contracts-hardhat/`** dan **`frontend/`**. Jangan menggabungkan `package.json` atau `node_modules/` di root untuk dependensi kontrak dan antarmuka Web3.
- Hasil artefak audit (*Gas Reporter*, output **Slither**, dan catatan verifikasi) disimpan rapi di dalam direktori **`audit/`**.

## 5. Disiplin Pengujian & Audit

- **Setiap perubahan pada smart contract wajib disertai pembaruan unit test Hardhat** dan eksekusi ulang seluruh suite pengujian.
- Target cakupan pengujian minimal **12–15 unit test** Hardhat, termasuk simulasi serangan **Reentrancy**, **DoS SWC-113**, dan skenario **Quadratic Voting**.
- Wajib memverifikasi laporan **Hardhat Gas Reporter** dan memastikan **0 temuan High/Medium pada Slither** sebelum deployment ke Sepolia atau serah terima ke tahap penulisan paper.

## 6. Aturan Frontend (`frontend/`)

- Gunakan stack **Vite + React + TypeScript + Tailwind CSS + React Router + Ethers.js v6**.
- Pastikan halaman publik `/` (*Public Explorer*) dapat dibaca secara *read-only* tanpa mewajibkan koneksi MetaMask.
- Implementasikan *auto-switch* jaringan Sepolia (`0xaa36a7` / EIP-3326), *event listener* `accountsChanged` dan `chainChanged`, serta dekode *Custom Errors* menggunakan `contract.interface.parseError()`.
