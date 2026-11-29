# Development status (resume point)

Last updated: 2026-11-29 03:56 UTC

## Done
- Core protocol library (`src/core`), 32 unit tests passing (mocked RPC).
- Web app (seal, verify, timeline, attest, docs) builds as a static site.
- CLI (`cli/scienceseal.ts`), agent skill, Playwright tests (offline tests pass).
- Docs: SPEC, THREAT_MODEL, RELATED_WORK, ARCHITECTURE, VERIFYING, AGENTS.

## Blocked / pending
- Real devnet run: test wallet `GeBmoFu2F1cj2oRryMpJpBeUYWiAJ4ifrJUgErWFG36u` has 0 SOL. The devnet RPC faucet returns 410 (closed); faucet.solana.com asks AI agents not to use it. Needs a human airdrop. Then: `SCIENCESEAL_KEY_DIR=<dir with researcher.json/reviewer.json> npm run devnet:e2e`.
- Publishing: no valid GitHub token or Vercel login in the build environment.

## Next
1. Run devnet E2E → copy `docs/devnet-evidence/{protocol.md,protocol.receipt.json}` into `public/examples/devnet/` → rebuild.
2. Playwright real-devnet test with `SCIENCESEAL_E2E_KEY`.
3. Fill tx links in SUBMISSION.md.
