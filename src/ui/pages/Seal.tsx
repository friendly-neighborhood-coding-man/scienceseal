import { useState } from "react";
import { COMMITMENT_TYPES, COMMITMENT_TYPE_LABELS, MAX_ARTIFACT_BYTES, type CommitmentType } from "../../core/constants";
import { prepareCommitment, prepareProject, makeCommitmentReceipt, makeProjectRef } from "../../core/prepare";
import { buildRecordTx, sendAndFinalize } from "../../core/tx";
import { parseReceipt, toPublicReceipt, type CommitmentReceipt } from "../../core/receipt";
import { utf8 } from "../../core/encoding";
import { connection } from "../wallet";
import { useWallet } from "../useWallet";
import { loadProjects, upsertProject, download, readFile, type LocalProject } from "../store";
import { FilePick, Help, Tx } from "../components";

async function record(wallet: NonNullable<ReturnType<typeof useWallet>["wallet"]>, author: string, projectId: string, memo: string, onStatus: (s: string) => void) {
  const conn = connection();
  onStatus("Preparing transaction…");
  const { blockhash } = await conn.getLatestBlockhash("finalized");
  const tx = await buildRecordTx({ author, projectId, memo, recentBlockhash: blockhash });
  onStatus("Waiting for your wallet signature…");
  const signed = await wallet.signTransaction(tx);
  onStatus("Submitting to Solana devnet…");
  const sig = await sendAndFinalize(conn, signed, (s) => onStatus(`Waiting for finalization (${s.startsWith("submitted") ? "submitted" : s})`));
  const t = await conn.getTransaction(sig, { commitment: "finalized", maxSupportedTransactionVersion: 0 });
  return { sig, slot: t?.slot ?? null, blockTime: t?.blockTime ?? null };
}

