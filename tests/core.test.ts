import { describe, expect, it } from "vitest";
import {
  computeCommitment, encodeMemo, parseMemo, sha256Hex, prepareProject, prepareCommitment, makeCommitmentReceipt,
  prepareAttestation, makeAttestationReceipt, parseReceipt, toPublicReceipt, verifyCommitment, verifyAttestation,
  buildTimeline, projectTagAddress, NETWORKS, utf8, type ProjectRef, type CommitmentType,
} from "../src/core";
import { MockReader, fakeSig, memoTx, wallet } from "./helpers";

const PID = "0123456789abcdef0123456789abcdef";
const A = "a".repeat(64);
const S = "b".repeat(64);

describe("commitment derivation", () => {
  it("is deterministic", async () => {
    const a = await computeCommitment({ projectId: PID, type: "protocol", artifactSha256: A, salt: S });
    const b = await computeCommitment({ projectId: PID, type: "protocol", artifactSha256: A, salt: S });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
  it("matches a fixed test vector (protects the spec from silent changes)", async () => {
    const c = await computeCommitment({ projectId: PID, type: "protocol", artifactSha256: A, salt: S });
    expect(c).toMatchSnapshot();
  });
  it("binds artifact, salt, project and type", async () => {
    const base = await computeCommitment({ projectId: PID, type: "protocol", artifactSha256: A, salt: S });
    expect(await computeCommitment({ projectId: PID, type: "protocol", artifactSha256: "c".repeat(64), salt: S })).not.toBe(base);
    expect(await computeCommitment({ projectId: PID, type: "protocol", artifactSha256: A, salt: "d".repeat(64) })).not.toBe(base);
    expect(await computeCommitment({ projectId: "f".repeat(32), type: "protocol", artifactSha256: A, salt: S })).not.toBe(base);
    expect(await computeCommitment({ projectId: PID, type: "prediction", artifactSha256: A, salt: S })).not.toBe(base);
  });
  it("different artifacts produce different commitments with the same salt", async () => {
    const p1 = await prepareCommitment({ projectId: PID, type: "result", artifact: utf8("x"), salt: S });
    const p2 = await prepareCommitment({ projectId: PID, type: "result", artifact: utf8("y"), salt: S });
    expect(p1.commitment).not.toBe(p2.commitment);
  });
  it("uses a fresh random salt by default", async () => {
    const p1 = await prepareCommitment({ projectId: PID, type: "result", artifact: utf8("x") });
    const p2 = await prepareCommitment({ projectId: PID, type: "result", artifact: utf8("x") });
    expect(p1.salt).not.toBe(p2.salt);
    expect(p1.commitment).not.toBe(p2.commitment);
  });
  it("rejects malformed inputs", async () => {
    await expect(computeCommitment({ projectId: "nope", type: "protocol", artifactSha256: A, salt: S })).rejects.toThrow();
    await expect(computeCommitment({ projectId: PID, type: "other" as CommitmentType, artifactSha256: A, salt: S })).rejects.toThrow();
    await expect(computeCommitment({ projectId: PID, type: "protocol", artifactSha256: "A".repeat(64), salt: S })).rejects.toThrow();
  });
  it("hashes the exact bytes (SHA-256 known answer)", async () => {
    expect(await sha256Hex(utf8("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("memo format", () => {
  it("round-trips and rejects non-canonical memos", () => {
    const m = encodeMemo({ kind: "C", projectId: PID, type: "prediction", commitment: A, prev: null, amends: null });
    expect(m).toBe(`scienceseal:v1|C|${PID}|prediction|${A}|-|-`);
    expect(parseMemo(m)).toMatchObject({ kind: "C", projectId: PID });
    expect(parseMemo(m + "|x")).toBeNull();
    expect(parseMemo(m.replace("prediction", "Prediction"))).toBeNull();
    expect(parseMemo(m.replace("scienceseal:v1", "scienceseal:v2"))).toBeNull();
    expect(parseMemo("hello")).toBeNull();
  });
  it("fits comfortably in a transaction", () => {
    const sig = fakeSig();
    const m = encodeMemo({ kind: "C", projectId: PID, type: "evaluation_criteria", commitment: A, prev: sig, amends: sig });
    expect(utf8(m).length).toBeLessThan(400);
  });
});

// ---------- verification scenarios with a mocked RPC ----------
async function scenario(type: CommitmentType = "protocol") {
  const rpc = new MockReader();
  const owner = wallet();
  const pp = await prepareProject({ title: "Synthetic", description: "" });
  const projectSig = fakeSig();
  rpc.add(memoTx(projectSig, owner, pp.memo, 100), await projectTagAddress(pp.id));
  const project: ProjectRef = { id: pp.id, owner, signature: projectSig, metaHash: pp.metaHash, title: "Synthetic", description: "" };
  const artifact = utf8("SYNTHETIC protocol v1\n");
  const prep = await prepareCommitment({ projectId: pp.id, type, artifact });
  const sig = fakeSig();
  rpc.add(memoTx(sig, owner, prep.memo, 200), await projectTagAddress(pp.id));
  const receipt = makeCommitmentReceipt({ project, type, prepared: prep, prev: null, amends: null, author: owner, signature: sig });
  return { rpc, owner, pp, project, artifact, prep, sig, receipt };
}

describe("verifyCommitment", () => {
  it("VERIFIED for the unchanged artifact", async () => {
    const s = await scenario();
    const r = await verifyCommitment(s.receipt, s.artifact, s.rpc, { expectedAuthor: s.owner });
    expect(r.status).toBe("VERIFIED");
    expect(r.slot).toBe(200);
  });
  it("ARTIFACT_MISMATCH for a modified artifact", async () => {
    const s = await scenario();
    const r = await verifyCommitment(s.receipt, utf8("SYNTHETIC protocol v1 \n"), s.rpc);
    expect(r.status).toBe("ARTIFACT_MISMATCH");
  });
  it("INVALID_RECEIPT for malformed receipts", async () => {
    const s = await scenario();
    expect((await verifyCommitment("{not json", s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
    expect((await verifyCommitment({ ...s.receipt, schema: "x" }, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
    expect((await verifyCommitment({ ...s.receipt, extra: 1 }, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
    expect((await verifyCommitment({ ...s.receipt, commitment: "0".repeat(64) }, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("INVALID_RECEIPT when the opening was altered (forged receipt)", async () => {
    const s = await scenario();
    const forged = { ...s.receipt, opening: { ...s.receipt.opening!, salt: "e".repeat(64) } };
    expect((await verifyCommitment(forged, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("rejects an incorrect expected signer", async () => {
    const s = await scenario();
    const r = await verifyCommitment(s.receipt, s.artifact, s.rpc, { expectedAuthor: wallet() });
    expect(r.status).toBe("INVALID_RECEIPT");
  });
  it("rejects a receipt claiming a different author than the actual tx signer", async () => {
    const s = await scenario();
    const impostor = wallet();
    const forged = { ...s.receipt, author: impostor, project: { ...s.project, owner: impostor } };
    const r = await verifyCommitment(forged, s.artifact, s.rpc);
    expect(r.status).toBe("INVALID_RECEIPT");
    expect(r.reason).toMatch(/different wallet/);
  });
  it("rejects an incorrect project identifier", async () => {
    const s = await scenario();
    const otherPid = "f".repeat(32);
    // Attacker rewrites project id consistently in receipt (recomputing memo); chain memo differs.
    const prep2 = await prepareCommitment({ projectId: otherPid, type: "protocol", artifact: s.artifact, salt: s.prep.salt });
    const forged = { ...s.receipt, project: { ...s.project, id: otherPid }, commitment: prep2.commitment, memo: prep2.memo };
    const r = await verifyCommitment(forged, s.artifact, s.rpc);
    expect(r.status).toBe("INVALID_RECEIPT");
  });
  it("rejects an incorrect commitment type", async () => {
    const s = await scenario("prediction");
    const prep2 = await prepareCommitment({ projectId: s.pp.id, type: "result", artifact: s.artifact, salt: s.prep.salt });
    const forged = { ...s.receipt, type: "result", commitment: prep2.commitment, memo: prep2.memo };
    const r = await verifyCommitment(forged, s.artifact, s.rpc);
    expect(r.status).toBe("INVALID_RECEIPT");
  });
  it("rejects an incorrect network (receipt) and a wrong-network RPC", async () => {
    const s = await scenario();
    const mainnet = { ...s.receipt, network: { cluster: "mainnet-beta", chainId: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp", genesisHash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d" } };
    expect((await verifyCommitment(mainnet, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
    s.rpc.genesis = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
    expect((await verifyCommitment(s.receipt, s.artifact, s.rpc)).status).toBe("UNAVAILABLE");
  });
  it("INVALID_RECEIPT for a failed transaction", async () => {
    const s = await scenario();
    s.rpc.add(memoTx(s.sig, s.owner, s.prep.memo, 200, { err: { InstructionError: [1, "Custom"] } }));
    expect((await verifyCommitment(s.receipt, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("PENDING for an unfinalized transaction, TX_NOT_FOUND for an unknown one", async () => {
    const s = await scenario();
    s.rpc.txs.delete(s.sig);
    s.rpc.statuses.set(s.sig, { slot: 200, confirmationStatus: "confirmed", err: null });
    expect((await verifyCommitment(s.receipt, s.artifact, s.rpc)).status).toBe("PENDING");
    s.rpc.statuses.delete(s.sig);
    expect((await verifyCommitment(s.receipt, s.artifact, s.rpc)).status).toBe("TX_NOT_FOUND");
  });
  it("UNAVAILABLE (never VERIFIED, never MISMATCH) on RPC failure", async () => {
    const s = await scenario();
    s.rpc.fail = true;
    const r = await verifyCommitment(s.receipt, s.artifact, s.rpc);
    expect(r.status).toBe("UNAVAILABLE");
    expect(r.reason).toMatch(/not evidence of tampering/);
  });
  it("rejects a memo signed by an account that is not a tx signer", async () => {
    const s = await scenario();
    s.rpc.add(memoTx(s.sig, s.owner, s.prep.memo, 200, { memoSigner: wallet() }));
    expect((await verifyCommitment(s.receipt, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("rejects a tx with two ScienceSeal memos (ambiguous)", async () => {
    const s = await scenario();
    s.rpc.add(memoTx(s.sig, s.owner, s.prep.memo, 200, { extraMemo: s.pp.memo }));
    expect((await verifyCommitment(s.receipt, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("rejects a replayed commitment pointing at another project's genesis", async () => {
    const s = await scenario();
    const other = await scenario();
    const forged = { ...s.receipt, project: other.project };
    expect((await verifyCommitment(forged, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("rejects tampered public project metadata", async () => {
    const s = await scenario();
    const forged = { ...s.receipt, project: { ...s.project, title: "A much more impressive title" } };
    expect((await verifyCommitment(forged, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
  });
  it("public receipts omit the opening and cannot verify an artifact", async () => {
    const s = await scenario();
    const pub = toPublicReceipt(s.receipt);
    expect(JSON.stringify(pub)).not.toContain(s.prep.salt);
    expect(JSON.stringify(pub)).not.toContain(s.prep.artifactSha256);
    expect((await verifyCommitment(pub, s.artifact, s.rpc)).status).toBe("INVALID_RECEIPT");
    expect((await verifyCommitment(pub, null, s.rpc)).status).toBe("VERIFIED");
  });
  it("export → JSON → re-import preserves verifiability", async () => {
    const s = await scenario();
    const text = JSON.stringify(s.receipt, null, 2);
    const back = parseReceipt(text);
    expect(back).toEqual(s.receipt);
    expect((await verifyCommitment(text, s.artifact, s.rpc)).status).toBe("VERIFIED");
  });
});

describe("reviewer attestations", () => {
  async function attest(s: Awaited<ReturnType<typeof scenario>>, reviewer: string, verdict = "replication_succeeded" as const, report?: Uint8Array) {
    const pa = await prepareAttestation({ projectId: s.pp.id, target: s.sig, verdict, report });
    const sig = fakeSig();
    s.rpc.add(memoTx(sig, reviewer, pa.memo, 300), await projectTagAddress(s.pp.id));
    return makeAttestationReceipt({ projectId: s.pp.id, target: s.sig, verdict, reportSha256: pa.reportSha256, memo: pa.memo, reviewer, signature: sig });
  }
  it("verifies an independent attestation and its report hash", async () => {
    const s = await scenario();
    const rev = wallet();
    const report = utf8("synthetic review");
    const a = await attest(s, rev, "replication_succeeded", report);
    const r = await verifyAttestation(a, s.rpc, { expectedReviewer: rev, report });
    expect(r.status).toBe("VERIFIED");
    expect(r.selfAttestation).toBe(false);
    expect(r.reason).toMatch(/does not prove the statement is scientifically correct/);
    expect((await verifyAttestation(a, s.rpc, { report: utf8("other") })).status).toBe("ARTIFACT_MISMATCH");
  });
  it("flags self-attestation", async () => {
    const s = await scenario();
    const a = await attest(s, s.owner);
    const r = await verifyAttestation(a, s.rpc);
    expect(r.selfAttestation).toBe(true);
    expect(r.reason).toMatch(/SELF-ATTESTATION/);
  });
  it("rejects wrong reviewer, forged verdict, and targets outside the project", async () => {
    const s = await scenario();
    const rev = wallet();
    const a = await attest(s, rev);
    expect((await verifyAttestation(a, s.rpc, { expectedReviewer: wallet() })).status).toBe("INVALID_RECEIPT");
    const pa = await prepareAttestation({ projectId: s.pp.id, target: s.sig, verdict: "replication_failed" });
    expect((await verifyAttestation({ ...a, verdict: "replication_failed", memo: pa.memo }, s.rpc)).status).toBe("INVALID_RECEIPT");
    const other = await scenario();
    const b = await attest(other, rev);
    const crossed = { ...b, target: s.sig };
    const pb = await prepareAttestation({ projectId: other.pp.id, target: s.sig, verdict: "replication_succeeded" });
    expect((await verifyAttestation({ ...crossed, memo: pb.memo }, other.rpc)).status).not.toBe("VERIFIED");
  });
});

describe("timeline", () => {
  it("orders records, marks amendments, ignores non-owner commitments, flags self-attestation", async () => {
    const s = await scenario();
    const tag = await projectTagAddress(s.pp.id);
    const pred = await prepareCommitment({ projectId: s.pp.id, type: "prediction", artifact: utf8("p1"), prev: s.sig });
    const predSig = fakeSig();
    s.rpc.add(memoTx(predSig, s.owner, pred.memo, 300), tag);
    const fix = await prepareCommitment({ projectId: s.pp.id, type: "prediction", artifact: utf8("p2"), prev: predSig, amends: predSig });
    const fixSig = fakeSig();
    s.rpc.add(memoTx(fixSig, s.owner, fix.memo, 400), tag);
    const spam = await prepareCommitment({ projectId: s.pp.id, type: "result", artifact: utf8("spam") });
    s.rpc.add(memoTx(fakeSig(), wallet(), spam.memo, 450), tag);
    const selfA = await prepareAttestation({ projectId: s.pp.id, target: fixSig, verdict: "replication_succeeded" });
    s.rpc.add(memoTx(fakeSig(), s.owner, selfA.memo, 500), tag);

    const tl = await buildTimeline(s.rpc, s.pp.id);
    expect(tl.owner).toBe(s.owner);
    expect(tl.complete).toBe(false);
    expect(tl.events.map((e) => e.slot)).toEqual([100, 200, 300, 400, 450, 500]);
    const predEv = tl.events.find((e) => e.signature === predSig)!;
    expect(predEv.supersededBy).toBe(fixSig);
    expect(predEv.standing).toBe("valid"); // corrections never delete history
    expect(tl.events.find((e) => e.slot === 450)!.standing).toBe("ignored");
    expect(tl.events.find((e) => e.slot === 500)!.selfAttestation).toBe(true);
  });
  it("uses the devnet genesis check", async () => {
    const s = await scenario();
    s.rpc.genesis = "x";
    await expect(buildTimeline(s.rpc, s.pp.id)).rejects.toThrow();
    expect(NETWORKS.devnet.cluster).toBe("devnet");
  });
});
