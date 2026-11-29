import { Keypair } from "@solana/web3.js";
import { MEMO_PROGRAM_ID, NETWORKS, SYSTEM_PROGRAM_ID } from "../src/core/constants";
import { toBase58, utf8 } from "../src/core/encoding";
import type { RpcTransaction, SignatureStatus, SolanaReader } from "../src/core/rpc";
import { RpcError } from "../src/core/rpc";

let n = 1;
export function fakeSig(): string {
  const b = new Uint8Array(64);
  b[0] = n++;
  b[63] = 7;
  return toBase58(b);
}
export const wallet = () => Keypair.generate().publicKey.toBase58();

export function memoTx(sig: string, signer: string, memo: string, slot: number, opts: { err?: unknown; memoSigner?: string; extraMemo?: string } = {}): RpcTransaction {
  const tag = wallet();
  const keys = [signer, tag, SYSTEM_PROGRAM_ID, MEMO_PROGRAM_ID];
  const memoAcct = opts.memoSigner ? keys.push(opts.memoSigner) - 1 : 0;
  const ixs = [
    { programIdIndex: 2, accounts: [0, 1], data: toBase58(new Uint8Array(12)) },
    { programIdIndex: 3, accounts: [memoAcct], data: toBase58(utf8(memo)) },
  ];
  if (opts.extraMemo) ixs.push({ programIdIndex: 3, accounts: [0], data: toBase58(utf8(opts.extraMemo)) });
  return {
    slot,
    blockTime: 1764000000 + slot,
    meta: { err: opts.err ?? null },
    transaction: {
      signatures: [sig],
      message: { accountKeys: keys, header: { numRequiredSignatures: 1, numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 2 }, instructions: ixs },
    },
    version: "legacy",
  };
}

export class MockReader implements SolanaReader {
  txs = new Map<string, RpcTransaction>();
  statuses = new Map<string, SignatureStatus>();
  byAddress = new Map<string, string[]>();
  genesis: string = NETWORKS.devnet.genesisHash;
  fail = false;
  async getGenesisHash() {
    if (this.fail) throw new RpcError("connection refused");
    return this.genesis;
  }
  async getTransaction(s: string) {
    if (this.fail) throw new RpcError("connection refused");
    return this.txs.get(s) ?? null;
  }
  async getSignatureStatus(s: string) {
    if (this.fail) throw new RpcError("connection refused");
    return this.statuses.get(s) ?? null;
  }
  async getSignaturesForAddress(a: string) {
    return (this.byAddress.get(a) ?? []).map((signature) => ({ signature, slot: this.txs.get(signature)?.slot ?? 0, err: null }));
  }
  add(tx: RpcTransaction, tag?: string) {
    this.txs.set(tx.transaction.signatures[0], tx);
    if (tag) this.byAddress.set(tag, [...(this.byAddress.get(tag) ?? []), tx.transaction.signatures[0]]);
  }
}
