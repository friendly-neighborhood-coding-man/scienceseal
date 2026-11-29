# Architecture

```
            researcher device                                   Solana devnet                      verifier device
 ┌──────────────────────────────────┐                ┌──────────────────────────────┐   ┌──────────────────────────────────┐
 │ artifact bytes ─► SHA-256        │                │ tx signed by researcher       │   │ artifact + full receipt           │
 │ + 32B salt + projectId + type    │  sign (wallet) │  • 0-lamport transfer → tag   │   │  re-hash, re-derive commitment    │
 │ ─► commitment ─► Memo ───────────┼───────────────►│  • Memo "scienceseal:v1|C|…"  │◄──┤  getGenesisHash / getTransaction │
 │ receipt (public + private opening)│               │ finalized, ordered by slot    │   │  check memo, signer, project tx   │
 └──────────────────────────────────┘                └──────────────────────────────┘   └──────────────────────────────────┘
```

- **No backend.** The web app is a static site (Vite + React + TypeScript). All hashing uses Web Crypto in the browser; Node 20+ uses the same code.
- **`src/core/`** is a framework-free library shared by the web app, CLI, tests and the devnet script:
  - `commitment.ts` – hashing, domain separation, memo encode/strict parse.
  - `receipt.ts` – receipt types, strict validation, public/private split.
  - `rpc.ts` – ~80-line JSON-RPC reader (3 read methods + history). Verification does **not** depend on `@solana/web3.js`.
  - `verify.ts` – the verification state machine for commitments and attestations.
  - `timeline.ts` – server-free discovery via the project tag address.
  - `tx.ts` – builds the 2-instruction legacy transaction; sends via *our* devnet connection after the wallet signs (so a wallet set to another network cannot redirect the record).
  - `prepare.ts` – high-level helpers used by UI/CLI.
- **Wallets.** Any injected Solana wallet exposing `connect` + `signTransaction` (Phantom, Solflare, Backpack). Only `signTransaction` is used; we never request message signing or key export.
- **Storage.** `localStorage` keeps a convenience copy of projects/receipts. It is never consulted during verification.
- **On-chain programs.** Only official programs: System (0-lamport transfer) and SPL Memo v2. No custom smart contract, no token, no PDA.
- **Why the 0-lamport transfer?** The Memo program requires every passed account to sign, so a memo alone cannot reference the project. Making the deterministic project tag address writable in the transaction puts the record into that address's signature history, which any RPC can list. No lamports move and no account is created.

## Dependencies
Runtime: `@solana/web3.js` (v1, MIT; pulls `rpc-websockets`, LGPL-3.0, used unmodified), `bs58` (MIT), `buffer` (MIT), `react`/`react-dom` (MIT). Dev: Vite, Vitest, Playwright, TypeScript, tsx (MIT/Apache-2.0). No paid APIs, no analytics.
