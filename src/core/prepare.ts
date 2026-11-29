import { computeCommitment, computeProjectMetaHash, encodeMemo, newProjectId, newSalt, sha256Hex } from "./commitment";
import type { CommitmentType, Verdict } from "./constants";
import { devnetRef, type AttestationReceipt, type CommitmentReceipt, type ProjectRef } from "./receipt";
import { RECEIPT_SCHEMA } from "./constants";

/** Prepare a new project: id, metadata hash and the memo to record. */
export async function prepareProject(meta: { title: string; description?: string }) {
  const id = newProjectId();
  const metaHash = await computeProjectMetaHash({ title: meta.title, description: meta.description ?? "" });
  return { id, metaHash, memo: encodeMemo({ kind: "P", projectId: id, metaHash }) };
}

/** Prepare a commitment entirely locally: hash artifact bytes, draw a salt, derive the commitment and memo. */
export async function prepareCommitment(args: {
  projectId: string;
  type: CommitmentType;
  artifact: Uint8Array;
  prev?: string | null;
  amends?: string | null;
  salt?: string;
}) {
  const artifactSha256 = await sha256Hex(args.artifact);
  const salt = args.salt ?? newSalt();
  const commitment = await computeCommitment({ projectId: args.projectId, type: args.type, artifactSha256, salt });
  const memo = encodeMemo({ kind: "C", projectId: args.projectId, type: args.type, commitment, prev: args.prev ?? null, amends: args.amends ?? null });
  return { artifactSha256, salt, commitment, memo, byteLength: args.artifact.length };
}

export function makeCommitmentReceipt(a: {
  project: ProjectRef;
  type: CommitmentType;
  prepared: Awaited<ReturnType<typeof prepareCommitment>>;
  prev: string | null;
  amends: string | null;
  author: string;
  signature: string;
  slot?: number | null;
  blockTime?: number | null;
  fileName?: string;
  label?: string;
}): CommitmentReceipt {
  const r: CommitmentReceipt = {
    schema: RECEIPT_SCHEMA,
    kind: "commitment",
    network: devnetRef(),
    project: a.project,
    type: a.type,
    commitment: a.prepared.commitment,
    prev: a.prev,
    amends: a.amends,
    author: a.author,
    signature: a.signature,
    memo: a.prepared.memo,
    slot: a.slot ?? null,
    blockTime: a.blockTime ?? null,
    opening: { artifactSha256: a.prepared.artifactSha256, salt: a.prepared.salt, byteLength: a.prepared.byteLength },
  };
  if (a.fileName) r.opening!.fileName = a.fileName;
  if (a.label) r.label = a.label;
  return r;
}

export async function prepareAttestation(a: { projectId: string; target: string; verdict: Verdict; report?: Uint8Array | null }) {
  const reportSha256 = a.report ? await sha256Hex(a.report) : null;
  return { reportSha256, memo: encodeMemo({ kind: "A", projectId: a.projectId, target: a.target, verdict: a.verdict, reportSha256 }) };
}

export function makeAttestationReceipt(a: {
  projectId: string;
  target: string;
  verdict: Verdict;
  reportSha256: string | null;
  memo: string;
  reviewer: string;
  signature: string;
  slot?: number | null;
  blockTime?: number | null;
}): AttestationReceipt {
  return {
    schema: RECEIPT_SCHEMA,
    kind: "attestation",
    network: devnetRef(),
    projectId: a.projectId,
    target: a.target,
    verdict: a.verdict,
    reportSha256: a.reportSha256,
    reviewer: a.reviewer,
    signature: a.signature,
    memo: a.memo,
    slot: a.slot ?? null,
    blockTime: a.blockTime ?? null,
  };
}
