import { DOMAIN, PROTOCOL_TAG, COMMITMENT_TYPES, VERDICTS, type CommitmentType, type Verdict } from "./constants";
import { concatBytes, fromHex, fromBase58, lenPrefixed, randomBytes, toHex, utf8, isBase58Signature } from "./encoding";

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const d = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return new Uint8Array(d);
}
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return toHex(await sha256(bytes));
}

const HEX64 = /^[0-9a-f]{64}$/;
const PROJECT_ID = /^[0-9a-f]{32}$/;

export const isHex64 = (s: unknown): s is string => typeof s === "string" && HEX64.test(s);
export const isProjectId = (s: unknown): s is string => typeof s === "string" && PROJECT_ID.test(s);
export const isCommitmentType = (s: unknown): s is CommitmentType =>
  typeof s === "string" && (COMMITMENT_TYPES as readonly string[]).includes(s);
export const isVerdict = (s: unknown): s is Verdict => typeof s === "string" && (VERDICTS as readonly string[]).includes(s);

/** 128-bit random nonce, lowercase hex. */
export function newNonce(): string {
  return toHex(randomBytes(16));
}
const HEX32 = /^[0-9a-f]{32}$/;
export const isNonce = (s: unknown): s is string => typeof s === "string" && HEX32.test(s);

/**
 * projectId = first 16 bytes of SHA-256("scienceseal:v1:project-id" || 0x00 || ownerPubkey[32] || nonce[16]).
 * The id is bound to its owner's key: nobody else can create a valid project record for someone else's id.
 */
export async function deriveProjectId(ownerBase58: string, nonce: string): Promise<string> {
  if (!isNonce(nonce)) throw new Error("invalid project nonce");
  const owner = fromBase58(ownerBase58);
  if (owner.length !== 32) throw new Error("invalid owner");
  return (await sha256Hex(concatBytes(utf8(DOMAIN.projectId), new Uint8Array([0]), owner, fromHex(nonce)))).slice(0, 32);
}
/** 256-bit random salt, lowercase hex. Protects low-entropy artifacts from guessing attacks. */
export function newSalt(): string {
  return toHex(randomBytes(32));
}

/**
 * commitment = SHA-256( "scienceseal:v1:commitment" || 0x00 || LP(projectId) || LP(type) || artifactSha256[32] || salt[32] )
 * LP(x) = 2-byte big-endian length || UTF-8 bytes.
 * Binding projectId and type into the digest prevents cross-project and cross-type substitution.
 */
export async function computeCommitment(args: {
  projectId: string;
  type: CommitmentType;
  artifactSha256: string;
  salt: string;
}): Promise<string> {
  if (!isProjectId(args.projectId)) throw new Error("invalid projectId");
  if (!isCommitmentType(args.type)) throw new Error("invalid commitment type");
  if (!isHex64(args.artifactSha256)) throw new Error("invalid artifactSha256");
  if (!isHex64(args.salt)) throw new Error("invalid salt");
  const pre = concatBytes(
    utf8(DOMAIN.commitment),
    new Uint8Array([0]),
    lenPrefixed(utf8(args.projectId)),
    lenPrefixed(utf8(args.type)),
    fromHex(args.artifactSha256),
    fromHex(args.salt),
  );
  return sha256Hex(pre);
}

/** Salted hash of the project's metadata, so a (possibly confidential) title is bound without being published or guessable. */
export async function computeProjectMetaHash(meta: { title: string; description: string; salt: string }): Promise<string> {
  if (!isHex64(meta.salt)) throw new Error("invalid metadata salt");
  return sha256Hex(
    concatBytes(utf8(DOMAIN.projectMeta), new Uint8Array([0]), lenPrefixed(utf8(meta.title)), lenPrefixed(utf8(meta.description)), fromHex(meta.salt)),
  );
}

/** Deterministic 32-byte "project tag" address. Every ScienceSeal tx for a project references it, so the project's on-chain history can be discovered with getSignaturesForAddress without any ScienceSeal server. */
export async function projectTagBytes(projectId: string): Promise<Uint8Array> {
  if (!isProjectId(projectId)) throw new Error("invalid projectId");
  return sha256(concatBytes(utf8(DOMAIN.projectTag), new Uint8Array([0]), utf8(projectId)));
}

// ---------------- Memo payloads ----------------
// Pipe-separated UTF-8, fixed field order, every field strictly validated. "-" means "none".

export type ProjectMemo = { kind: "P"; projectId: string; nonce: string; metaHash: string };
export type CommitmentMemo = {
  kind: "C";
  projectId: string;
  type: CommitmentType;
  commitment: string;
  prev: string | null;
  amends: string | null;
};
export type AttestationMemo = {
  kind: "A";
  projectId: string;
  target: string;
  verdict: Verdict;
  reportSha256: string | null;
};
export type Memo = ProjectMemo | CommitmentMemo | AttestationMemo;

const opt = (s: string | null) => (s === null ? "-" : s);

export function encodeMemo(m: Memo): string {
  switch (m.kind) {
    case "P":
      if (!isProjectId(m.projectId) || !isNonce(m.nonce) || !isHex64(m.metaHash)) throw new Error("invalid project memo");
      return [PROTOCOL_TAG, "P", m.projectId, m.nonce, m.metaHash].join("|");
    case "C":
      if (!isProjectId(m.projectId) || !isCommitmentType(m.type) || !isHex64(m.commitment)) throw new Error("invalid commitment memo");
      if (m.prev !== null && !isBase58Signature(m.prev)) throw new Error("invalid prev");
      if (m.amends !== null && !isBase58Signature(m.amends)) throw new Error("invalid amends");
      return [PROTOCOL_TAG, "C", m.projectId, m.type, m.commitment, opt(m.prev), opt(m.amends)].join("|");
    case "A":
      if (!isProjectId(m.projectId) || !isBase58Signature(m.target) || !isVerdict(m.verdict)) throw new Error("invalid attestation memo");
      if (m.reportSha256 !== null && !isHex64(m.reportSha256)) throw new Error("invalid report hash");
      return [PROTOCOL_TAG, "A", m.projectId, m.target, m.verdict, opt(m.reportSha256)].join("|");
  }
}

/** Strict parser. Returns null for anything that is not a well-formed ScienceSeal v1 memo. */
export function parseMemo(s: string): Memo | null {
  if (typeof s !== "string" || s.length > 600) return null;
  const f = s.split("|");
  if (f[0] !== PROTOCOL_TAG) return null;
  const none = (x: string) => (x === "-" ? null : x);
  try {
    let m: Memo;
    if (f[1] === "P" && f.length === 5) m = { kind: "P", projectId: f[2], nonce: f[3], metaHash: f[4] };
    else if (f[1] === "C" && f.length === 7)
      m = { kind: "C", projectId: f[2], type: f[3] as CommitmentType, commitment: f[4], prev: none(f[5]), amends: none(f[6]) };
    else if (f[1] === "A" && f.length === 6)
      m = { kind: "A", projectId: f[2], target: f[3], verdict: f[4] as Verdict, reportSha256: none(f[5]) };
    else return null;
    // Round-trip through the encoder: rejects any non-canonical form.
    return encodeMemo(m) === s ? m : null;
  } catch {
    return null;
  }
}
