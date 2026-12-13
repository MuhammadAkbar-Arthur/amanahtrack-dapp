import React, { useState } from "react";
import { Upload, ShieldCheck, ShieldAlert, FileCheck } from "lucide-react";
import { computeFileSha256 } from "../utils/hash";

interface Sha256VerifierProps {
  expectedHash: string;
}

export const Sha256Verifier: React.FC<Sha256VerifierProps> = ({ expectedHash }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [computedHash, setComputedHash] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleFile = async (file: File) => {
    setChecking(true);
    setFileName(file.name);
    try {
      const hash = await computeFileSha256(file);
      setComputedHash(hash);
    } finally {
      setChecking(false);
    }
  };

  const onDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const isMatch =
    computedHash !== null &&
    computedHash.toLowerCase() === expectedHash.toLowerCase();

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
        <FileCheck className="h-3.5 w-3.5 text-emerald-600" />
        Verifikator Integritas Kuitansi SHA-256 (Browser Lokal)
      </p>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-4 text-center transition ${
          isDragging
            ? "border-emerald-500 bg-emerald-50"
            : "border-slate-300 bg-white hover:border-emerald-400"
        }`}
      >
        <Upload className="mb-1.5 h-5 w-5 text-slate-400" />
        <span className="text-xs font-medium text-slate-700">
          {checking
            ? "Menghitung SHA-256..."
            : "Seret & lepas (drag-and-drop) berkas bukti ke sini, atau klik untuk memilih"}
        </span>
        <span className="mt-0.5 text-[11px] text-slate-400">
          Dihitung 100% lokal via Web Crypto API tanpa unggah ke server
        </span>
        <input
          type="file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
      </label>

      {computedHash && (
        <div
          className={`mt-3 rounded-lg border p-3 ${
            isMatch
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            {isMatch ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>COCOK / ASLI — SHA-256 TERVERIFIKASI</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
                <span>TIDAK COCOK / TERUBAH — TERINDIKASI MANIPULASI</span>
              </>
            )}
          </div>
          <div className="num-mono mt-2 space-y-1 text-[11px] break-all">
            <p>
              <span className="font-sans font-semibold">Berkas:</span> {fileName}
            </p>
            <p>
              <span className="font-sans font-semibold">Hash Lokal:</span> {computedHash}
            </p>
            <p>
              <span className="font-sans font-semibold">On-Chain:</span> {expectedHash}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
