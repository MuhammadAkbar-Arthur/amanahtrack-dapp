# CLAUDE.md — Aturan Sinkronisasi Penulisan Paper J-COSINE (Claude)

Dokumen ini menjadi pedoman bagi Claude ketika melanjutkan penyusunan atau penyuntingan naskah ilmiah **Paper J-COSINE** (Bahasa Indonesia, target kemiripan Turnitin <= 25%) untuk proyek **AmanahTrack**.

## 1. Dokumen Referensi Utama

- **Arsitektur & Spesifikasi Sistem**: Selalu rujuk **`docs/BLUEPRINT_AMANAHTRACK.md`** sebagai acuan tunggal desain sistem, mekanisme *Milestone Escrow*, *Quadratic Voting*, *Pull-over-Push Vault*, dan keamanan *smart contract*.
- **Data Empiris & Artefak Proyek**: Selalu rujuk **`docs/HANDOFF_PAPER_TEMPLATE.md`** serta bukti keluaran aktual di direktori **`audit/`**, **`contracts-hardhat/`**, dan **`frontend/`**.

## 2. Aturan Kejujuran Data Empiris (Zero Fabrication Policy)

- **Wajib berbasis data aktual**: Setiap angka, tabel, alamat kontrak Sepolia terverifikasi, *Transaction Hash (Tx Hash)*, biaya gas (*Hardhat Gas Reporter* maupun Sepolia Etherscan), log *Slither*, hasil 12–15 kasus uji *black-box*, dan deskripsi antarmuka **WAJIB** diambil langsung dari data empiris aktual yang tercatat di `docs/HANDOFF_PAPER_TEMPLATE.md` dan folder `audit/`.
- **Dilarang mengarang angka**: Jangan pernah mengarang, menebak, membulatkan tanpa sumber, atau mengisi *placeholder* dengan nilai simulasi/asumsi untuk hasil uji, konsumsi gas, *Tx Hash*, atau temuan audit.
- **Penanganan data yang belum lengkap**: Jika ada bagian pada `docs/HANDOFF_PAPER_TEMPLATE.md` yang masih kosong atau belum terverifikasi, tandai secara eksplisit sebagai `[DATA BELUM TERSEDIA]` dan minta pemilik proyek melampirkan keluaran aktualnya terlebih dahulu.

## 3. Konsistensi Naskah Paper J-COSINE

- **Bahasa & Gaya Akademik**: Gunakan Bahasa Indonesia ilmiah yang baku sesuai pedoman penulisan jurnal **J-COSINE**, dengan istilah teknis standar tetap konsisten dengan implementasi kode (`AmanahTrack.sol`, `withdrawFunds()`, `ReentrancyGuardTransient`, `bytes32 proofHash`, EIP-1153, EIP-3326, SWC-113).
- **Orisinalitas (Turnitin <= 25%)**: Susun narasi analisis, pembahasan arsitektur, dan evaluasi keamanan secara orisinal berdasarkan eksperimen proyek AmanahTrack, bukan menyalin paragraf dari literatur.
- **Sitasi IEEE**: Gunakan 10–12 referensi primer yang tercatat di `docs/HANDOFF_PAPER_TEMPLATE.md` dengan format sitasi **IEEE** secara konsisten di seluruh naskah.
- **Sinkronisasi Gambar & Tabel**: Nomor gambar (*screenshot* 5 halaman UI) dan tabel (uji *black-box*, *benchmark* gas, pemetaan SWC Slither) harus merujuk tepat pada daftar artefak yang tercatat di `docs/HANDOFF_PAPER_TEMPLATE.md`.
