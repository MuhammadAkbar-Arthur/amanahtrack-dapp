import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { BrowserProvider, Contract, Interface, JsonRpcProvider, Signer } from "ethers";
import deployedSepolia from "../config/deployed-sepolia.json";
import {
  SEPOLIA_CHAIN_HEX,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_RPC_URL,
} from "../utils/format";
import { useToast } from "./ToastContext";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

export const CONTRACT_ADDRESS = deployedSepolia.address;
export const CONTRACT_ABI = deployedSepolia.abi;
export const DEPLOY_TX_HASH = deployedSepolia.deployTxHash;

interface Web3ContextValue {
  account: string | null;
  chainId: bigint | null;
  balanceWei: bigint;
  isConnecting: boolean;
  isCorrectNetwork: boolean;
  hasMetaMask: boolean;
  readProvider: JsonRpcProvider;
  readContract: Contract;
  signer: Signer | null;
  writeContract: Contract | null;
  contractInterface: Interface;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => void;
  switchToSepolia: () => Promise<boolean>;
  refreshBalance: () => Promise<void>;
}

const Web3Context = createContext<Web3ContextValue | undefined>(undefined);

export const Web3Provider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToast();

  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<bigint | null>(null);
  const [balanceWei, setBalanceWei] = useState<bigint>(0n);
  const [signer, setSigner] = useState<Signer | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  const hasMetaMask = typeof window !== "undefined" && Boolean(window.ethereum);

  const readProvider = useMemo(() => new JsonRpcProvider(SEPOLIA_RPC_URL), []);
  const contractInterface = useMemo(() => new Interface(CONTRACT_ABI), []);
  const readContract = useMemo(
    () => new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, readProvider),
    [readProvider]
  );

  const isCorrectNetwork = chainId === SEPOLIA_CHAIN_ID;

  const writeContract = useMemo(() => {
    if (!signer || !isCorrectNetwork) return null;
    return new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
  }, [signer, isCorrectNetwork]);

  const syncWalletSession = useCallback(
    async (overrideAccount?: string | null) => {
      if (!window.ethereum) return;
      try {
        const browserProvider = new BrowserProvider(window.ethereum);
        const accounts =
          overrideAccount !== undefined
            ? overrideAccount
              ? [overrideAccount]
              : []
            : ((await browserProvider.send("eth_accounts", [])) as string[]);
        const network = await browserProvider.getNetwork();
        setChainId(network.chainId);

        if (accounts.length > 0) {
          const activeAccount = accounts[0];
          setAccount(activeAccount);
          const walletSigner = await browserProvider.getSigner(activeAccount);
          setSigner(walletSigner);

          if (network.chainId === SEPOLIA_CHAIN_ID) {
            const bal = await readProvider.getBalance(activeAccount);
            setBalanceWei(bal);
          } else {
            const bal = await browserProvider.getBalance(activeAccount);
            setBalanceWei(bal);
          }
        } else {
          setAccount(null);
          setSigner(null);
          setBalanceWei(0n);
        }
      } catch {
        // Ignore silent session check errors when wallet is locked
      }
    },
    [readProvider]
  );

  const refreshBalance = useCallback(async () => {
    if (!account) return;
    try {
      const bal = await readProvider.getBalance(account);
      setBalanceWei(bal);
    } catch {
      // Ignore transient RPC balance fetch issues
    }
  }, [account, readProvider]);

  const switchToSepolia = useCallback(async (): Promise<boolean> => {
    if (!window.ethereum) {
      showToast({
        type: "error",
        title: "MetaMask Tidak Terdeteksi",
        message: "Pasang ekstensi MetaMask terlebih dahulu untuk bertransaksi di Sepolia.",
      });
      return false;
    }

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_HEX }],
      });
      await syncWalletSession();
      showToast({
        type: "success",
        title: "Berhasil Pindah ke Sepolia",
        message: "Dompet Anda kini terhubung ke Ethereum Sepolia Testnet.",
      });
      return true;
    } catch (err: unknown) {
      const e = err as { code?: number; data?: { originalError?: { code?: number } } };
      const code = e?.code ?? e?.data?.originalError?.code;

      if (code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: SEPOLIA_CHAIN_HEX,
                chainName: "Ethereum Sepolia Testnet",
                nativeCurrency: {
                  name: "SepoliaETH",
                  symbol: "ETH",
                  decimals: 18,
                },
                rpcUrls: [SEPOLIA_RPC_URL],
                blockExplorerUrls: ["https://sepolia.etherscan.io"],
              },
            ],
          });
          await syncWalletSession();
          return true;
        } catch {
          showToast({
            type: "error",
            title: "Gagal Menambahkan Sepolia",
            message: "Permintaan penambahan jaringan Sepolia ditolak di MetaMask.",
          });
          return false;
        }
      }

      showToast({
        type: "error",
        title: "Gagal Pindah Jaringan",
        message: "Silakan setujui perpindahan ke jaringan Ethereum Sepolia di MetaMask.",
      });
      return false;
    }
  }, [showToast, syncWalletSession]);

  const connectWallet = useCallback(async () => {
    if (!window.ethereum) {
      showToast({
        type: "error",
        title: "MetaMask Tidak Ditemukan",
        message: "Silakan instal MetaMask untuk mendanai kampanye atau memberikan suara.",
      });
      return;
    }

    setIsConnecting(true);
    try {
      const browserProvider = new BrowserProvider(window.ethereum);
      await browserProvider.send("eth_requestAccounts", []);
      const network = await browserProvider.getNetwork();

      if (network.chainId !== SEPOLIA_CHAIN_ID) {
        await switchToSepolia();
      } else {
        await syncWalletSession();
        showToast({
          type: "success",
          title: "Dompet Terhubung",
          message: "Berhasil terhubung ke Ethereum Sepolia.",
        });
      }
    } catch {
      showToast({
        type: "error",
        title: "Koneksi Dibatalkan",
        message: "Permintaan koneksi MetaMask ditolak atau dibatalkan.",
      });
    } finally {
      setIsConnecting(false);
    }
  }, [showToast, switchToSepolia, syncWalletSession]);

  const disconnectWallet = useCallback(() => {
    setAccount(null);
    setSigner(null);
    setBalanceWei(0n);
    showToast({
      type: "info",
      title: "Sesi Dompet Diputus",
      message: "Mode jelajah publik read-only tetap aktif.",
    });
  }, [showToast]);

  useEffect(() => {
    void syncWalletSession();

    const eth = window.ethereum;
    if (!eth?.on) return;

    const handleAccountsChanged = (accountsArg: unknown) => {
      const nextAccounts = Array.isArray(accountsArg)
        ? (accountsArg as string[])
        : [];
      const nextAccount = nextAccounts.length > 0 ? nextAccounts[0] : null;
      void syncWalletSession(nextAccount);
    };
    const handleChainChanged = () => {
      void syncWalletSession();
    };

    eth.on("accountsChanged", handleAccountsChanged);
    eth.on("chainChanged", handleChainChanged);

    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
      eth.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [syncWalletSession]);

  return (
    <Web3Context.Provider
      value={{
        account,
        chainId,
        balanceWei,
        isConnecting,
        isCorrectNetwork,
        hasMetaMask,
        readProvider,
        readContract,
        signer,
        writeContract,
        contractInterface,
        connectWallet,
        disconnectWallet,
        switchToSepolia,
        refreshBalance,
      }}
    >
      {children}
    </Web3Context.Provider>
  );
};

export function useWeb3(): Web3ContextValue {
  const ctx = useContext(Web3Context);
  if (!ctx) throw new Error("useWeb3 must be used within Web3Provider");
  return ctx;
}
