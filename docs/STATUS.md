# Development status (resume point)

Last updated: 2026-11-29 04:55 UTC

## Done
- Core protocol library (`src/core`), 41 unit tests passing (mocked RPC), incl. regressions for the independent review.
- Web app (seal, verify, timeline, attest, docs, labelled SIMULATED tutorial) built and deployed to GitHub Pages by the `CI and GitHub Pages` workflow.
- CLI (`cli/scienceseal.ts`), agent skill, Playwright tests (5/5 pass, incl. one real-devnet UI seal+verify).
- Real devnet run with disposable wallets; evidence in `docs/devnet-evidence/`.
- Docs: SPEC, THREAT_MODEL, RELATED_WORK, ARCHITECTURE, VERIFYING, AGENTS, SUBMISSION, DEMO_SCRIPT.

## Remaining (operator)
- Demo video recorded: ScienceSeal_Demo.mp4 (2:46). It is not in git; the operator holds it. Upload it and paste the link into the submission.
- Submit on the hackathon platform.

## Known gaps
- Single-RPC trust; devnet durability; unsalted review-report hash; `prev` chosen from local browser order.