export function Seal() {
  const w = useWallet();
  const [projects, setProjects] = useState<LocalProject[]>(loadProjects());
  const [pid, setPid] = useState<string>(projects[0]?.project.id ?? "");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [publicMeta, setPublicMeta] = useState(false);
  const [type, setType] = useState<CommitmentType>("protocol");
  const [mode, setMode] = useState<"text" | "file">("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [amends, setAmends] = useState<string>("");
  const [label, setLabel] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<CommitmentReceipt | null>(null);

  const current = projects.find((p) => p.project.id === pid) ?? null;
  const refresh = () => setProjects(loadProjects());
  const ownerMismatch = current && w.address && current.project.owner !== w.address;

  async function createProject() {
    setError("");
    if (!w.wallet || !w.address) return setError("Connect a wallet first.");
    if (!title.trim()) return setError("Give the project a title.");
    setBusy(true);
    try {
      const pp = await prepareProject({ owner: w.address, title: title.trim(), description: desc.trim() });
      const r = await record(w.wallet, w.address, pp.id, pp.memo, setStatus);
      const project = makeProjectRef(pp, w.address, r.sig, publicMeta);
      upsertProject({ project, receipts: [], attestations: [] });
      refresh();
      setPid(pp.id);
      setStatus(`Project created and finalized on devnet.`);
      if (!publicMeta) download(`project-${pp.id}-PRIVATE-metadata.json`, { projectId: pp.id, title: pp.title, description: pp.description, metaSalt: pp.metaSalt, note: "Private: opens the title bound by metaHash" });
    } catch (e) {
      setError((e as Error).message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  async function importReceipt(f: File | null) {
    if (!f) return;
    setError("");
    try {
      const r = parseReceipt(new TextDecoder().decode(await readFile(f)));
      if (r.kind !== "commitment") throw new Error("Import a commitment receipt to continue a project.");
      const existing = loadProjects().find((p) => p.project.id === r.project.id);
      const receipts = [...(existing?.receipts ?? []).filter((x) => x.signature !== r.signature), r].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
      upsertProject({ project: r.project, receipts, attestations: existing?.attestations ?? [] });
      refresh();
      setPid(r.project.id);
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`);
    }
  }

  async function seal() {
    setError("");
    setLast(null);
    if (!current) return setError("Create or select a project first.");
    if (!w.wallet || !w.address) return setError("Connect the project owner's wallet first.");
    if (ownerMismatch) return setError("The connected wallet is not this project's owner. Only the owner can add commitments.");
    let bytes: Uint8Array;
    let fileName: string | undefined;
    if (mode === "text") {
      if (!text) return setError("Enter the text to seal.");
      bytes = utf8(text);
      fileName = `${type}.txt`;
    } else {
      if (!file) return setError("Choose a file to seal.");
      if (file.size > MAX_ARTIFACT_BYTES) return setError("File too large for in-browser hashing (200 MB limit). Use the CLI.");
      bytes = await readFile(file);
      fileName = file.name;
    }
    setBusy(true);
    try {
      const prev = current.receipts.length ? current.receipts[current.receipts.length - 1].signature : null;
      const amendsSig = amends || null;
      setStatus("Hashing locally (your file is not uploaded)…");
      const prep = await prepareCommitment({ projectId: current.project.id, type, artifact: bytes, prev, amends: amendsSig });
      const r = await record(w.wallet, w.address, current.project.id, prep.memo, setStatus);
      const receipt = makeCommitmentReceipt({ project: current.project, type, prepared: prep, prev, amends: amendsSig, author: w.address, signature: r.sig, slot: r.slot, blockTime: r.blockTime, fileName, label: label.trim() || undefined });
      upsertProject({ ...current, receipts: [...current.receipts, receipt] });
      refresh();
      setLast(receipt);
      setStatus("Sealed and finalized on Solana devnet. Download your receipts now.");
      if (mode === "text") download(`${type}-${r.sig.slice(0, 8)}-artifact.txt`, text);
    } catch (e) {
      setError((e as Error).message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>Create a commitment</h1>
      <Help>Seal a research artifact before you know the outcome. Hashing happens in your browser; only a salted fingerprint goes on-chain.</Help>

      <section className="card">
        <h2>1 · Wallet</h2>
        {w.address ? (
          <p>Connected ({w.name}): <span className="mono">{w.address}</span></p>
        ) : (
          <button onClick={w.connect} data-testid="connect">Connect {w.name ?? "wallet"}</button>
        )}
        {w.error && <p className="error">{w.error}</p>}
        <Help>Use a wallet set to <b>Devnet</b> with free test SOL (faucet.solana.com). ScienceSeal never sees your keys; your wallet only signs. Each record costs a tiny devnet fee.</Help>
      </section>

      <section className="card">
        <h2>2 · Research project</h2>
        {projects.length > 0 && (
          <label>
            Project
            <select value={pid} onChange={(e) => setPid(e.target.value)}>
              {projects.map((p) => (
                <option key={p.project.id} value={p.project.id}>
                  {p.project.title ?? "(private title)"} · {p.project.id.slice(0, 8)}
                </option>
              ))}
              <option value="">+ New project</option>
            </select>
          </label>
        )}
        {!current && (
          <div className="grid">
            <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Label smoothing and calibration (pilot)" data-testid="project-title" /></label>
            <label>Public description (optional)<textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} /></label>
            <label className="check"><input type="checkbox" checked={publicMeta} onChange={(e) => setPublicMeta(e.target.checked)} /> Make title/description public in receipts (default: private; only a salted hash is on-chain and you get a private file to reveal it later)</label>
            <button className="primary" disabled={busy} onClick={createProject} data-testid="create-project">Create project on devnet</button>
          </div>
        )}
        {current && (
          <p className="muted">
            Project ID <span className="mono">{current.project.id}</span> · created in <Tx sig={current.project.signature} /> ·{" "}
            <a href={`#/timeline/${current.project.id}`}>timeline</a>
            {ownerMismatch && <span className="error"> · connected wallet is not the owner</span>}
          </p>
        )}
        <FilePick label="Or continue a project from a receipt you saved earlier:" accept=".json,application/json" onFile={importReceipt} />
      </section>

      {current && (
        <section className="card">
          <h2>3 · What are you sealing?</h2>
          <div className="grid">
            <label>
              Commitment type
              <select value={type} onChange={(e) => setType(e.target.value as CommitmentType)} data-testid="type">
                {COMMITMENT_TYPES.map((t) => (
                  <option key={t} value={t}>{COMMITMENT_TYPE_LABELS[t]}</option>
                ))}
              </select>
            </label>
            <div className="seg" role="radiogroup" aria-label="Input mode">
              <button className={mode === "text" ? "on" : ""} onClick={() => setMode("text")} role="radio" aria-checked={mode === "text"}>Type text</button>
              <button className={mode === "file" ? "on" : ""} onClick={() => setMode("file")} role="radio" aria-checked={mode === "file"}>Select a file</button>
            </div>
            {mode === "text" ? (
              <label>Text (sealed byte-for-byte as UTF-8; we will download a copy for you to keep)<textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} data-testid="artifact-text" /></label>
            ) : (
              <FilePick label="File (stays on your device)" onFile={setFile} testId="artifact-file" />
            )}
            {current.receipts.length > 0 && (
              <label>
                Is this a correction of an earlier commitment? (the original stays on record)
                <select value={amends} onChange={(e) => setAmends(e.target.value)}>
                  <option value="">No, a new commitment</option>
                  {current.receipts.map((r) => (
                    <option key={r.signature} value={r.signature}>Corrects: {COMMITMENT_TYPE_LABELS[r.type]} {r.label ? `“${r.label}”` : ""} ({r.signature.slice(0, 8)})</option>
                  ))}
                </select>
              </label>
            )}
            <label>Private label for your own list (optional; never on-chain, removed from public receipts)<input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
            <button className="primary" disabled={busy || !!ownerMismatch} onClick={seal} data-testid="seal">Seal on Solana devnet</button>
          </div>
        </section>
      )}
      {status && <p className="status" data-testid="status">{status}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {last && (
        <section className="card good" data-testid="sealed">
          <h2>Sealed ✔</h2>
          <p>Transaction <Tx sig={last.signature} /> {last.slot ? <>· slot {last.slot}</> : null}</p>
          <div className="cta">
            <button className="primary" onClick={() => download(`${last.type}-${last.signature.slice(0, 8)}.FULL-receipt.json`, last)}>Download FULL receipt (private: contains salt)</button>
            <button onClick={() => download(`${last.type}-${last.signature.slice(0, 8)}.public-receipt.json`, toPublicReceipt(last))}>Download public receipt</button>
          </div>
          <Help>Keep the full receipt and the exact file together. Anyone holding both can verify, even if ScienceSeal disappears. The public receipt omits the salt and file fingerprint; it still reveals the project ID, commitment type, time and wallet.</Help>
        </section>
      )}
      {current && current.receipts.length > 0 && (
        <section className="card">
          <h2>Receipts saved in this browser</h2>
          <ul>
            {current.receipts.map((r) => (
              <li key={r.signature}>
                {COMMITMENT_TYPE_LABELS[r.type]} {r.label && `“${r.label}”`} · <Tx sig={r.signature} /> ·{" "}
                <button className="link" onClick={() => download(`${r.type}-${r.signature.slice(0, 8)}.FULL-receipt.json`, r)}>full receipt</button>
              </li>
            ))}
          </ul>
          <Help>Browser storage is a convenience copy only and contains your private salts. Export your receipts, then you can clear it.</Help>
          <button onClick={() => { if (confirm("Delete all ScienceSeal projects and receipts stored in THIS browser? On-chain records are not affected. Make sure you exported your full receipts first.")) { localStorage.removeItem("ss.projects.v1"); refresh(); setPid(""); } }}>Forget local data</button>
        </section>
      )}
    </div>
  );
}
