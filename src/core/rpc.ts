/**
 * Minimal, dependency-free Solana JSON-RPC reader used by the verifier.
 * Verification only needs three read-only methods, so it can run against any public RPC endpoint.
 */
export type RpcInstruction = { programIdIndex: number; accounts: number[]; data: string /* base58 */ };
export type RpcTransaction = {
  slot: number;
  blockTime: number | null;
  meta: { err: unknown } | null;
  transaction: {
    signatures: string[];
    message: {
      accountKeys: string[];
      header: { numRequiredSignatures: number; numReadonlySignedAccounts: number; numReadonlyUnsignedAccounts: number };
      instructions: RpcInstruction[];
    };
  };
  version?: "legacy" | number;
};
export type SignatureStatus = { slot: number; confirmationStatus: "processed" | "confirmed" | "finalized" | null; err: unknown } | null;

export interface SolanaReader {
  url?: string;
  getGenesisHash(): Promise<string>;
  /** Returns null if the RPC has no finalized transaction with this signature. */
  getTransaction(signature: string): Promise<RpcTransaction | null>;
  getSignatureStatus(signature: string): Promise<SignatureStatus>;
  getSignaturesForAddress(address: string, limit?: number, before?: string): Promise<{ signature: string; slot: number; err: unknown }[]>;
}

export class RpcError extends Error {}

export class JsonRpcReader implements SolanaReader {
  constructor(public url: string, private fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis), private timeoutMs = 20000) {}

  /** Retries rate-limit (429) and 5xx responses with backoff; any remaining failure surfaces as RpcError (→ UNAVAILABLE). */
  private async call<T>(method: string, params: unknown[]): Promise<T> {
    let delay = 600;
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.callOnce<T>(method, params);
      } catch (e) {
        const m = (e as Error).message;
        if (attempt >= 4 || !/HTTP (429|5\d\d)|request failed/.test(m)) throw e;
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
      }
    }
  }

  private async callOnce<T>(method: string, params: unknown[]): Promise<T> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchImpl(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: ctl.signal,
      });
    } catch (e) {
      throw new RpcError(`RPC request failed: ${(e as Error).message}`);
    } finally {
      clearTimeout(t);
    }
    if (!res.ok) throw new RpcError(`RPC HTTP ${res.status}`);
    let body: { result?: T; error?: { message?: string } };
    try {
      body = await res.json();
    } catch {
      throw new RpcError("RPC returned non-JSON");
    }
    if (body.error) throw new RpcError(`RPC error: ${body.error.message ?? "unknown"}`);
    if (!("result" in body)) throw new RpcError("RPC response missing result");
    return body.result as T;
  }

  getGenesisHash() {
    return this.call<string>("getGenesisHash", []);
  }
  getTransaction(signature: string) {
    return this.call<RpcTransaction | null>("getTransaction", [
      signature,
      { encoding: "json", commitment: "finalized", maxSupportedTransactionVersion: 0 },
    ]);
  }
  async getSignatureStatus(signature: string) {
    const r = await this.call<{ value: SignatureStatus[] }>("getSignatureStatuses", [[signature], { searchTransactionHistory: true }]);
    return r?.value?.[0] ?? null;
  }
  getSignaturesForAddress(address: string, limit = 1000, before?: string) {
    return this.call<{ signature: string; slot: number; err: unknown }[]>("getSignaturesForAddress", [
      address,
      { limit, commitment: "finalized", ...(before ? { before } : {}) },
    ]);
  }
}
