import { useState } from "react";
import { VERDICTS, VERDICT_LABELS, type Verdict } from "../../core/constants";
import { prepareAttestation, makeAttestationReceipt } from "../../core/prepare";
import { buildRecordTx, sendAndFinalize } from "../../core/tx";
import { fetchRecord } from "../../core/verify";
import { buildTimeline } from "../../core/timeline";
import { JsonRpcReader } from "../../core/rpc";
import { isBase58Signature } from "../../core/encoding";
import { connection, getRpcUrl } from "../wallet";
import { useWallet } from "../useWallet";
import { FilePick, Help, Tx } from "../components";
import { download, readFile } from "../store";
import type { AttestationReceipt } from "../../core/receipt";

export function Attest({ initial }: { initial: string }) {
  const w = useWallet();
  const [target, setTarget] = useState(initial);
  const [verdict, setVerdict] = useState<Verdict>("integrity_verified");
  const [report, setReport] = useState<Uint8Array | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<AttestationReceipt | null>(null);
  const [selfWarn, setSelfWarn] = useState(false);

  async function submit() {
    setError("");
    setDone(null);
    if (!w.wallet || !w.address) return setError("Connect the reviewer's wallet first.");
    if (!isBase58Signature(target.trim())) return setError("Paste the transaction signature of the commitment you reviewed (it is in the receipt, field \"signature\").");
    setBusy(true);
    try {
      setStatus("Checking the target commitment on devnet…");
      const rec = await fetchRecord(new JsonRpcReader(getRpcUrl()), target.trim(), [], "target");
      if (rec.memo.kind !== "C") throw new Error("That transaction is not a ScienceSeal commitment.");
      setStatus("Checking that the commitment belongs to its project's owner…");
      const tl = await buildTimeline(new JsonRpcReader(getRpcUrl()), rec.memo.projectId);
      const ev = tl.events.find((e) => e.signature === target.trim());
      if (!tl.owner || !tl.nonce || !ev || ev.standing !== "valid") throw new Error("This record is not a valid commitment by the project's owner, so it cannot be attested.");
      const self = rec.signer === w.address;
      setSelfWarn(self);
      if (self && !confirm("You are the author of this commitment. This will be recorded and shown as a SELF-ATTESTATION, not an independent review. Continue?")) {
        setStatus("");
        return;
      }
      const pa = await prepareAttestation({ projectId: rec.memo.projectId, target: target.trim(), verdict, report });
      const conn = connection();
      const { blockhash } = await conn.getLatestBlockhash("finalized");
      const tx = await buildRecordTx({ author: w.address, projectId: rec.memo.projectId, memo: pa.memo, recentBlockhash: blockhash });
      setStatus("Waiting for your wallet signature…");
      const signed = await w.wallet.signTransaction(tx);
      const sig = await sendAndFinalize(conn, signed, (s) => setStatus(`Waiting for finalization (${s.startsWith("submitted") ? "submitted" : s})`));
      const t = await conn.getTransaction(sig, { commitment: "finalized", maxSupportedTransactionVersion: 0 });
      const receipt = makeAttestationReceipt({ projectId: rec.memo.projectId, projectOwner: tl.owner, projectNonce: tl.nonce, target: target.trim(), verdict, reportSha256: pa.reportSha256, memo: pa.memo, reviewer: w.address, signature: sig, slot: t?.slot, blockTime: t?.blockTime });
      setDone(receipt);
      setStatus("Attestation finalized on devnet.");
    } catch (e) {
      setError((e as Error).message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>Reviewer attestation</h1>
      <Help>
        An independent reviewer, evaluator or replicator signs a short statement about a specific commitment with their own wallet. This proves <i>who said what about
        which commitment, and when</i>. It does <b>not</b> prove the statement is scientifically correct, and it does not identify the reviewer in real life.
      </Help>
      <section className="card grid">
        {w.address ? <p>Reviewer wallet: <span className="mono">{w.address}</span></p> : <button onClick={w.connect}>Connect reviewer wallet</button>}
        {w.error && <p className="error">{w.error}</p>}
        <label>Commitment transaction signature<input className="mono" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
        <label>
          Your statement
          <select value={verdict} onChange={(e) => setVerdict(e.target.value as Verdict)}>
            {VERDICTS.map((v) => <option key={v} value={v}>{VERDICT_LABELS[v]}</option>)}
          </select>
        </label>
        <FilePick label="Review report (optional; only its SHA-256 goes on-chain)" onFile={async (f) => setReport(f ? await readFile(f) : null)} />
        <button className="primary" onClick={submit} disabled={busy}>Sign attestation on devnet</button>
      </section>
      {status && <p className="status">{status}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {done && (
        <section className="card good">
          <h2>Attestation recorded {selfWarn && <span className="badge warn">self-attestation</span>}</h2>
          <p>Transaction <Tx sig={done.signature} /></p>
          <button className="primary" onClick={() => download(`attestation-${done.signature.slice(0, 8)}.receipt.json`, done)}>Download attestation receipt</button>
        </section>
      )}
    </div>
  );
}
