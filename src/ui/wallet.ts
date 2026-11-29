import { Connection, Transaction } from "@solana/web3.js";
import { NETWORKS } from "../core/constants";

/** Minimal injected-wallet interface (Phantom, Solflare, Backpack and others expose this shape). */
export type InjectedWallet = {
  publicKey: { toBase58(): string } | null;
  connect(): Promise<{ publicKey: { toBase58(): string } }>;
  disconnect?(): Promise<void>;
  signTransaction(tx: Transaction): Promise<Transaction>;
};

export function detectWallet(): { name: string; wallet: InjectedWallet } | null {
  const w = window as unknown as Record<string, any>;
  if (w.phantom?.solana?.signTransaction) return { name: "Phantom", wallet: w.phantom.solana };
  if (w.solflare?.signTransaction) return { name: "Solflare", wallet: w.solflare };
  if (w.backpack?.signTransaction) return { name: "Backpack", wallet: w.backpack };
  if (w.solana?.signTransaction) return { name: "Solana wallet", wallet: w.solana };
  return null;
}

export function getRpcUrl(): string {
  return localStorage.getItem("ss.rpc") || NETWORKS.devnet.defaultRpc;
}
export function setRpcUrl(u: string) {
  if (u) localStorage.setItem("ss.rpc", u);
  else localStorage.removeItem("ss.rpc");
}
export const connection = () => new Connection(getRpcUrl(), "confirmed");
