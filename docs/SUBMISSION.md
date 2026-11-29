# Dev3pack Global Hackathon submission — ScienceSeal

- **Project name:** ScienceSeal
- **Tagline:** Science should be verifiable, not just believable.
- **Repository:** _TBD — not yet published (see STATUS.md)_
- **Live app:** _TBD — not yet deployed (see STATUS.md)_
- **Demo video:** _TBD (script: docs/DEMO_SCRIPT.md)_

## Short description
ScienceSeal lets researchers and AI research agents seal hypotheses, protocols, evaluation criteria, predictions and results on Solana before outcomes are known, and lets any reviewer independently verify later that a disclosed file is exactly what was sealed, when, and by which wallet, without publishing confidential data or trusting ScienceSeal.

## Problem
Preregistration and held-out evaluation only build trust if outsiders can check that hypotheses, metrics and predictions were fixed *before* results were known and not edited afterwards. Today reviewers usually have to trust a platform's server timestamp or the authors' word. They cannot easily check whether evaluation criteria changed after experiments, whether predictions were adjusted after labels became available, whether an independent evaluator received the originally committed artifact, or whether unfavourable records were silently replaced. This matters more as AI agents run large numbers of computational experiments.

## Product
1. **Seal**: the browser hashes the file (SHA-256) with a secret 256-bit salt, bound to project and commitment type; a Solana devnet transaction signed by the researcher's wallet records the fingerprint via the official Memo program.
2. **Receipts**: a public receipt (shareable immediately) and a full receipt with the private opening (for disclosure).
3. **Verify**: anyone re-hashes the file and checks the finalized transaction (network, signer, payload, project record) from any RPC; six explicit result states; network failures are never reported as tampering.
4. **Reviewer attestations**: a second wallet signs typed verdicts (integrity verified, replication attempted/succeeded/failed, inconclusive) with optional report hash; self-attestation is labelled.
5. **Timeline**: rebuilt from the chain via a per-project index address; corrections are new linked records; never claimed complete.
6. **Agents**: JSON CLI and an agent skill so Claude Code / Codex-style agents can seal predictions before evaluation.

## Why Solana
Independent ordering and timestamps, signatures by the researcher's own key, public re-verifiability from any node with no account or API, and fees/finality cheap and fast enough for one transaction per commitment (practical for agents). We use only official programs (System, SPL Memo): no custom contract, no token.

## Architecture
Static Vite/React/TypeScript app, no backend. Shared `src/core` library (hashing, memo format, strict receipt parser, dependency-free JSON-RPC verifier, timeline). See docs/ARCHITECTURE.md and docs/SPEC.md.

## Built during the hackathon
All ScienceSeal code, protocol design, tests and docs in this repository were written during the hackathon (Nov 28–29, 2026). No template was used.

## Third-party components
`@solana/web3.js` v1, `bs58`, `buffer`, React, Vite, Vitest, Playwright, TypeScript, tsx; Solana System and SPL Memo programs; Solana devnet public RPC.

## Verified functionality
_See "Evidence" below and docs/STATUS.md for what was actually run._

## Known limitations
- Devnet only; devnet history is not guaranteed to be retained.
- A wallet is not a real-world identity; reviewers may be Sybils.
- Cannot prove experiments happened, that results are correct, that nothing was withheld, or that results weren't seen before sealing.
- A single malicious RPC could hide or fabricate transactions; users can switch RPC, but multi-RPC cross-checking is future work.
- Timeline discovery is limited to 200 records per project page.

## Evidence (real devnet transactions)
_Filled in after the devnet run; see docs/devnet-evidence/SUMMARY.json._
