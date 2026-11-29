# Using ScienceSeal from AI research agents (Claude Code, Codex, others)

ScienceSeal needs no LLM. Agents call the CLI and read JSON.

## Pattern: seal before you evaluate
1. Agent writes `protocol.md` and `predictions.json` **before** touching held-out labels.
2. `scienceseal seal predictions.json --type prediction --project-file project.json --keypair $DEVNET_KEY` → receipt.
3. Agent evaluates; writes `results.json`; seals it with `--type result`.
4. Reviewer (human or another agent with its own key) runs `scienceseal verify predictions.json --receipt predictions.json.scienceseal-receipt.json --expect-author <agent wallet>` and optionally records an attestation in the web app.

## Commands (all print JSON; non-zero exit on failure)
```
npx tsx cli/scienceseal.ts hash <file>
npx tsx cli/scienceseal.ts prepare <file> --type <type> --project <id>          # offline, no signing
npx tsx cli/scienceseal.ts new-project --title "…" --keypair <devnet-key.json> --out project.json
npx tsx cli/scienceseal.ts seal <file> --type <type> --project-file project.json --keypair <devnet-key.json> [--prev <sig>] [--amends <sig>]
npx tsx cli/scienceseal.ts verify <file> --receipt <receipt.json> [--expect-author <wallet>]
npx tsx cli/scienceseal.ts verify-attestation --receipt <a.json> [--report <file>] [--expect-reviewer <wallet>]
npx tsx cli/scienceseal.ts timeline <projectId>
```

## Safety rules for agents
- Signing requires an explicit `--keypair` path to a **dedicated, disposable devnet key**. The CLI never reads `~/.config/solana/id.json` or any wallet automatically, and refuses to sign if the RPC is not devnet.
- Never give an agent access to a mainnet or personal wallet.
- Treat `*.receipt.json` (full receipts) as confidential until disclosure; publish `*.public.json`.
- `verify` returning `UNAVAILABLE` means "retry later", not "tampered".

See `skills/scienceseal/SKILL.md` for a drop-in agent skill.
