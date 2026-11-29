# Development status (resume point)

Last updated: 2026-11-29 04:15 UTC

## Done
- Core protocol library (`src/core`), 41 unit tests passing (mocked RPC), incl. regressions for the independent review.
- Web app (seal, verify, timeline, attest, docs, labelled SIMULATED tutorial) built and deployed to GitHub Pages by the `CI and GitHub Pages` workflow.
- CLI (`cli/scienceseal.ts`), agent skill, Playwright tests (5/5 pass, incl. one real-devnet UI seal+verify).
- Real devnet run with disposable wallets; evidence in `docs/devnet-evidence/`.
- Docs: SPEC, THREAT_MODEL, RELATED_WORK, ARCHITECTURE, VERIFYING, AGENTS, SUBMISSION, DEMO_SCRIPT.

## Remaining (operator)
- Record the ≤3-minute demo video (docs/DEMO_SCRIPT.md) with Phantom on devnet.
- Submit on the hackathon platform.

## Known gaps
- Single-RPC trust; devnet durability; unsalted review-report hash; `prev` chosen from local browser order.
