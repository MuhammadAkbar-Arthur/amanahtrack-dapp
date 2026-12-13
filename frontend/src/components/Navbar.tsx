import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  ShieldCheck,
  Wallet,
  AlertTriangle,
  Menu,
  X,
  LogOut,
  Compass,
  PlusCircle,
  Landmark,
  FileSearch,
  Activity,
} from "lucide-react";
import { useWeb3 } from "../context/Web3Context";
import { formatEthAmount, shortenAddress } from "../utils/format";

export const Navbar: React.FC = () => {
  const {
    account,
    balanceWei,
    isConnecting,
    isCorrectNetwork,
    connectWallet,
    disconnectWallet,
    switchToSepolia,
  } = useWeb3();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: "/", label: "Explorer", icon: Compass, end: true },
    { to: "/campaign/0", label: "Lacak Gaza", icon: Activity, end: false },
    { to: "/create", label: "Buat Kampanye", icon: PlusCircle, end: false },
    { to: "/dashboard", label: "Brankas & Vault", icon: Landmark, end: false },
    { to: "/audit", label: "Audit Trail", icon: FileSearch, end: false },
  ];

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? "bg-emerald-50 text-emerald-700"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              Amanah<span className="text-emerald-600">Track</span>
            </span>
            <p className="hidden text-[10px] font-medium uppercase tracking-wider text-slate-400 sm:block">
              Sepolia Milestone Escrow
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {/* Indikator Jaringan */}
          {account ? (
            isCorrectNetwork ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 sm:inline-flex">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Sepolia <span className="num-mono text-[11px] text-emerald-600">(11155111)</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void switchToSepolia()}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Pindah ke Sepolia
              </button>
            )
          ) : (
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Sepolia <span className="num-mono text-[11px] text-slate-500">(11155111)</span>
            </span>
          )}

          {/* Wallet Info & Connect */}
          {account ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 pl-3">
              <div className="hidden text-right sm:block">
                <p className="num-mono text-xs font-semibold text-slate-800">
                  {formatEthAmount(balanceWei, 4)} ETH
                </p>
                <p className="num-mono text-[11px] text-slate-500">
                  {shortenAddress(account)}
                </p>
              </div>
              <span className="num-mono text-xs font-medium text-slate-700 sm:hidden">
                {shortenAddress(account, 3)}
              </span>
              <button
                type="button"
                onClick={disconnectWallet}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                title="Putuskan sesi dompet"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void connectWallet()}
              disabled={isConnecting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Wallet className="h-4 w-4" />
              <span>{isConnecting ? "Menghubungkan..." : "Hubungkan MetaMask"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={linkClass}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
};
