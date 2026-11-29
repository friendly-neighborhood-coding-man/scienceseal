# Dev3pack Global Hackathon submission — ScienceSeal

- **Project name:** ScienceSeal
- **Tagline:** Science should be verifiable, not just believable.
- **Repository:** https://github.com/friendly-neighborhood-coding-man/scienceseal
- **Live app:** https://friendly-neighborhood-coding-man.github.io/scienceseal/ (GitHub Pages, static, no backend)
- **Demo video:** `ScienceSeal_Demo.mp4` (2:46, 1280×720 H.264, AAC narration + burned-in English captions). Operator uploads it and pastes the public link here.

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
Automated, mocked (no network): 41 unit tests (commitment derivation incl. fixed test vector, artifact/receipt/signer/project/type/network rejection, failed/pending/missing transactions, RPC failure → "unavailable", attestations incl. self-attestation, timeline amendments and spam, export/re-import, regressions for every independent-review finding).

Browser (Playwright, Chromium): overview content; malformed receipt → invalid; SIMULATED tutorial (labelled); bundled real-devnet example verifies and its edited copy is rejected; **real devnet**: seal through the UI with an injected disposable test wallet, download receipt, verify original (Verified) and modified (Artifact mismatch).

Real devnet script (`scripts/devnet-e2e.ts` + `scripts/devnet-reverify.ts`): see Evidence.

## Known limitations
- Devnet only; devnet history is not guaranteed to be retained.
- A wallet is not a real-world identity; reviewers may be Sybils.
- Cannot prove experiments happened, that results are correct, that nothing was withheld, or that results weren't seen before sealing.
- A single malicious RPC could hide or fabricate transactions; users can switch RPC, but multi-RPC cross-checking is future work.
- Timeline discovery is limited to 200 records per project page.

## Evidence (real devnet transactions, synthetic research data)
Researcher wallet `GeBmoFu2F1cj2oRryMpJpBeUYWiAJ4ifrJUgErWFG36u`, reviewer wallet `QwRYDHCe98EtTRxEt8Vo6Q6CGADwReY9q7optBmR5Xz`, project `18e5fb93cf0496fe75bc6de08272e669`.

| Record | Transaction |
|---|---|
| Project created | https://explorer.solana.com/tx/2E9FZDvYG511GvL2mHSZ8XArqvJS21zLx4dkkcFdTyEisotAYJQ3qoufE5ZUhYzecZSH3LRujUCeBJ9swdKdk6Pa?cluster=devnet |
| Protocol sealed | https://explorer.solana.com/tx/2rUAVEoRFVJC2qrbfVdtC3ZNxT7zqoEuZKv1YmtbdRoL66eNxdtLrkb8QjB6CDfiCp6PoFWyNsC9VBubB7MkD22a?cluster=devnet |
| Prediction sealed (prev = protocol) | https://explorer.solana.com/tx/247avQvDGayJuWireXD9UUoG7rbYdeAKP8bSHvPbBVZnmv4e7P9ATzXWMGdvW5fJNnuHYTzSe648d4MqRTMiPd9e?cluster=devnet |
| Prediction corrected (amends prediction) | https://explorer.solana.com/tx/2Cc3xfdkbVL6bksLJ361CMT7CiFJ4hQYJJ37uZn3m2MZUuq4tAmmCRzZ3kvjCfo5NNi7USyZBUiPVD4iwwTnDUfh?cluster=devnet |
| Independent reviewer attestation (integrity, with report hash) | https://explorer.solana.com/tx/2EF4DAhBUnzzD7gXyq7HHFqtfb3sPHeAtSfunbv6vrQACpTRUzL8gQPZMmnaCtXSMarzB2FXo686Re22G11yzD2s?cluster=devnet |
| Self-attestation by researcher (to show labelling) | https://explorer.solana.com/tx/2mjAUohqsokHPCep7fmnjwpVRkL5WvaUybQvvmMz9PNHM2u3WGKiAp4uv28yHhJ4XDBS5A6gKABJGEynV2imCRBK?cluster=devnet |

Independent re-verification results (`docs/devnet-evidence/SUMMARY.json`):
- `verify_unchanged_protocol`: VERIFIED
- `verify_modified_protocol`: ARTIFACT_MISMATCH
- `verify_wrong_expected_signer`: INVALID_RECEIPT
- `verify_prediction`: VERIFIED (corrected later)
- `verify_prediction_corrected`: VERIFIED
- `verify_public_receipt_record_only`: VERIFIED (record only)
- `verify_attestation`: VERIFIED
- `verify_self_attestation`: VERIFIED (self-attestation)
- `timeline`: project:valid, commitment:protocol:valid, commitment:prediction:valid(superseded), commitment:prediction:valid, attestation:valid, attestation:valid(self) | fetchFailures=0

Note: during the first run, two attestation checks returned **Verification unavailable** because the public devnet RPC answered HTTP 429 (rate limit). That is the intended honest behaviour; we added retry with backoff to the RPC reader and re-verified with the results above.

## Demo video (ScienceSeal_Demo.mp4)
- 2:46, 1280×720, H.264 High / AAC 48 kHz stereo, 30 fps, about 10 MB. Narration is offline Piper TTS (LJSpeech voice, public domain); captions are burned in.
- Recorded with Playwright against `vite preview` of commit 57c458c, the same commit deployed to GitHub Pages.
- Each scene carries a badge: **REAL SOLANA DEVNET**, **SIMULATED · not blockchain evidence**, or **REAL CLI OUTPUT**.
- During recording, a live seal through the UI created two new devnet transactions with the disposable test wallet. The key was never shown on screen.
  - Project: https://explorer.solana.com/tx/2Xn2pUXdyCc1XN16DGbiEsZwrPsjn3deGwtznSvRknBEx38BwUgZiAtbPi7FiPu4hxdeXwZYV4emihXumwB3ZSxm?cluster=devnet
  - Protocol commitment: https://explorer.solana.com/tx/rgQXeti3mnCeqww6KtcZDjinHhYDWoAwKY6Emu2n763QLp913SzT68VLWpeJpoLY8DPFkGY3mVspwuErfBnnRRS?cluster=devnet
- The verify, attestation and timeline scenes reuse the evidence transactions listed above.
- The explorer scene uses real Solana Explorer screenshots of the reviewer attestation. They were captured in a normal browser because the recording browser hit Explorer's bot check.
- The CLI scene shows captured real CLI output.
