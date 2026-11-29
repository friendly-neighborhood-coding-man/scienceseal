import { useEffect, useState } from "react";
import { NETWORKS } from "../core/constants";
import { Home } from "./pages/Home";
import { Seal } from "./pages/Seal";
import { Verify } from "./pages/Verify";
import { TimelinePage } from "./pages/Timeline";
import { Attest } from "./pages/Attest";
import { Docs } from "./pages/Docs";
import { getRpcUrl, setRpcUrl } from "./wallet";

const PAGES = [
  ["home", "Overview"],
  ["seal", "Create a commitment"],
  ["verify", "Verify evidence"],
  ["timeline", "Research timeline"],
  ["attest", "Reviewer attestation"],
  ["docs", "Developer docs"],
] as const;
type PageId = (typeof PAGES)[number][0];

function route(): { page: PageId; arg: string } {
  const [p, arg = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { page: (PAGES.some(([id]) => id === p) ? p : "home") as PageId, arg: decodeURIComponent(arg) };
}

export function App() {
  const [r, setR] = useState(route());
  const [rpc, setRpc] = useState(getRpcUrl());
  useEffect(() => {
    const f = () => setR(route());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return (
    <>
      <div className="devnet-banner" role="note">
        Solana <b>DEVNET</b> (test network) only · no real funds · devnet history is not guaranteed to be kept forever
      </div>
      <header>
        <a href="#/home" className="brand">
          <span className="logo" aria-hidden>✔</span> ScienceSeal
        </a>
        <nav aria-label="Main">
          {PAGES.map(([id, label]) => (
            <a key={id} href={`#/${id}`} aria-current={r.page === id ? "page" : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        {r.page === "home" && <Home />}
        {r.page === "seal" && <Seal />}
        {r.page === "verify" && <Verify />}
        {r.page === "timeline" && <TimelinePage initial={r.arg} />}
        {r.page === "attest" && <Attest initial={r.arg} />}
        {r.page === "docs" && <Docs />}
      </main>
      <footer>
        <details>
          <summary>RPC endpoint (advanced)</summary>
          <p className="help">Verification reads directly from any Solana devnet RPC you choose. ScienceSeal runs no server.</p>
          <input aria-label="RPC URL" value={rpc} onChange={(e) => setRpc(e.target.value)} />
          <button onClick={() => { setRpcUrl(rpc.trim() === NETWORKS.devnet.defaultRpc ? "" : rpc.trim()); }}>Save</button>
        </details>
        <p className="muted">
          ScienceSeal proves <i>integrity and chronology</i> of disclosed commitments. It does not prove a hypothesis is true, that an experiment happened, or that all
          experiments were disclosed. Open source (Apache-2.0).
        </p>
      </footer>
    </>
  );
}
