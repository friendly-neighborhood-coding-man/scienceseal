import { MEMO_PROGRAM_ID, NETWORKS, PROTOCOL_TAG } from "./constants";
import { computeCommitment, computeProjectMetaHash, parseMemo, sha256Hex, type Memo } from "./commitment";
import { fromBase58, fromUtf8 } from "./encoding";
import { parseReceipt, ReceiptError, type AttestationReceipt, type CommitmentReceipt } from "./receipt";
import { RpcError, type RpcTransaction, type SolanaReader } from "./rpc";

export type VerificationStatus =
  | "VERIFIED"
  | "ARTIFACT_MISMATCH"
  | "INVALID_RECEIPT"
  | "TX_NOT_FOUND"
  | "PENDING"
  | "UNAVAILABLE";

export const STATUS_TEXT: Record<VerificationStatus, string> = {
  VERIFIED: "Verified",
  ARTIFACT_MISMATCH: "Artifact mismatch",
  INVALID_RECEIPT: "Invalid or inconsistent receipt",
  TX_NOT_FOUND: "Transaction not found",
  PENDING: "Pending confirmation",
  UNAVAILABLE: "Verification unavailable",
};

export type Check = { name: string; ok: boolean | null; detail: string };

export type VerificationReport = {
  status: VerificationStatus;
  reason: string;
  checks: Check[];
  network: "solana:devnet";
  signature?: string;
  slot?: number;
  blockTime?: number | null;
  projectSlot?: number;
  selfAttestation?: boolean;
  verifiedAt: string;
};

class Halt extends Error {
  constructor(public status: VerificationStatus, msg: string) {
    super(msg);
  }
}

/** What a single on-chain ScienceSeal record looks like after independent inspection. */
export type OnchainRecord = { signature: string; slot: number; blockTime: number | null; signer: string; memo: Memo; memoText: string };

/**
 * Fetch a finalized transaction and extract exactly one ScienceSeal memo and its signer.
 * Throws Halt with the correct status for not-found / pending / failed / malformed cases.
 */
