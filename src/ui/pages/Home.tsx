export function Home() {
  return (
    <div className="page">
      <section className="hero">
        <h1>Science should be verifiable, not just believable.</h1>
        <p className="lead">
          ScienceSeal lets researchers and AI research agents <b>seal</b> hypotheses, protocols, evaluation criteria, predictions and results
          <b> before</b> they see the outcome, and lets anyone <b>independently verify</b> later that the disclosed file is exactly what was sealed, when, and by whom.
        </p>
        <p className="lead small">Your files never leave your device. Only a 32-byte salted fingerprint is written to the Solana devnet blockchain.</p>
        <div className="cta">
          <a className="btn primary" href="#/verify">Try verification with a real devnet example (no wallet needed)</a>
          <a className="btn" href="#/seal">Seal your own commitment</a>
        </div>
      </section>
      <section className="steps">
        <div>
          <h3>1 · Seal</h3>
          <p>Your browser hashes the exact bytes of your file (SHA-256) with a secret random salt and records the fingerprint in a Solana transaction signed by your wallet.</p>
        </div>
        <div>
          <h3>2 · Keep the receipt</h3>
          <p>You get a portable JSON receipt. Share the <i>public</i> receipt now; keep the <i>full</i> receipt (with the salt) private until you disclose.</p>
        </div>
        <div>
          <h3>3 · Verify</h3>
          <p>Anyone with the file and the full receipt can check it against the public blockchain, without trusting ScienceSeal or its website.</p>
        </div>
        <div>
          <h3>4 · Review</h3>
          <p>An independent reviewer's wallet can attach a signed attestation, e.g. "replication attempted, unsuccessful". Corrections add new records; nothing is overwritten.</p>
        </div>
      </section>
      <section className="card">
        <h2>What it proves — and what it does not</h2>
        <div className="two">
          <div>
            <h4>✔ Proves (cryptographically)</h4>
            <ul>
              <li>This exact file was committed no later than the block time of the transaction.</li>
              <li>The commitment was signed by a specific wallet.</li>
              <li>A later correction or a reviewer statement refers to that specific commitment.</li>
            </ul>
          </div>
          <div>
            <h4>✖ Does not prove</h4>
            <ul>
              <li>That the hypothesis is true or the experiment was actually run.</li>
              <li>That the researcher had not already seen the results before sealing.</li>
              <li>That every experiment was disclosed (selective sealing is possible).</li>
              <li>Who owns a wallet in real life, or that a reviewer's statement is correct.</li>
            </ul>
          </div>
        </div>
      </section>
      <section className="card">
        <h2>Why a blockchain instead of a database?</h2>
        <p>
          A timestamp held by a private database is only as trustworthy as whoever runs it, and records can be edited quietly. A Solana transaction is ordered by an
          independent network, signed by your own key, and can be re-checked by anyone with any RPC node, so neither the researcher nor ScienceSeal can quietly
          backdate or replace a commitment. (Verification trusts the RPC node you read from; you can switch nodes.) We use Solana's official Memo program: no custom smart contract, no token. Devnet is a test network that can be reset or pruned; for durable evidence a
          production deployment would target mainnet and also anchor to an independent timestamping service such as OpenTimestamps.
        </p>
      </section>
    </div>
  );
}
