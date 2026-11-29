import { MEMO_PROGRAM_ID } from "../../core/constants";

export function Docs() {
  return (
    <div className="page docs">
      <h1>Developer documentation</h1>
      <p>Full specification, threat model and agent integration guide are in the repository <code>docs/</code> folder. Summary:</p>
      <h2>Commitment format (v1)</h2>
      <pre>{`artifactSha256 = SHA-256(exact artifact bytes)
salt           = 32 random bytes (hex)
commitment     = SHA-256( "scienceseal:v1:commitment" || 0x00
                          || LP(projectId) || LP(type)
                          || artifactSha256[32] || salt[32] )
LP(x)          = 2-byte big-endian length || UTF-8(x)`}</pre>
      <h2>On-chain record</h2>
      <p>One legacy Solana transaction per record, signed by the author:</p>
      <ol>
        <li>System transfer of <b>0 lamports</b> to the project's index address <code>SHA-256("scienceseal:v1:project-tag" || 0x00 || projectId)</code>, so anyone can list the project's history with <code>getSignaturesForAddress</code>. No funds move.</li>
        <li>SPL Memo (<code>{MEMO_PROGRAM_ID}</code>) with the author as its only signer and one of:</li>
      </ol>
      <pre>{`scienceseal:v1|P|<projectId>|<projectMetaHash>
scienceseal:v1|C|<projectId>|<type>|<commitment>|<prevSig|->|<amendsSig|->
scienceseal:v1|A|<projectId>|<targetSig>|<verdict>|<reportSha256|->`}</pre>
      <h2>Verification algorithm</h2>
      <ol>
        <li>Strictly validate the receipt (schema, devnet chain id, field formats, memo consistency).</li>
        <li>Recompute the commitment from the opening; hash the artifact and compare.</li>
        <li>Confirm the RPC's genesis hash is devnet's.</li>
        <li>Fetch the <b>finalized</b> transaction; require success, exactly one ScienceSeal memo, memo text equal to the receipt, memo signer equal to the expected author.</li>
        <li>Fetch the project-creation transaction; require the same project id, metadata hash and owner, and that it precedes the commitment.</li>
      </ol>
      <h2>CLI for research agents</h2>
      <pre>{`npx tsx cli/scienceseal.ts hash ./protocol.md
npx tsx cli/scienceseal.ts prepare ./predictions.json --type prediction --project <id>
npx tsx cli/scienceseal.ts verify ./predictions.json --receipt ./receipt.json --expect-author <wallet>
npx tsx cli/scienceseal.ts timeline <projectId>`}</pre>
      <p>All commands print machine-readable JSON; <code>verify</code> exits 0 only on VERIFIED. Signing requires an explicitly provided devnet keypair file.</p>
    </div>
  );
}
