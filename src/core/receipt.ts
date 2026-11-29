import { NETWORKS, RECEIPT_SCHEMA, MAX_RECEIPT_BYTES, type CommitmentType, type Verdict } from "./constants";
import { encodeMemo, isCommitmentType, isHex64, isProjectId, isVerdict } from "./commitment";
import { isBase58PublicKey, isBase58Signature } from "./encoding";

export type NetworkRef = { cluster: "devnet"; chainId: string; genesisHash: string };

export type ProjectRef = {
  id: string;
  owner: string;
  /** Signature of the project-creation transaction. */
  signature: string;
  metaHash: string;
  /** Optional public metadata. If present, the verifier checks it hashes to metaHash. */
  title?: string;
  description?: string;
};

/** Private opening material. Anyone holding it plus the artifact can link the artifact to the on-chain commitment. */
export type Opening = { artifactSha256: string; salt: string; byteLength?: number; fileName?: string };

export type CommitmentReceipt = {
  schema: typeof RECEIPT_SCHEMA;
  kind: "commitment";
  network: NetworkRef;
  project: ProjectRef;
  type: CommitmentType;
  commitment: string;
  prev: string | null;
  amends: string | null;
  author: string;
  signature: string;
  memo: string;
  /** Informational only. The verifier re-reads slot/blockTime from the chain. */
  slot?: number | null;
  blockTime?: number | null;
  /** Free-text public label (never on-chain; treat as untrusted). */
  label?: string;
  opening?: Opening;
};

export type AttestationReceipt = {
  schema: typeof RECEIPT_SCHEMA;
  kind: "attestation";
  network: NetworkRef;
  projectId: string;
  target: string;
  verdict: Verdict;
  reportSha256: string | null;
  reviewer: string;
  signature: string;
  memo: string;
  slot?: number | null;
  blockTime?: number | null;
};

export type Receipt = CommitmentReceipt | AttestationReceipt;

export class ReceiptError extends Error {}

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function only(o: Record<string, unknown>, allowed: string[], where: string) {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) throw new ReceiptError(`unexpected field "${k}" in ${where}`);
}
function req(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new ReceiptError(msg);
}
const optNum = (x: unknown) => x === undefined || x === null || (typeof x === "number" && Number.isSafeInteger(x) && x >= 0);
const optStr = (x: unknown, max: number) => x === undefined || (typeof x === "string" && x.length <= max);

function checkNetwork(n: unknown): NetworkRef {
  req(isObj(n), "network missing");
  only(n, ["cluster", "chainId", "genesisHash"], "network");
  const d = NETWORKS.devnet;
  req(n.cluster === "devnet", `unsupported network "${String(n.cluster)}" (only Solana devnet is supported)`);
  req(n.chainId === d.chainId && n.genesisHash === d.genesisHash, "network identifiers do not match Solana devnet");
  return n as NetworkRef;
}

/** Strictly validate an untrusted receipt object (or JSON text). Throws ReceiptError with a human-readable reason. */
export function parseReceipt(input: unknown): Receipt {
  let r: unknown = input;
  if (typeof input === "string") {
    req(input.length <= MAX_RECEIPT_BYTES, "receipt too large");
    try {
      r = JSON.parse(input);
    } catch {
      throw new ReceiptError("receipt is not valid JSON");
    }
  }
  req(isObj(r), "receipt must be a JSON object");
  req(r.schema === RECEIPT_SCHEMA, `unsupported receipt schema (expected ${RECEIPT_SCHEMA})`);
  checkNetwork(r.network);
  req(optNum(r.slot) && optNum(r.blockTime), "slot/blockTime must be non-negative integers");

  if (r.kind === "commitment") {
    only(r, ["schema", "kind", "network", "project", "type", "commitment", "prev", "amends", "author", "signature", "memo", "slot", "blockTime", "label", "opening"], "receipt");
    const p = r.project;
    req(isObj(p), "project missing");
    only(p, ["id", "owner", "signature", "metaHash", "title", "description"], "project");
    req(isProjectId(p.id), "invalid project id");
    req(isBase58PublicKey(p.owner), "invalid project owner");
    req(isBase58Signature(p.signature), "invalid project signature");
    req(isHex64(p.metaHash), "invalid project metaHash");
    req(optStr(p.title, 300) && optStr(p.description, 4000), "invalid project title/description");
    req(isCommitmentType(r.type), "invalid commitment type");
    req(isHex64(r.commitment), "invalid commitment digest");
    req(r.prev === null || isBase58Signature(r.prev), "invalid prev reference");
    req(r.amends === null || isBase58Signature(r.amends), "invalid amends reference");
    req(isBase58PublicKey(r.author), "invalid author");
    req(isBase58Signature(r.signature), "invalid transaction signature");
    req(typeof r.memo === "string", "memo missing");
    req(optStr(r.label, 300), "invalid label");
    if (r.opening !== undefined) {
      const o = r.opening;
      req(isObj(o), "invalid opening");
      only(o, ["artifactSha256", "salt", "byteLength", "fileName"], "opening");
      req(isHex64(o.artifactSha256) && isHex64(o.salt), "invalid opening digest/salt");
      req(optNum(o.byteLength) && optStr(o.fileName, 300), "invalid opening metadata");
    }
    const expectMemo = encodeMemo({
      kind: "C",
      projectId: p.id,
      type: r.type,
      commitment: r.commitment,
      prev: r.prev as string | null,
      amends: r.amends as string | null,
    });
    req(r.memo === expectMemo, "memo field is inconsistent with the receipt's other fields");
    return r as unknown as CommitmentReceipt;
  }
  if (r.kind === "attestation") {
    only(r, ["schema", "kind", "network", "projectId", "target", "verdict", "reportSha256", "reviewer", "signature", "memo", "slot", "blockTime"], "receipt");
    req(isProjectId(r.projectId), "invalid project id");
    req(isBase58Signature(r.target), "invalid target signature");
    req(isVerdict(r.verdict), "invalid verdict");
    req(r.reportSha256 === null || isHex64(r.reportSha256), "invalid report hash");
    req(isBase58PublicKey(r.reviewer), "invalid reviewer");
    req(isBase58Signature(r.signature), "invalid transaction signature");
    const expectMemo = encodeMemo({ kind: "A", projectId: r.projectId, target: r.target, verdict: r.verdict, reportSha256: r.reportSha256 as string | null });
    req(r.memo === expectMemo, "memo field is inconsistent with the receipt's other fields");
    return r as unknown as AttestationReceipt;
  }
  throw new ReceiptError('receipt kind must be "commitment" or "attestation"');
}

/** Public receipt: everything except the private opening (salt + artifact hash). Safe to publish before disclosure. */
export function toPublicReceipt(r: CommitmentReceipt): CommitmentReceipt {
  const { opening: _o, ...pub } = r;
  return pub;
}

export function devnetRef(): NetworkRef {
  const d = NETWORKS.devnet;
  return { cluster: "devnet", chainId: d.chainId, genesisHash: d.genesisHash };
}
