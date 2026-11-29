import { useState } from "react";
import { verifyCommitment, verifyAttestation, type VerificationReport } from "../../core/verify";
import { parseReceipt } from "../../core/receipt";
import { JsonRpcReader, type SolanaReader } from "../../core/rpc";
import { buildSimulation } from "../../core/simulated";
import { utf8 } from "../../core/encoding";
import { getRpcUrl } from "../wallet";
import { FilePick, Help, Report } from "../components";
import { readFile } from "../store";

const EX = `${import.meta.env.BASE_URL}examples/devnet/`;

export function Verify() {
  const [artifact, setArtifact] = useState<Uint8Array | null>(null);
  const [artifactName, setArtifactName] = useState("");
  const [receiptText, setReceiptText] = useState("");
  const [expected, setExpected] = useState("");
  const [report, setReport] = useState<Uint8Array | null>(null);
  const [result, setResult] = useState<VerificationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [exampleWallet, setExampleWallet] = useState("");
  const [sim, setSim] = useState<SolanaReader | null>(null);
  const SIM_TEXT = "# SIMULATED protocol\nPrimary metric: ECE (15 bins) on the held-out split.\n";

  async function loadSimulation() {
    setResult(null);
    const s = await buildSimulation(SIM_TEXT);
    setSim(s.rpc);
    setArtifact(utf8(SIM_TEXT));
    setArtifactName("protocol.md (SIMULATED, original)");
    setReceiptText(JSON.stringify(s.receipt, null, 2));
    setExampleWallet(s.researcher);
    setExpected("");
    setNote("SIMULATED tutorial loaded: an in-browser fake ledger, NOT Solana. Use it to learn the flow; nothing here is evidence.");
  }

  let kind: string | null = null;
  try {
    kind = receiptText ? parseReceipt(receiptText).kind : null;
  } catch {
    kind = null;
  }

  async function loadExample(tampered: boolean) {
    setResult(null);
    setSim(null);
    setNote("");
    try {
      const [a, r, w] = await Promise.all([fetch(EX + "protocol.md"), fetch(EX + "protocol.receipt.json"), fetch(EX + "RESEARCHER_WALLET.txt")]);
      if (w.ok) setExampleWallet((await w.text()).trim());
      if (!a.ok || !r.ok) throw new Error("example files not found in this deployment");
      let bytes = new Uint8Array(await a.arrayBuffer());
      if (tampered) bytes = new Uint8Array([...bytes, ...utf8("\n- (edited after the fact) primary metric changed to accuracy\n")]);
      setArtifact(bytes);
      setArtifactName(tampered ? "protocol.md (MODIFIED after sealing)" : "protocol.md (original)");
      const text = await r.text();
      setReceiptText(text);
      setExpected("");
      setNote("Loaded a SYNTHETIC research example that was sealed on the real Solana devnet. In real use you'd get the researcher's wallet from their paper or lab page; for this example it is published below. Press Verify.");
    } catch (e) {
      setNote(`Could not load the example: ${(e as Error).message}`);
    }
  }

  async function run() {
    setBusy(true);
    setResult(null);
    const rpc = sim ?? new JsonRpcReader(getRpcUrl());
    try {
      const k = (() => { try { return parseReceipt(receiptText).kind; } catch { return "commitment"; } })();
      const r =
        k === "attestation"
          ? await verifyAttestation(receiptText, rpc, { expectedReviewer: expected.trim() || undefined, report: report ?? artifact })
          : await verifyCommitment(receiptText, artifact, rpc, { expectedAuthor: expected.trim() || undefined });
      setResult(r);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>Verify evidence</h1>
      <Help>
        Check a disclosed file against its receipt. Your browser re-hashes the file and reads the transaction directly from a Solana devnet node; nothing is uploaded
        and ScienceSeal's own servers are not involved.
      </Help>
      <section className="card example">
        <b>No files yet?</b> Load a real devnet example:{" "}
        <button onClick={() => loadExample(false)} data-testid="example-original">Original protocol</button>{" "}
        <button onClick={() => loadExample(true)} data-testid="example-tampered">Same protocol, edited after sealing</button>{" "}
        · or a <button onClick={loadSimulation} data-testid="example-sim">SIMULATED tutorial (no blockchain)</button>
        {sim && (
          <span>
            {" "}<button onClick={() => { setArtifact(utf8(SIM_TEXT + "Edited after the fact.\n")); setArtifactName("protocol.md (SIMULATED, MODIFIED)"); setResult(null); }}>simulate an edited file</button>
          </span>
        )}
        {note && <p className="muted">{note}</p>}
        {note && exampleWallet && (
          <p className="muted">
            Example researcher wallet (as "published by the lab"): <span className="mono">{exampleWallet}</span>{" "}
            <button className="link" onClick={() => setExpected(exampleWallet)}>use it</button>
          </p>
        )}
      </section>
      <section className="card grid">
        <FilePick
          label={kind === "attestation" ? "Review report file (optional)" : "1 · The artifact file that was disclosed to you"}
          testId="verify-artifact"
          onFile={async (f) => {
            const b = f ? await readFile(f) : null;
            setResult(null);
            if (kind === "attestation") setReport(b);
            else { setArtifact(b); setArtifactName(f?.name ?? ""); }
          }}
        />
        {artifactName && kind !== "attestation" && <p className="muted">Artifact: {artifactName}</p>}
        <FilePick label="2 · Its receipt (.json)" accept=".json,application/json" testId="verify-receipt" onFile={async (f) => { setResult(null); setReceiptText(f ? new TextDecoder().decode(await readFile(f)) : ""); }} />
        <label>
          …or paste the receipt JSON
          <textarea rows={4} value={receiptText} onChange={(e) => { setReceiptText(e.target.value); setSim(null); setResult(null); }} className="mono" data-testid="receipt-text" />
        </label>
        {kind && <p className="muted">Detected a {kind} receipt.</p>}
        <label>
          3 · Wallet you expect the {kind === "attestation" ? "reviewer" : "researcher"} to use (recommended)
          <input value={expected} onChange={(e) => { setExpected(e.target.value); setResult(null); }} className="mono" placeholder="from the paper, lab website, or ORCID profile" />
        </label>
        <Help>Without this, the verifier can only confirm that <i>some</i> wallet sealed the file: the one named in the receipt. Get the researcher's wallet address from a source you trust.</Help>
        <button className="primary" onClick={run} disabled={busy || !receiptText} data-testid="verify">{busy ? "Verifying…" : "Verify"}</button>
      </section>
      {result && sim && <p className="sim-banner" role="alert">SIMULATED RESULT: produced against an in-browser fake ledger, not Solana. Not evidence.</p>}
      {result && <Report r={result} />}
      <section className="card">
        <h3>What the results mean</h3>
        <ul className="legend">
          <li><b>Verified</b>: the file is byte-identical to what was sealed, and the record is finalized on devnet, signed by the stated wallet. Read the warnings under it (e.g. identity not confirmed, later corrections). <b>Record verified (no file checked)</b> means only the on-chain record was checked.</li>
          <li><b>Artifact mismatch</b>: the file differs from the one that was sealed (even by one byte).</li>
          <li><b>Invalid or inconsistent receipt</b>: the receipt is malformed, forged, or does not match what is on-chain.</li>
          <li><b>Transaction not found</b>: this RPC has no such transaction (devnet history can be pruned; try another RPC).</li>
          <li><b>Pending confirmation</b>: the transaction exists but is not finalized yet.</li>
          <li><b>Verification unavailable</b>: the network could not be reached. This is <i>not</i> evidence of tampering.</li>
        </ul>
      </section>
    </div>
  );
}
