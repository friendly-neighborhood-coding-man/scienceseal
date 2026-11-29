import { useState } from "react";
import { detectWallet } from "./wallet";

export function useWallet() {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string>("");
  const found = detectWallet();
  async function connect() {
    setError("");
    const d = detectWallet();
    if (!d) {
      setError("No Solana wallet found. Install Phantom (or Solflare) and switch it to Devnet / testnet mode.");
      return;
    }
    try {
      const r = await d.wallet.connect();
      setAddress(r.publicKey.toBase58());
    } catch (e) {
      setError(`Wallet connection rejected: ${(e as Error).message}`);
    }
  }
  return { address, connect, error, name: found?.name ?? null, wallet: found?.wallet ?? null };
}
