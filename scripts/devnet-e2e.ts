/**
 * Real Solana DEVNET end-to-end run with two disposable, freshly generated wallets.
 * Keys live only in memory (or in $SCIENCESEAL_KEY_DIR outside the repo) and are never written to the repository.
 * Usage: npx tsx scripts/devnet-e2e.ts [outDir]
 */
import { Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction } from "@solana/web3.js";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  NETWORKS, JsonRpcReader, buildRecordTx, sendAndFinalize, prepareProject, prepareCommitment, makeCommitmentReceipt,
  prepareAttestation, makeAttestationReceipt, verifyCommitment, verifyAttestation, buildTimeline, explorerTxUrl, toPublicReceipt, makeProjectRef,
  type ProjectRef, type CommitmentType,
} from "../src/core";

const RPC = process.env.SCIENCESEAL_RPC ?? NETWORKS.devnet.defaultRpc;
const out = process.argv[2] ?? "docs/devnet-evidence";
const keyDir = process.env.SCIENCESEAL_KEY_DIR;
const conn = new Connection(RPC, "confirmed");
const reader = new JsonRpcReader(RPC);
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

function loadOrMake(name: string): Keypair {
  if (keyDir) {
    const p = join(keyDir, `${name}.json`);
    if (existsSync(p)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
    const k = Keypair.generate();
    mkdirSync(keyDir, { recursive: true });
    writeFileSync(p, JSON.stringify(Array.from(k.secretKey)), { mode: 0o600 });
    return k;
  }
  return Keypair.generate();
}

async function fund(k: Keypair, sol: number) {
  const bal = await conn.getBalance(k.publicKey);
  if (bal >= sol * LAMPORTS_PER_SOL * 0.5) return log("balance ok", k.publicKey.toBase58(), bal);
  log("requesting devnet airdrop for", k.publicKey.toBase58());
  const sig = await conn.requestAirdrop(k.publicKey, sol * LAMPORTS_PER_SOL);
  const bh = await conn.getLatestBlockhash();
  await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
  log("airdrop ok", sig);
}

async function record(k: Keypair, projectId: string, memo: string) {
  const { blockhash } = await conn.getLatestBlockhash("finalized");
  const tx = await buildRecordTx({ author: k.publicKey.toBase58(), projectId, memo, recentBlockhash: blockhash });
  tx.sign(k);
  const sig = await sendAndFinalize(conn, tx, (s) => log("  ", s), 120000);
  const t = await conn.getTransaction(sig, { commitment: "finalized", maxSupportedTransactionVersion: 0 });
  log("finalized", sig, "slot", t?.slot);
  return { sig, slot: t?.slot ?? null, blockTime: t?.blockTime ?? null };
}

async function main() {
  mkdirSync(out, { recursive: true });
  const researcher = loadOrMake("researcher");
  const reviewer = loadOrMake("reviewer");
  log("researcher", researcher.publicKey.toBase58(), "reviewer", reviewer.publicKey.toBase58());
  await fund(researcher, 1);
  // Fund the reviewer from the researcher to avoid a second airdrop (devnet faucet is rate-limited).
  if ((await conn.getBalance(reviewer.publicKey)) < 0.01 * LAMPORTS_PER_SOL) {
    const { blockhash } = await conn.getLatestBlockhash("finalized");
    const t = new Transaction({ feePayer: researcher.publicKey, recentBlockhash: blockhash }).add(
      SystemProgram.transfer({ fromPubkey: researcher.publicKey, toPubkey: reviewer.publicKey, lamports: 0.02 * LAMPORTS_PER_SOL }),
    );
    t.sign(researcher);
    await sendAndFinalize(conn, t, undefined, 120000);
    log("funded reviewer");
  }

  const title = "SYNTHETIC: label smoothing and calibration (ScienceSeal devnet demo)";
  const description = "Synthetic example project created by the automated ScienceSeal devnet E2E script.";
  const pp = await prepareProject({ owner: researcher.publicKey.toBase58(), title, description });
  const p = await record(researcher, pp.id, pp.memo);
  const project: ProjectRef = makeProjectRef(pp, researcher.publicKey.toBase58(), p.sig, true);

  const receipts: Record<string, unknown> = {};
  async function commit(name: string, file: string, type: CommitmentType, prev: string | null, amends: string | null) {
    const bytes = readFileSync(file);
    const prep = await prepareCommitment({ projectId: pp.id, type, artifact: bytes, prev, amends });
    const r = await record(researcher, pp.id, prep.memo);
    const receipt = makeCommitmentReceipt({ project, type, prepared: prep, prev, amends, author: project.owner, signature: r.sig, slot: r.slot, blockTime: r.blockTime, fileName: file.split("/").pop() });
    receipts[name] = receipt;
    writeFileSync(join(out, `${name}.receipt.json`), JSON.stringify(receipt, null, 2));
    writeFileSync(join(out, `${name}.public-receipt.json`), JSON.stringify(toPublicReceipt(receipt), null, 2));
    return { receipt, bytes };
  }
  const protocol = await commit("protocol", "examples/synthetic/protocol.md", "protocol", null, null);
  const prediction = await commit("prediction", "examples/synthetic/predictions.json", "prediction", protocol.receipt.signature, null);
  const corrected = await commit("prediction-corrected", "examples/synthetic/predictions-corrected.json", "prediction", prediction.receipt.signature, prediction.receipt.signature);

  const results: Record<string, unknown> = {};
  const v1 = await verifyCommitment(protocol.receipt, protocol.bytes, reader, { expectedAuthor: project.owner });
  results.verify_unchanged_protocol = v1;
  log("verify unchanged:", v1.status);
  const tampered = Buffer.concat([protocol.bytes, Buffer.from("\n- (edited after the fact) primary metric changed to accuracy\n")]);
  const v2 = await verifyCommitment(protocol.receipt, tampered, reader, { expectedAuthor: project.owner });
  results.verify_modified_protocol = v2;
  log("verify modified:", v2.status);
  const v3 = await verifyCommitment(protocol.receipt, protocol.bytes, reader, { expectedAuthor: reviewer.publicKey.toBase58() });
  results.verify_wrong_expected_signer = v3;
  log("verify wrong signer:", v3.status);

  const report = readFileSync("examples/synthetic/review-report.md");
  const pa = await prepareAttestation({ projectId: pp.id, target: protocol.receipt.signature, verdict: "integrity_verified", report });
  const a = await record(reviewer, pp.id, pa.memo);
  const att = makeAttestationReceipt({ projectId: pp.id, projectOwner: project.owner, projectNonce: pp.nonce, target: protocol.receipt.signature, verdict: "integrity_verified", reportSha256: pa.reportSha256, memo: pa.memo, reviewer: reviewer.publicKey.toBase58(), signature: a.sig, slot: a.slot, blockTime: a.blockTime });
  writeFileSync(join(out, "attestation.receipt.json"), JSON.stringify(att, null, 2));
  const va = await verifyAttestation(att, reader, { expectedReviewer: reviewer.publicKey.toBase58(), report });
  results.verify_attestation = va;
  log("verify attestation:", va.status, "self:", va.selfAttestation);

  // Self-attestation by the researcher, to demonstrate that it is flagged.
  const ps = await prepareAttestation({ projectId: pp.id, target: corrected.receipt.signature, verdict: "replication_succeeded" });
  const s = await record(researcher, pp.id, ps.memo);
  const selfAtt = makeAttestationReceipt({ projectId: pp.id, projectOwner: project.owner, projectNonce: pp.nonce, target: corrected.receipt.signature, verdict: "replication_succeeded", reportSha256: null, memo: ps.memo, reviewer: project.owner, signature: s.sig, slot: s.slot, blockTime: s.blockTime });
  writeFileSync(join(out, "self-attestation.receipt.json"), JSON.stringify(selfAtt, null, 2));
  const vs = await verifyAttestation(selfAtt, reader);
  results.verify_self_attestation = vs;
  log("verify self attestation:", vs.status, "self:", vs.selfAttestation);

  const tl = await buildTimeline(reader, pp.id);
  results.timeline = tl;
  log("timeline events:", tl.events.map((e) => `${e.role}:${e.standing}${e.supersededBy ? "(superseded)" : ""}${e.selfAttestation ? "(self)" : ""}`).join(", "));

  const summary = {
    generatedAt: new Date().toISOString(),
    rpc: RPC,
    network: "solana:devnet",
    note: "SYNTHETIC research data. Real Solana devnet transactions signed by disposable test wallets.",
    researcher: project.owner,
    reviewer: reviewer.publicKey.toBase58(),
    projectId: pp.id,
    transactions: {
      project: explorerTxUrl(p.sig),
      protocol: explorerTxUrl(protocol.receipt.signature),
      prediction: explorerTxUrl(prediction.receipt.signature),
      prediction_corrected: explorerTxUrl(corrected.receipt.signature),
      reviewer_attestation: explorerTxUrl(a.sig),
      self_attestation: explorerTxUrl(s.sig),
    },
    statuses: Object.fromEntries(Object.entries(results).filter(([k]) => k !== "timeline").map(([k, v]) => [k, (v as { status: string }).status])),
  };
  writeFileSync(join(out, "verification-results.json"), JSON.stringify(results, null, 2));
  writeFileSync(join(out, "SUMMARY.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  const pass = v1.status === "VERIFIED" && v2.status === "ARTIFACT_MISMATCH" && v3.status === "INVALID_RECEIPT" && va.status === "VERIFIED" && va.selfAttestation === false && vs.selfAttestation === true;
  if (!pass) { console.error("DEVNET E2E: UNEXPECTED RESULT"); process.exit(1); }
  console.log("DEVNET E2E: ALL EXPECTED RESULTS");
}
main().catch((e) => { console.error(e); process.exit(1); });