export async function fetchRecord(rpc: SolanaReader, signature: string, checks: Check[], label: string): Promise<OnchainRecord> {
  let tx: RpcTransaction | null;
  try {
    tx = await rpc.getTransaction(signature);
  } catch (e) {
    throw new Halt("UNAVAILABLE", `Could not query the ${label} transaction: ${(e as Error).message}. This says nothing about whether the evidence is genuine.`);
  }
  if (!tx) {
    let st;
    try {
      st = await rpc.getSignatureStatus(signature);
    } catch (e) {
      throw new Halt("UNAVAILABLE", `Could not query ${label} transaction status: ${(e as Error).message}`);
    }
    if (st && st.confirmationStatus !== "finalized") {
      checks.push({ name: `${label} transaction finalized`, ok: null, detail: `status: ${st.confirmationStatus ?? "unknown"}` });
      throw new Halt("PENDING", `The ${label} transaction exists but is not finalized yet (${st.confirmationStatus ?? "unknown"}). Try again in ~30 seconds.`);
    }
    if (st && st.confirmationStatus === "finalized") {
      throw new Halt("UNAVAILABLE", `RPC reports the ${label} transaction as finalized but did not return it (inconsistent or pruned RPC). Try another RPC endpoint.`);
    }
    checks.push({ name: `${label} transaction exists`, ok: false, detail: "not found on this RPC" });
    throw new Halt("TX_NOT_FOUND", `No ${label} transaction with this signature was found on Solana devnet via this RPC. Devnet history can be pruned; try another RPC before concluding anything.`);
  }
  checks.push({ name: `${label} transaction finalized`, ok: true, detail: `slot ${tx.slot}` });
  const msg = tx?.transaction?.message;
  if (!msg || !Array.isArray(msg.accountKeys) || !Array.isArray(msg.instructions) || !msg.header) {
    throw new Halt("UNAVAILABLE", `RPC returned a malformed ${label} transaction.`);
  }
  if (!tx.transaction.signatures?.includes(signature)) throw new Halt("UNAVAILABLE", "RPC returned a transaction with a different signature.");
  if (tx.meta === null) throw new Halt("UNAVAILABLE", `RPC returned no status metadata for the ${label} transaction.`);
  if (tx.meta.err !== null && tx.meta.err !== undefined) {
    checks.push({ name: `${label} transaction succeeded`, ok: false, detail: JSON.stringify(tx.meta.err) });
    throw new Halt("INVALID_RECEIPT", `The ${label} transaction failed on-chain, so it records nothing.`);
  }
  checks.push({ name: `${label} transaction succeeded`, ok: true, detail: "no error" });

  const memoIxs = msg.instructions.filter((ix) => msg.accountKeys[ix.programIdIndex] === MEMO_PROGRAM_ID);
  const found: { memo: Memo; text: string; accounts: string[] }[] = [];
  for (const ix of memoIxs) {
    let text: string;
    try {
      text = fromUtf8(fromBase58(ix.data));
    } catch {
      continue;
    }
    if (!text.startsWith(PROTOCOL_TAG + "|")) continue;
    const m = parseMemo(text);
    if (!m) throw new Halt("INVALID_RECEIPT", `The ${label} transaction contains a malformed ScienceSeal memo.`);
    found.push({ memo: m, text, accounts: ix.accounts.map((i) => msg.accountKeys[i]) });
  }
  if (found.length !== 1) {
    checks.push({ name: `${label} memo present`, ok: false, detail: `${found.length} ScienceSeal memos` });
    throw new Halt("INVALID_RECEIPT", `Expected exactly one ScienceSeal memo in the ${label} transaction, found ${found.length}.`);
  }
  const f = found[0];
  // The memo program requires every account passed to it to sign; we require exactly one, and that it is a tx signer.
  const nSigners = msg.header.numRequiredSignatures;
  const signerKeys = msg.accountKeys.slice(0, nSigners);
  if (f.accounts.length !== 1 || !signerKeys.includes(f.accounts[0])) {
    throw new Halt("INVALID_RECEIPT", `The ${label} memo is not bound to exactly one transaction signer.`);
  }
  return { signature, slot: tx.slot, blockTime: tx.blockTime ?? null, signer: f.accounts[0], memo: f.memo, memoText: f.text };
}

async function checkNetwork(rpc: SolanaReader, checks: Check[]) {
  let g: string;
  try {
    g = await rpc.getGenesisHash();
  } catch (e) {
    throw new Halt("UNAVAILABLE", `Could not reach the Solana RPC: ${(e as Error).message}. Nothing was verified; this is not evidence of tampering.`);
  }
  if (g !== NETWORKS.devnet.genesisHash) {
    checks.push({ name: "RPC is Solana devnet", ok: false, detail: `genesis ${g}` });
    throw new Halt("UNAVAILABLE", "The configured RPC endpoint is not Solana devnet (genesis hash mismatch). Point the verifier at a devnet RPC.");
  }
  checks.push({ name: "RPC is Solana devnet", ok: true, detail: "genesis hash matches" });
}

function finish(status: VerificationStatus, reason: string, checks: Check[], extra: Partial<VerificationReport> = {}): VerificationReport {
  return { status, reason, checks, network: "solana:devnet", verifiedAt: new Date().toISOString(), ...extra };
}

export type VerifyCommitmentOptions = {
  /** Wallet the verifier independently expects to be the researcher. Defaults to the receipt's claim (weaker). */
  expectedAuthor?: string;
};

/**
 * Independently verify a commitment receipt against (optionally) the artifact bytes.
 * Never returns VERIFIED unless every local and on-chain check passed.
 */
