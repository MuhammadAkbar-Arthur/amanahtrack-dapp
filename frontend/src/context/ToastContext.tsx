import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X, ExternalLink } from "lucide-react";
import { ETHERSCAN_BASE } from "../utils/format";

export type ToastType = "success" | "error" | "info";

export interface ToastInput {
  type: ToastType;
  title: string;
  message?: string;
  txHash?: string;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: ToastInput) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        dismiss(id);
      }, 6500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
        {toasts.map((toast) => {
          const styles =
            toast.type === "success"
              ? "border-emerald-200 bg-white text-slate-800 shadow-lg shadow-emerald-950/10"
              : toast.type === "error"
              ? "border-rose-200 bg-white text-slate-800 shadow-lg shadow-rose-950/10"
              : "border-slate-200 bg-white text-slate-800 shadow-lg shadow-slate-900/10";

          return (
            <div
              key={toast.id}
              className={`flex items-start gap-3 rounded-xl border p-4 transition-all ${styles}`}
            >
              <div className="mt-0.5 shrink-0">
                {toast.type === "success" && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                )}
                {toast.type === "error" && <AlertCircle className="h-5 w-5 text-rose-600" />}
                {toast.type === "info" && <Info className="h-5 w-5 text-slate-600" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
                {toast.message && (
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">
                    {toast.message}
                  </p>
                )}
                {toast.txHash && (
                  <a
                    href={`${ETHERSCAN_BASE}/tx/${toast.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    Lihat di Sepolia Etherscan
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup notifikasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
