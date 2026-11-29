import { useEffect, useState } from "react";
import { buildTimeline, type Timeline } from "../../core/timeline";
import { JsonRpcReader } from "../../core/rpc";
import { COMMITMENT_TYPE_LABELS, VERDICT_LABELS, explorerAddressUrl } from "../../core/constants";
import { getRpcUrl } from "../wallet";
import { Help, Tx } from "../components";

export function TimelinePage({ initial }: { initial: string }) {
  const [pid, setPid] = useState(initial);
  const [tl, setTl] = useState<Timeline | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(id = pid) {
    setErr("");
    setTl(null);
    if (!/^[0-9a-f]{32}$/.test(id.trim())) return setErr("A project ID is 32 lowercase hex characters (it is in every receipt).");
    setBusy(true);
    try {
      setTl(await buildTimeline(new JsonRpcReader(getRpcUrl()), id.trim()));
    } catch (e) {
      setErr(`Could not load the timeline (network problem, not evidence of anything): ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (initial) load(initial);
    else fetch(`${import.meta.env.BASE_URL}examples/devnet/protocol.receipt.json`).then((r) => (r.ok ? r.json() : null)).then((j) => j && !pid && setPid(j.project.id)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  return (
    <div className="page">
      <h1>Research evidence timeline</h1>
      <Help>
        Rebuilt directly from Solana devnet for a project ID: every record is re-read and re-checked in your browser. Records by wallets other than the project owner
        are shown but flagged, because anyone can write to a public ledger.
      </Help>
      <section className="card grid">
        <label>Project ID<input className="mono" value={pid} onChange={(e) => setPid(e.target.value)} data-testid="timeline-pid" /></label>
        <button className="primary" onClick={() => load()} disabled={busy} data-testid="timeline-load">{busy ? "Reading devnet…" : "Load timeline"}</button>
      </section>
      {err && <p className="error">{err}</p>}
      {tl && (
        <section data-testid="timeline">
          <p className="muted">
            Owner wallet (derived from the project ID) <span className="mono">{tl.owner ?? "unknown"}</span> · index address{" "}
            <a href={explorerAddressUrl(tl.tagAddress)} target="_blank" rel="noreferrer noopener" className="mono">{tl.tagAddress.slice(0, 10)}… ↗</a> · network: Solana devnet
          </p>
          {tl.warnings.map((w, i) => <p key={i} className="warn-note">⚠ {w}</p>)}
          <ol className="timeline">
            {tl.events.map((e) => (
              <li key={e.signature} className={`ev ${e.role} ${e.standing} ${e.supersededBy ? "superseded" : ""}`}>
                <div className="when">slot {e.slot}<br />{e.blockTime ? new Date(e.blockTime * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "time unknown"}</div>
                <div className="what">
                  <b>
                    {e.memo.kind === "P" && "Project created"}
                    {e.memo.kind === "C" && (e.memo.amends ? `Correction · ${COMMITMENT_TYPE_LABELS[e.memo.type]}` : COMMITMENT_TYPE_LABELS[e.memo.type])}
                    {e.memo.kind === "A" && `Reviewer attestation · ${VERDICT_LABELS[e.memo.verdict]}`}
                  </b>
                  {e.standing === "ignored" && <span className="badge bad">not trusted</span>}
                  {e.selfAttestation && <span className="badge warn">self-attestation</span>}
                  {e.supersededBy && <span className="badge">corrected later</span>}
                  <div className="muted">
                    <Tx sig={e.signature} /> · signer <span className="mono">{e.signer.slice(0, 6)}…{e.signer.slice(-4)}</span>
                    {e.memo.kind === "C" && <> · fingerprint <span className="mono">{e.memo.commitment.slice(0, 12)}…</span></>}
                    {e.memo.kind === "A" && <> · about <Tx sig={e.memo.target} /></>}
                    {e.memo.kind === "C" && e.standing === "valid" && <> · <a href={`#/attest/${e.signature}`}>attest</a></>}
                  </div>
                  {e.notes.map((n, i) => <div key={i} className="note">{n}</div>)}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
