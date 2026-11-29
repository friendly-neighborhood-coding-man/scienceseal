import { fetchRecord, type OnchainRecord } from "./verify";
import type { SolanaReader } from "./rpc";
import { projectTagAddress } from "./tx";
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
  tagAddress: string;
  events: TimelineEvent[];
  warnings: string[];
  complete: false; // never claimed; see notes
};

/**
 * Discover a project's on-chain history directly from Solana (no ScienceSeal server) using the project tag address,
 * independently re-parse every transaction, and classify each record.
 * Anyone can write to a tag address, so records not signed by the project owner are flagged, not trusted.
 */
export async function buildTimeline(rpc: SolanaReader, projectId: string, opts: { expectedOwner?: string; limit?: number } = {}): Promise<Timeline> {
  const tagAddress = await projectTagAddress(projectId);
  const warnings: string[] = [
    "This timeline lists the records this RPC returned for the project. It cannot prove that no other experiments were run or that nothing was withheld off-chain.",
  ];
  const g = await rpc.getGenesisHash();
  if (g !== NETWORKS.devnet.genesisHash) throw new Error("RPC is not Solana devnet");
  const sigs = await rpc.getSignaturesForAddress(tagAddress, opts.limit ?? 200);
  if (sigs.length >= (opts.limit ?? 200)) warnings.push("Result limit reached; older records may be missing.");
  const recs: OnchainRecord[] = [];
  for (const s of sigs) {
    if (s.err) continue;
    try {
      const rec = await fetchRecord(rpc, s.signature, [], "record");
      if (rec.memo.projectId === projectId) recs.push(rec);
    } catch {
      /* non-ScienceSeal or malformed tx at the tag address: skip */
    }
  }
  recs.sort((a, b) => a.slot - b.slot);
  const projects = recs.filter((r) => r.memo.kind === "P");
  let owner: string | null = opts.expectedOwner ?? projects[0]?.signer ?? null;
  if (!opts.expectedOwner && projects.length > 1) warnings.push("Multiple project-creation records exist; the earliest one defines the owner.");
  if (!owner) warnings.push("No project-creation record found.");

  const events: TimelineEvent[] = [];
  const validCommitments = new Map<string, TimelineEvent>();
  let projectSeen = false;
  for (const r of recs) {
    const notes: string[] = [];
    if (r.memo.kind === "P") {
      const ok = r.signer === owner && !projectSeen;
      if (ok) projectSeen = true;
      events.push({ ...r, role: "project", standing: ok ? "valid" : "ignored", notes: ok ? [] : ["Not the canonical project record"] });
    } else if (r.memo.kind === "C") {
      let ok = r.signer === owner && projectSeen;
      if (!ok) notes.push("Ignored: not signed by the project owner (anyone can write to a public address).");
      const m = r.memo;
      if (ok && m.prev && !validCommitments.has(m.prev)) {
        notes.push("Previous-commitment reference not found among earlier valid records.");
      }
      if (ok && m.amends) {
        const target = validCommitments.get(m.amends);
        if (target) {
          target.supersededBy = r.signature;
          notes.push(`Correction/amendment of an earlier record (which remains on-chain).`);
        } else notes.push("Amends a record that was not found among earlier valid records.");
      }
      const ev: TimelineEvent = { ...r, role: "commitment", standing: ok ? "valid" : "ignored", notes };
      if (ok) validCommitments.set(r.signature, ev);
      events.push(ev);
    } else {
      const target = validCommitments.get(r.memo.target);
      const ok = !!target;
      if (!ok) notes.push("Ignored: target is not a valid earlier commitment of this project.");
      const self = r.signer === owner;
      if (self) notes.push("SELF-ATTESTATION by the project owner: not independent.");
      notes.push("A signed statement by the reviewer wallet, not proof that the statement is scientifically correct.");
      events.push({ ...r, role: "attestation", standing: ok ? "valid" : "ignored", notes, selfAttestation: self });
    }
  }
  return { projectId, owner, tagAddress, events, warnings, complete: false };
}
