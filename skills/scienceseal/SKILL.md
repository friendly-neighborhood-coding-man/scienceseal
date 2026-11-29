---
name: scienceseal
description: Seal research predictions/protocols on Solana devnet before evaluation and verify them afterwards with the ScienceSeal CLI. Use when an experiment has a held-out evaluation, pre-specified metrics, or predictions that must be provably fixed before results are known.
---

# ScienceSeal for research agents

Run from the ScienceSeal repository root (`npm ci` once). All commands print JSON.

## Before evaluation
1. Write the protocol/prediction file. Do not read held-out labels or results yet.
2. If there is no `project.json`, ask the operator for a dedicated devnet keypair path (never use a personal wallet), then:
   `npx tsx cli/scienceseal.ts new-project --title "<short title>" --keypair <key> --out project.json`
3. Seal each artifact:
   `npx tsx cli/scienceseal.ts seal <file> --type prediction --project-file project.json --keypair <key>`
   Record the returned `signature`. Keep the full receipt private; share `*.public.json`.

## After evaluation
- Seal results with `--type result --prev <prediction signature>`.
- To correct an earlier artifact, seal the corrected file with `--amends <old signature>`; never delete or overwrite the original.

## Verifying
`npx tsx cli/scienceseal.ts verify <file> --receipt <receipt.json> --expect-author <wallet>`
- `VERIFIED` → bytes match a finalized devnet commitment by that wallet.
- `ARTIFACT_MISMATCH` → the file changed since sealing. Report it; do not "fix" the receipt.
- `UNAVAILABLE` / `PENDING` → network issue; retry, do not conclude tampering.

## Always report honestly
ScienceSeal proves integrity and chronology of what was sealed, not that results are correct or that nothing else was run.
