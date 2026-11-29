# Threat model

**Assets:** integrity of sealed artifacts; correct chronology; correct attribution to a wallet; confidentiality of unreleased research; honesty of the verification verdict.
**Trust assumptions:** SHA-256 is collision/preimage resistant; Ed25519 signatures are unforgeable; Solana devnet finality is honest-majority; the verifier's own device and browser are not compromised; the verifier obtains the researcher's wallet address from a trusted source.
**Out of scope:** proving that experiments happened, that results are correct, that nothing was withheld, or who controls a wallet.

| Threat | Mitigation | Residual risk |
|---|---|---|
| Artifact substitution (edit the protocol after seeing results) | Verifier re-hashes the exact bytes; any change → `ARTIFACT_MISMATCH`. | Researcher may seal multiple variants and disclose the convenient one. The timeline shows all of a project's records, but sealing under *another* project or wallet cannot be detected. |
| Receipt forgery (fake receipt pointing to a real tx) | Receipt memo must equal on-chain memo byte-for-byte; signer checked on-chain; opening must reproduce digest. | None known within assumptions. |
| Signer impersonation | Memo signer must be a tx signer and equal expected author; UI asks the verifier for the expected wallet from an independent source. | If the verifier trusts the receipt's own `author`, they only learn "some wallet sealed this". Shown explicitly in the result text. |
| Metadata tampering (prettier title) | Public title/description must hash to the on-chain `projectMeta`. | Labels (`label`, `fileName`) are untrusted and displayed as such. |
| Replay / duplicate commitments | Each record is a distinct tx; project id and type are inside the digest; timeline shows duplicates. | Re-sealing the same file is allowed (random salt) and visible. |
| Cross-project substitution | `projectId` is inside the commitment and memo; project tx must match id, metaHash and owner and precede the commitment. | — |
| Cross-network confusion | Receipt must name devnet chain id + genesis; RPC genesis hash checked before reading. Mainnet/testnet receipts are rejected. | — |
| Unconfirmed / failed transactions | Only `finalized` transactions verify; confirmed-but-not-finalized → `PENDING`; failed → `INVALID_RECEIPT`. | — |
| RPC errors / lying RPC | Errors → `UNAVAILABLE` (never mismatch/verified). A *malicious* RPC could hide a tx (→ not found) or fabricate one. | Users can switch RPC (footer setting / `SCIENCESEAL_RPC`). Fabrication by a single RPC is not detected; cross-checking several RPCs is future work. |
| Malformed / oversized files | Receipts ≤64 KiB, strict schema with unknown-field rejection; artifacts hashed locally, 200 MB UI cap; memo parser length-bounded and canonical. | Very large files → use CLI. |
| Malicious public metadata (XSS) | React escapes all text; no `dangerouslySetInnerHTML`; explorer links built from validated base58 only. | — |
| Low-entropy guessing ("A > B") | 256-bit secret salt; public receipt omits salt and artifact hash. | Once the full receipt is shared, guessing is possible (by design: that is disclosure). |
| Misleading reviewer attestations | Attestations are typed statements, verified only as "this wallet said this about that commitment"; self-attestation detected and labelled; UI states it is not proof of correctness. | Sybil reviewers (many wallets of one person) are not detectable without identity. |
| Spam at the project index address | Anyone can write there; ownership is derived, not first-come; non-owner commitments and dangling attestations are marked "not trusted"; history is paginated; unreadable records are counted and reported. | Very large spam volumes (>5000) stop pagination (warned) and slow loading. |
| Project squatting / front-running a project id | Project id = H(owner key, nonce); verifier and timeline accept only the `P` record whose signer derives the id (found by independent review, fixed). | — |
| Attesting a record that a stranger wrote into a project | Attestation verification requires the target to be signed by the project owner (owner bound to id). | — |
| Researcher inspects results before sealing | Not preventable by cryptography. Stated prominently in UI and docs. | Inherent. |
| Devnet data loss / resets | Disclosed everywhere; receipts contain everything needed to re-check if any archive retains the tx. | Inherent to devnet. Production would need mainnet + an independent anchor (e.g., OpenTimestamps). |
| Key compromise | Out of scope; a compromised key can create new records but cannot alter or backdate existing ones. | — |
| Supply chain (npm deps) | Small dependency set; lockfile committed; no install scripts of our own. | `@solana/web3.js` v1 brings transitive deps (incl. LGPL `rpc-websockets`). |

## Privacy
- Artifacts never leave the device in the web app or CLI. Only the commitment digest, project id, type and links are public.
- The commitment **type** and **timing** are public metadata (e.g., "a prediction was sealed on date X").
- Project title/description are private by default (only a salted hash is on-chain); public only if the researcher opts in. Private labels are stripped from public receipts.
- Review report hashes are unsalted: a very short report could be guessed from its hash.
- The web app stores receipts in `localStorage` for convenience; the full receipt there contains the salt. A "Forget local data" button clears it.

## Independent review
A separate reviewer agent (fresh context, no access to the author's reasoning) reviewed the code on 2026-11-29 and found 3 critical issues (project squatting, attestations of non-owner records, spam takeover of timeline ownership) and 8 important ones. All critical issues and I-1…I-7 were fixed with regression tests (`tests/core.test.ts`, "review findings"). Not fixed: single-RPC trust (I-7 partially: RPC shown and switchable), devnet durability (I-8, documented), unsalted report hash, `prev` derived from local order.
