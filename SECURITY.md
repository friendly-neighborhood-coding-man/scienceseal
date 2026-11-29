# Security policy

ScienceSeal is a hackathon-stage, **devnet-only** research tool. Do not use it with mainnet wallets or real funds.

## Reporting
Please open a private security advisory on the GitHub repository (Security → Report a vulnerability) or, if unavailable, an issue that contains no exploit details asking for a contact. We especially want reports of any input that produces a **false "Verified"** result.

## Scope highlights
- Verification logic in `src/core/verify.ts` and receipt parsing in `src/core/receipt.ts`.
- Leakage of artifact contents or salts.
- CLI handling of keypair files.

## Practices
- No secrets in the repository; disposable devnet keys used for tests live outside the repo (`SCIENCESEAL_KEY_DIR`).
- The app has no backend and stores data only in the user's browser.
- See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for known limitations.
