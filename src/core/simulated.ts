/**
 * SIMULATED in-memory "chain" for the no-wallet tutorial. Nothing here touches Solana.
 * Every result produced with this reader is labelled SIMULATED in the UI.
 */
import { MEMO_PROGRAM_ID, NETWORKS, SYSTEM_PROGRAM_ID } from "./constants";
import { toBase58, utf8 } from "./encoding";
import type { RpcTransaction, SolanaReader } from "./rpc";
import { prepareProject, makeProjectRef, prepareCommitment, makeCommitmentReceipt } from "./prepare";
import { projectTagAddress } from "./tx";

export class SimulatedReader implements SolanaReader {
  url = "SIMULATED (in-browser, no blockchain)";
  txs = new Map<string, RpcTransaction>();
  idx = new Map<string, string[]>();
  async getGenesisHash() { return NETWORKS.devnet.genesisHash; }
  async getTransaction(s: string) { return this.txs.get(s) ?? null; }
  async getSignatureStatus() { return null; }
  async getSignaturesForAddress(a: string) { return (this.idx.get(a) ?? []).map((signature) => ({ signature, slot: 0, err: null })); }
  add(sig: string, signer: string, memo: string, slot: number, tag: string) {
    this.txs.set(sig, {
      slot, blockTime: Math.floor(Date.now() / 1000) - (1000 - slot), meta: { err: null },
      transaction: { signatures: [sig], message: { accountKeys: [signer, tag, SYSTEM_PROGRAM_ID, MEMO_PROGRAM_ID], header: { numRequiredSignatures: 1, numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 2 },
        instructions: [{ programIdIndex: 2, accounts: [0, 1], data: toBase58(new Uint8Array(12)) }, { programIdIndex: 3, accounts: [0], data: toBase58(utf8(memo)) }] } },
    });
    this.idx.set(tag, [sig, ...(this.idx.get(tag) ?? [])]);
  }
}

function fakeKey(seed: number, len: number): string {
  const b = new Uint8Array(len);
  globalThis.crypto.getRandomValues(b);
  b[0] = seed;
  return toBase58(b);
}

export async function buildSimulation(artifactText: string) {
  const rpc = new SimulatedReader();
  const researcher = fakeKey(1, 32);
  const pp = await prepareProject({ owner: researcher, title: "SIMULATED tutorial project", description: "Not on any blockchain." });
  const tag = await projectTagAddress(pp.id);
  const pSig = fakeKey(2, 64);
  rpc.add(pSig, researcher, pp.memo, 100, tag);
  const project = makeProjectRef(pp, researcher, pSig, true);
  const bytes = utf8(artifactText);
  const prep = await prepareCommitment({ projectId: pp.id, type: "protocol", artifact: bytes });
  const cSig = fakeKey(3, 64);
  rpc.add(cSig, researcher, prep.memo, 200, tag);
  const receipt = makeCommitmentReceipt({ project, type: "protocol", prepared: prep, prev: null, amends: null, author: researcher, signature: cSig, slot: 200, fileName: "protocol.md" });
  return { rpc, receipt, researcher };
}
