/**
 * Menghitung hash SHA-256 berkas secara lokal di browser menggunakan Web Crypto API
 * dan mengembalikannya sebagai string bytes32 berawalan `0x` (64 karakter hex).
 */
export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(digest));
  const hex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return `0x${hex}`;
}
