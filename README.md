# ScienceSeal

**Science should be verifiable, not just believable.**

**Live app:** https://friendly-neighborhood-coding-man.github.io/scienceseal/ · **Real devnet evidence:** [docs/devnet-evidence](docs/devnet-evidence/SUMMARY.json) · **Submission:** [docs/SUBMISSION.md](docs/SUBMISSION.md)

ScienceSeal lets researchers and AI research agents seal hypotheses, protocols, evaluation criteria, predictions and results **before** outcomes are known, and lets anyone **independently verify** later that a disclosed file is byte-for-byte what was sealed, when, and by which wallet. Files never leave your device; only a salted 32-byte fingerprint is recorded on **Solana devnet** with the official Memo program.

> ⚠️ Devnet only (test network, no real funds, no guaranteed long-term data retention). ScienceSeal proves *integrity and chronology of disclosed commitments*. It does **not** prove a hypothesis is true, that an experiment happened, that all experiments were disclosed, or that results were not seen before sealing.

## What you can do
- **Create a commitment**: create a project, then seal text or any file as a hypothesis / protocol / evaluation criteria / prediction / result. Corrections create new linked records; originals stay.
- **Verify evidence**: drop a file + receipt → one of *Verified, Artifact mismatch, Invalid or inconsistent receipt, Transaction not found, Pending confirmation, Verification unavailable*.
- **Reviewer attestation**: a second wallet signs a typed statement (integrity verified, replication attempted / succeeded / failed, inconclusive) with an optional report hash. Self-attestation is detected and labelled.
- **Research timeline**: rebuilt directly from the chain for a project ID, with explorer links; never claimed to be exhaustive.
- **Portable receipts**: public receipt (shareable now) + full receipt (with the private salt, for disclosure). Verifiable with the CLI, the web app, or by hand (`docs/VERIFYING.md`).
- **Agents**: JSON CLI + `skills/scienceseal/SKILL.md`.

## Quick start
```bash
npm ci
npm run dev           # web app on http://localhost:5173
npm test              # unit tests (mocked RPC)
npm run build         # static site in dist/ (deploy anywhere)
npx playwright test --trace off            # browser E2E (real-devnet test needs SCIENCESEAL_E2E_KEY)
SCIENCESEAL_KEY_DIR=~/.scienceseal-test-keys npm run devnet:e2e   # real devnet run with disposable keys
```
Wallet: Phantom or Solflare in **Devnet/testnet mode**, funded from https://faucet.solana.com (test SOL).

## Documentation
- [docs/SPEC.md](docs/SPEC.md) – commitment, memo and receipt format; verification algorithm
- [docs/VERIFYING.md](docs/VERIFYING.md) – verify with the app, the CLI, or by hand
- [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) – threats, mitigations, residual risks, privacy
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – components and dependencies
- [docs/AGENTS.md](docs/AGENTS.md) – Claude Code / Codex / agent integration
- [docs/RELATED_WORK.md](docs/RELATED_WORK.md) – prior art and positioning
- [docs/SUBMISSION.md](docs/SUBMISSION.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), [docs/STATUS.md](docs/STATUS.md)

## License
Apache-2.0 (see [LICENSE](LICENSE)). Third-party dependencies keep their own licenses (MIT, Apache-2.0, BSD, ISC; `rpc-websockets`, a transitive dependency of `@solana/web3.js`, is LGPL-3.0 and used unmodified). All example research data in this repository is synthetic.
