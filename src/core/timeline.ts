import { fetchRecord, type OnchainRecord } from "./verify";
import type { SolanaReader } from "./rpc";
import { projectTagAddress } from "./tx";
import { deriveProjectId } from "./commitment";
import { NETWORKS } from "./constants";

export type TimelineEvent = OnchainRecord & {
  role: "project" | "commitment" | "attestation";
  /** "valid" events passed all checks; others are shown but clearly flagged. */
  standing: "valid" | "ignored";
  notes: string[];
  supersededBy?: string;
  selfAttestation?: boolean;
};

export type Timeline = {
  projectId: string;
  owner: string | null;
  nonce: string | null;
  tagAddress: string;
  events: TimelineEvent[];
  warnings: string[];
  /** Records the RPC listed but that could not be fetched (network); the timeline is unreliable if > 0. */
  fetchFailures: number;
  complete: false; // never claimed
};

const MAX_RECORDS = 5000;

/**
 * Discover a project's on-chain history directly from Solana (no ScienceSeal server) using the project tag address,
 * independently re-parse every transaction, and classify each record.
 *
 * Ownership does not depend on ordering or on who wrote first: a project record is genuine only if its
 * signer S and nonce satisfy projectId = H(S, nonce). Anyone can write to the tag address; such records are flagged.
 */
export async function buildTimeline(
  rpc: SolanaReader,
  projectId: string,
  opts: { expectedOwner?: string; nonce?: string; maxRecords?: number } = {},
): Promise<Timeline> {
  const tagAddress = await projectTagAddress(projectId);
  const warnings: string[] = [
    "This timeline lists the records this RPC returned for the project. It cannot prove that no other experiments were run or that nothing was withheld off-chain.",
  ];
  const g = await rpc.getGenesisHash();
  if (g !== NETWORKS.devnet.genesisHash) throw new Error("RPC is not Solana devnet");

  // Paginate to the oldest record (newest-first API).
  const sigs: { signature: string; err: unknown }[] = [];
  let before: string | undefined;
  const cap = opts.maxRecords ?? MAX_RECORDS;
  for (;;) {
    const page = await rpc.getSignaturesForAddress(tagAddress, 1000, before);
    sigs.push(...page);
    if (page.length < 1000) break;
    before = page[page.length - 1].signature;
    if (sigs.length >= cap) {
      warnings.push(`Stopped after ${sigs.length} indexed transactions (possible spam); older records were not read.`);
      break;
    }
  }

  const recs: OnchainRecord[] = [];
  let fetchFailures = 0;
  for (const s of sigs) {
    if (s.err) continue;
    try {
      const rec = await fetchRecord(rpc, s.signature, [], "record");
      if (rec.memo.projectId === projectId) recs.push(rec);
    } catch (e) {
      const status = (e as { status?: string }).status;
      if (status === "UNAVAILABLE" || status === "PENDING" || status === "TX_NOT_FOUND") fetchFailures++;
      // INVALID_RECEIPT here means "not a well-formed ScienceSeal record": skip it.
    }
  }
  if (fetchFailures) warnings.push(`${fetchFailures} indexed transaction(s) could not be read (network). This timeline may be missing records; reload later.`);
  // Order by slot; within a slot, project records first.
  const rank = (k: string) => (k === "P" ? 0 : k === "C" ? 1 : 2);
  recs.sort((a, b) => a.slot - b.slot || rank(a.memo.kind) - rank(b.memo.kind));

  // Determine the genuine owner from derivation, never from ordering.
  let owner: string | null = null;
  let nonce: string | null = opts.nonce ?? null;
  for (const r of recs) {
    if (r.memo.kind !== "P") continue;
    if ((await deriveProjectId(r.signer, r.memo.nonce)) === projectId) {
      owner = r.signer;
      nonce = r.memo.nonce;
      break;
    }
  }
  if (!owner && opts.expectedOwner && opts.nonce && (await deriveProjectId(opts.expectedOwner, opts.nonce)) === projectId) {
    owner = opts.expectedOwner;
    warnings.push("The project-creation record was not found in the index; owner taken from your receipt (verified by derivation).");
  }
  if (opts.expectedOwner && owner && opts.expectedOwner !== owner) warnings.push("The project owner differs from the wallet you expected.");
  if (!owner) warnings.push("No genuine project-creation record found; no records can be trusted.");

  const events: TimelineEvent[] = [];
  const validCommitments = new Map<string, TimelineEvent>();
  for (const r of recs) {
    const notes: string[] = [];
    if (r.memo.kind === "P") {
      const ok = r.signer === owner && r.memo.nonce === nonce;
      events.push({ ...r, role: "project", standing: ok ? "valid" : "ignored", notes: ok ? [] : ["Ignored: not the project's genuine creation record (wrong owner)."] });
    } else if (r.memo.kind === "C") {
      const ok = owner !== null && r.signer === owner;
      if (!ok) notes.push("Ignored: not signed by the project owner (anyone can write to a public address).");
      const m = r.memo;
      if (ok && m.prev && !validCommitments.has(m.prev)) notes.push("Previous-commitment reference not found among earlier valid records.");
      if (ok && m.amends) {
        const target = validCommitments.get(m.amends);
        if (target) {
          target.supersededBy = r.signature;
          notes.push("Correction/amendment of an earlier record (which remains on-chain).");
        } else notes.push("Amends a record that was not found among earlier valid records.");
      }
      const ev: TimelineEvent = { ...r, role: "commitment", standing: ok ? "valid" : "ignored", notes };
      if (ok) validCommitments.set(r.signature, ev);
      events.push(ev);
    } else {
      const target = validCommitments.get(r.memo.target);
      const ok = !!target;
      if (!ok) notes.push("Ignored: target is not a valid earlier commitment by the project owner.");
      const self = owner !== null && r.signer === owner;
      if (self) notes.push("SELF-ATTESTATION by the project owner: not independent.");
      notes.push("A signed statement by the reviewer wallet, not proof that the statement is scientifically correct.");
      events.push({ ...r, role: "attestation", standing: ok ? "valid" : "ignored", notes, selfAttestation: self });
    }
  }
  return { projectId, owner, nonce: owner ? nonce : null, tagAddress, events, warnings, fetchFailures, complete: false };
}
