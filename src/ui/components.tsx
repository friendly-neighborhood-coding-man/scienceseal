import { useState, type ReactNode } from "react";
import { STATUS_TEXT, type VerificationReport } from "../core/verify";
import { explorerTxUrl } from "../core/constants";

export function Tx({ sig, label }: { sig: string; label?: string }) {
  return (
    <a href={explorerTxUrl(sig)} target="_blank" rel="noreferrer noopener" className="mono" title={sig}>
      {label ?? `${sig.slice(0, 8)}…${sig.slice(-6)}`} <span className="net">devnet ↗</span>
    </a>
  );
}

export function Help({ children }: { children: ReactNode }) {
  return <p className="help">{children}</p>;
}

export function FilePick({ label, onFile, accept, testId }: { label: string; onFile: (f: File | null) => void; accept?: string; testId?: string }) {
  const [name, setName] = useState<string>("");
  return (
    <label className="file">
      <span>{label}</span>
      <input
        type="file"
        accept={accept}
        data-testid={testId}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          setName(f ? `${f.name} (${f.size.toLocaleString()} bytes)` : "");
          onFile(f);
        }}
      />
      {name && <small className="muted">{name}</small>}
    </label>
  );
}

const ICON: Record<string, string> = {
  VERIFIED: "✔",
  ARTIFACT_MISMATCH: "✖",
  INVALID_RECEIPT: "✖",
  TX_NOT_FOUND: "?",
  PENDING: "…",
  UNAVAILABLE: "!",
};

export function Report({ r }: { r: VerificationReport }) {
  return (
    <section className={`report st-${r.status}`} data-testid="verify-result" aria-live="polite">
      <h3>
        <span aria-hidden>{ICON[r.status]}</span> {r.status === "VERIFIED" && r.scope === "record" ? "Record verified (no file checked)" : STATUS_TEXT[r.status]}
        {r.selfAttestation && <span className="badge warn">self-attestation</span>}
      </h3>
      <p>{r.reason}</p>
      {r.caveats && r.caveats.length > 0 && (
        <ul className="caveats">
          {r.caveats.map((c, i) => <li key={i}>⚠ {c}</li>)}
        </ul>
      )}
      {r.supersededBy?.map((s) => <p key={s} className="muted">Corrected by: <Tx sig={s} /></p>)}
      {r.signature && (
        <p className="muted">
          Transaction: <Tx sig={r.signature} />
          {r.slot !== undefined && <> · slot {r.slot}</>}
          {r.blockTime ? <> · block time {new Date(r.blockTime * 1000).toISOString()} (validator-estimated)</> : null}
        </p>
      )}
      {r.rpc && <p className="muted small">Read from RPC: <span className="mono">{r.rpc}</span> (you can change it at the bottom of the page and re-check).</p>}
      <details>
        <summary>Checks performed ({r.checks.length})</summary>
        <ul className="checks">
          {r.checks.map((c, i) => (
            <li key={i} className={c.ok === true ? "ok" : c.ok === false ? "bad" : "na"}>
              {c.ok === true ? "✔" : c.ok === false ? "✖" : "–"} <b>{c.name}</b> {c.detail && <span className="muted">— {c.detail}</span>}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
