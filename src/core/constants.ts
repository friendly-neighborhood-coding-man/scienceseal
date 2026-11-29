/** ScienceSeal protocol constants (schema v1). Changing any value here is a breaking protocol change. */

export const PROTOCOL_TAG = "scienceseal:v1";
export const RECEIPT_SCHEMA = "scienceseal.receipt.v1";

/** Domain-separation labels. Each hash use gets its own label so digests can never be confused across contexts. */
export const DOMAIN = {
  commitment: "scienceseal:v1:commitment",
  projectMeta: "scienceseal:v1:project-meta",
  projectId: "scienceseal:v1:project-id",
  projectTag: "scienceseal:v1:project-tag",
} as const;

/** Official SPL Memo program (v2). */
export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
export const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";

export const NETWORKS = {
  devnet: {
    cluster: "devnet",
    /** CAIP-2 chain id for Solana Devnet. */
    chainId: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
    genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
    defaultRpc: "https://api.devnet.solana.com",
    explorerSuffix: "?cluster=devnet",
  },
} as const;
export type NetworkInfo = (typeof NETWORKS)["devnet"];

export const COMMITMENT_TYPES = ["hypothesis", "protocol", "evaluation_criteria", "prediction", "result"] as const;
export type CommitmentType = (typeof COMMITMENT_TYPES)[number];

export const COMMITMENT_TYPE_LABELS: Record<CommitmentType, string> = {
  hypothesis: "Hypothesis",
  protocol: "Experimental protocol",
  evaluation_criteria: "Evaluation criteria",
  prediction: "Prediction",
  result: "Result",
};

export const VERDICTS = [
  "integrity_verified",
  "replication_attempted",
  "replication_succeeded",
  "replication_failed",
  "inconclusive",
] as const;
export type Verdict = (typeof VERDICTS)[number];

export const VERDICT_LABELS: Record<Verdict, string> = {
  integrity_verified: "Reviewer states: artifact integrity checked",
  replication_attempted: "Reviewer states: replication attempted",
  replication_succeeded: "Reviewer reports: replication successful",
  replication_failed: "Reviewer reports: replication unsuccessful",
  inconclusive: "Reviewer reports: inconclusive",
};

/** Solana legacy transaction size limit (bytes). */
export const MAX_TX_BYTES = 1232;
/** Hard cap on artifact size accepted by the reference UI/CLI (hashing is local; this only bounds memory use). */
export const MAX_ARTIFACT_BYTES = 200 * 1024 * 1024;
/** Max receipt JSON accepted for import. */
export const MAX_RECEIPT_BYTES = 64 * 1024;

export function explorerTxUrl(signature: string, net: NetworkInfo = NETWORKS.devnet): string {
  return `https://explorer.solana.com/tx/${signature}${net.explorerSuffix}`;
}
export function explorerAddressUrl(address: string, net: NetworkInfo = NETWORKS.devnet): string {
  return `https://explorer.solana.com/address/${address}${net.explorerSuffix}`;
}