export async function verifyCommitment(
  receiptInput: unknown,
  artifact: Uint8Array | null,
  rpc: SolanaReader,
  opts: VerifyCommitmentOptions = {},
): Promise<VerificationReport> {
  const checks: Check[] = [];
  let r: CommitmentReceipt;
  try {
    const parsed = parseReceipt(receiptInput);
    if (parsed.kind !== "commitment") throw new ReceiptError("this is an attestation receipt, not a commitment receipt");
    r = parsed;
    checks.push({ name: "Receipt well-formed", ok: true, detail: "schema v1, devnet" });
  } catch (e) {
    checks.push({ name: "Receipt well-formed", ok: false, detail: (e as Error).message });
    return finish("INVALID_RECEIPT", (e as Error).message, checks);
  }
  try {
    // ---- Local checks (no network) ----
    if (r.project.title !== undefined || r.project.description !== undefined) {
      const mh = await computeProjectMetaHash({ title: r.project.title ?? "", description: r.project.description ?? "" });
      if (mh !== r.project.metaHash) throw new Halt("INVALID_RECEIPT", "Public project title/description do not match the committed project metadata hash.");
      checks.push({ name: "Public project metadata matches hash", ok: true, detail: "" });
    }
    if (opts.expectedAuthor && opts.expectedAuthor !== r.author) {
      checks.push({ name: "Expected researcher wallet", ok: false, detail: `receipt says ${r.author}` });
      throw new Halt("INVALID_RECEIPT", "The receipt's author is not the researcher wallet you expected.");
    }
    if (r.author !== r.project.owner) throw new Halt("INVALID_RECEIPT", "Commitment author is not the project owner.");
    if (artifact) {
      if (!r.opening) throw new Halt("INVALID_RECEIPT", "This is a public receipt without opening material (salt). The researcher must disclose the full receipt to verify an artifact.");
      const expected = await computeCommitment({ projectId: r.project.id, type: r.type, artifactSha256: r.opening.artifactSha256, salt: r.opening.salt });
      if (expected !== r.commitment) {
        checks.push({ name: "Opening reproduces commitment", ok: false, detail: "" });
        throw new Halt("INVALID_RECEIPT", "The receipt's opening does not reproduce its commitment digest.");
      }
      checks.push({ name: "Opening reproduces commitment", ok: true, detail: "SHA-256 with domain separation" });
      const h = await sha256Hex(artifact);
      if (h !== r.opening.artifactSha256) {
        checks.push({ name: "Artifact matches commitment", ok: false, detail: `artifact SHA-256 ${h.slice(0, 16)}…` });
        throw new Halt("ARTIFACT_MISMATCH", "The file you selected is NOT the artifact that was committed (its SHA-256 differs). Even a one-byte change produces a mismatch.");
      }
      checks.push({ name: "Artifact matches commitment", ok: true, detail: `SHA-256 ${h.slice(0, 16)}…` });
    } else {
      checks.push({ name: "Artifact matches commitment", ok: null, detail: "no artifact supplied; only the on-chain record was checked" });
    }

    // ---- On-chain checks ----
    await checkNetwork(rpc, checks);
    const rec = await fetchRecord(rpc, r.signature, checks, "commitment");
    if (rec.memoText !== r.memo) {
      checks.push({ name: "On-chain payload matches receipt", ok: false, detail: rec.memoText });
      throw new Halt("INVALID_RECEIPT", "The on-chain memo does not match the receipt (different project, type, digest or references).");
    }
    checks.push({ name: "On-chain payload matches receipt", ok: true, detail: "project id, type, digest, references" });
    if (rec.signer !== r.author) {
      checks.push({ name: "Signed by researcher wallet", ok: false, detail: `actual signer ${rec.signer}` });
      throw new Halt("INVALID_RECEIPT", "The transaction was signed by a different wallet than the receipt claims.");
    }
    checks.push({ name: "Signed by researcher wallet", ok: true, detail: r.author });

    const proj = await fetchRecord(rpc, r.project.signature, checks, "project");
    if (proj.memo.kind !== "P" || proj.memo.projectId !== r.project.id || proj.memo.metaHash !== r.project.metaHash) {
      throw new Halt("INVALID_RECEIPT", "The project-creation transaction does not record this project id / metadata hash.");
    }
    if (proj.signer !== r.project.owner) throw new Halt("INVALID_RECEIPT", "The project was created by a different wallet than the receipt claims.");
    if (proj.slot > rec.slot) throw new Halt("INVALID_RECEIPT", "The commitment predates its project record.");
    checks.push({ name: "Project record matches", ok: true, detail: `created at slot ${proj.slot} by owner` });

    const note = opts.expectedAuthor ? "" : " Note: you did not supply an expected researcher wallet, so the author identity is the receipt's own claim; confirm it out-of-band.";
    return finish(
      "VERIFIED",
      (artifact
        ? "The artifact exactly matches a commitment recorded on Solana devnet by the stated wallet."
        : "The commitment record exists on Solana devnet, signed by the stated wallet. No artifact was checked.") + note,
      checks,
      { signature: r.signature, slot: rec.slot, blockTime: rec.blockTime, projectSlot: proj.slot },
    );
  } catch (e) {
    if (e instanceof Halt) return finish(e.status, e.message, checks, { signature: r.signature });
    if (e instanceof RpcError) return finish("UNAVAILABLE", e.message, checks, { signature: r.signature });
    return finish("UNAVAILABLE", `Unexpected verifier error: ${(e as Error).message}`, checks, { signature: r.signature });
  }
}

