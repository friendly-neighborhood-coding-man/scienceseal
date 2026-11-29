# Contributing

1. `npm ci`, then `npm test` and `npm run build` must pass.
2. Any change to `src/core/commitment.ts`, `receipt.ts` or `verify.ts` needs tests in `tests/` covering both acceptance and rejection, and must not change the v1 test vector (`tests/__snapshots__`). Protocol changes require a new version tag (`scienceseal:v2`).
3. Never present simulated data as on-chain evidence; label synthetic examples clearly.
4. Do not commit keys, `.env` files or real (non-synthetic) research data.
5. Keep the UI plain-English and honest about limits.

By contributing you agree your contributions are licensed under Apache-2.0.
