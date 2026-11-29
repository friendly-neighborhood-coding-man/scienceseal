/** Re-run independent verification of the saved devnet evidence (no new transactions). Usage: npx tsx scripts/devnet-reverify.ts [dir] */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { JsonRpcReader, NETWORKS, verifyCommitment, verifyAttestation, buildTimeline } from "../src/core";

const dir = process.argv[2] ?? "docs/devnet-evidence";
const rpc = new JsonRpcReader(process.env.SCIENCESEAL_RPC ?? NETWORKS.devnet.defaultRpc);
const j = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));

async function main() {
  const protocol = j("protocol.receipt.json");
  const summary = j("SUMMARY.json");
  const original = readFileSync("examples/synthetic/protocol.md");
  const tampered = Buffer.concat([original, Buffer.from("\n- (edited after the fact) primary metric changed to accuracy\n")]);
  const out: Record<string, unknown> = {};
  out.verify_unchanged_protocol = await verifyCommitment(protocol, original, rpc, { expectedAuthor: summary.researcher });
  out.verify_modified_protocol = await verifyCommitment(protocol, tampered, rpc, { expectedAuthor: summary.researcher });
  out.verify_wrong_expected_signer = await verifyCommitment(protocol, original, rpc, { expectedAuthor: summary.reviewer });
  out.verify_prediction = await verifyCommitment(j("prediction.receipt.json"), readFileSync("examples/synthetic/predictions.json"), rpc, { expectedAuthor: summary.researcher });
  out.verify_prediction_corrected = await verifyCommitment(j("prediction-corrected.receipt.json"), readFileSync("examples/synthetic/predictions-corrected.json"), rpc, { expectedAuthor: summary.researcher });
  out.verify_public_receipt_record_only = await verifyCommitment(j("protocol.public-receipt.json"), null, rpc, { expectedAuthor: summary.researcher });
  out.verify_attestation = await verifyAttestation(j("attestation.receipt.json"), rpc, { expectedReviewer: summary.reviewer, report: readFileSync("examples/synthetic/review-report.md") });
  out.verify_self_attestation = await verifyAttestation(j("self-attestation.receipt.json"), rpc);
  out.timeline = await buildTimeline(rpc, summary.projectId);
  writeFileSync(join(dir, "verification-results.json"), JSON.stringify(out, null, 2));
  const statuses: Record<string, string> = {};
  for (const [k, v] of Object.entries(out)) if (k !== "timeline") statuses[k] = `${(v as any).status}${(v as any).selfAttestation ? " (self-attestation)" : ""}${(v as any).supersededBy?.length ? " (corrected later)" : ""}${(v as any).scope === "record" ? " (record only)" : ""}`;
  const tl = out.timeline as any;
  statuses.timeline = tl.events.map((e: any) => `${e.role}${e.memo.kind === "C" ? ":" + e.memo.type : ""}:${e.standing}${e.supersededBy ? "(superseded)" : ""}${e.selfAttestation ? "(self)" : ""}`).join(", ") + ` | fetchFailures=${tl.fetchFailures}`;
  summary.statuses = statuses;
  summary.reverifiedAt = new Date().toISOString();
  writeFileSync(join(dir, "SUMMARY.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(statuses, null, 2));
}
main();