/** Verify a reviewer attestation receipt, including that its target is a genuine commitment of the same project. */
export async function verifyAttestation(
  receiptInput: unknown,
  rpc: SolanaReader,
  opts: { expectedReviewer?: string; report?: Uint8Array | null } = {},
): Promise<VerificationReport> {
  const checks: Check[] = [];
  let r: AttestationReceipt;
  try {
    const parsed = parseReceipt(receiptInput);
    if (parsed.kind !== "attestation") throw new ReceiptError("this is a commitment receipt, not an attestation receipt");
    r = parsed;
    checks.push({ name: "Receipt well-formed", ok: true, detail: "schema v1, devnet" });
  } catch (e) {
    checks.push({ name: "Receipt well-formed", ok: false, detail: (e as Error).message });
    return finish("INVALID_RECEIPT", (e as Error).message, checks);
  }
  try {
    if (opts.expectedReviewer && opts.expectedReviewer !== r.reviewer) throw new Halt("INVALID_RECEIPT", "The receipt's reviewer is not the wallet you expected.");
    if (opts.report) {
      const h = await sha256Hex(opts.report);
      if (r.reportSha256 === null) throw new Halt("INVALID_RECEIPT", "This attestation did not commit to a review report.");
      if (h !== r.reportSha256) throw new Halt("ARTIFACT_MISMATCH", "The review report file does not match the hash in the attestation.");
      checks.push({ name: "Review report matches hash", ok: true, detail: "" });
    }
    await checkNetwork(rpc, checks);
    const rec = await fetchRecord(rpc, r.signature, checks, "attestation");
    if (rec.memoText !== r.memo) throw new Halt("INVALID_RECEIPT", "The on-chain attestation memo does not match the receipt.");
    if (rec.signer !== r.reviewer) throw new Halt("INVALID_RECEIPT", "The attestation was signed by a different wallet than the receipt claims.");
    checks.push({ name: "Signed by reviewer wallet", ok: true, detail: r.reviewer });
    const target = await fetchRecord(rpc, r.target, checks, "target commitment");
    if (target.memo.kind !== "C" || target.memo.projectId !== r.projectId) {
      throw new Halt("INVALID_RECEIPT", "The attestation's target is not a commitment of this project.");
    }
    if (target.slot > rec.slot) throw new Halt("INVALID_RECEIPT", "The attestation predates its target commitment.");
    const self = target.signer === rec.signer;
    checks.push({
      name: "Independent reviewer",
      ok: !self,
      detail: self ? "SELF-ATTESTATION: reviewer wallet is the commitment author" : "reviewer wallet differs from author wallet",
    });
    return finish(
      "VERIFIED",
      (self ? "Authentic, but this is a SELF-ATTESTATION by the commitment's own author. " : "") +
        "This proves the reviewer wallet made this statement about this commitment. It does not prove the statement is scientifically correct.",
      checks,
      { signature: r.signature, slot: rec.slot, blockTime: rec.blockTime, selfAttestation: self },
    );
  } catch (e) {
    if (e instanceof Halt) return finish(e.status, e.message, checks, { signature: r.signature });
    return finish("UNAVAILABLE", `Unexpected verifier error: ${(e as Error).message}`, checks, { signature: r.signature });
  }
}
