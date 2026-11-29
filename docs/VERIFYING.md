# Verifying ScienceSeal evidence without ScienceSeal

You need: the artifact file, its **full** receipt (`*.FULL-receipt.json` / `*.receipt.json`) and any Solana devnet RPC.

## Option A – web app
Open the app → **Verify evidence** → choose the file and the receipt → enter the researcher's wallet (from a source you trust) → **Verify**.

## Option B – CLI
```bash
npm ci
npx tsx cli/scienceseal.ts verify ./protocol.md --receipt ./protocol.receipt.json --expect-author <wallet>
echo $?   # 0 only if VERIFIED
```

## Option C – by hand (no ScienceSeal code at all)
```bash
# 1. Artifact hash must equal receipt.opening.artifactSha256
sha256sum protocol.md

# 2. Re-derive the commitment (Python 3, standard library only)
python3 - <<'PY'
import json, hashlib
r = json.load(open("protocol.receipt.json"))
lp = lambda s: len(s.encode()).to_bytes(2, "big") + s.encode()
pre = b"scienceseal:v1:commitment\x00" + lp(r["project"]["id"]) + lp(r["type"]) \
      + bytes.fromhex(r["opening"]["artifactSha256"]) + bytes.fromhex(r["opening"]["salt"])
c = hashlib.sha256(pre).hexdigest()
print("commitment ok:", c == r["commitment"])
print("expected memo:", "scienceseal:v1|C|%s|%s|%s|%s|%s" % (r["project"]["id"], r["type"], c, r["prev"] or "-", r["amends"] or "-"))
PY

# 3. Fetch the finalized transaction and compare the memo and signer
curl -s https://api.devnet.solana.com -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getTransaction","params":["<signature>",{"encoding":"jsonParsed","commitment":"finalized","maxSupportedTransactionVersion":0}]}'
```
In the response check: `meta.err` is `null`; there is a `spl-memo` instruction whose `parsed` text equals the expected memo; the author wallet appears in `accountKeys` with `signer: true`. Repeat step 3 for `project.signature` (memo `scienceseal:v1|P|<id>|<metaHash>`, same signer, earlier slot). Or simply open the transaction in https://explorer.solana.com/?cluster=devnet.

## Caveats
- Devnet is a test network; old transactions may be pruned by some RPC providers. "Transaction not found" on one RPC is not proof of forgery; try another.
- Block time is estimated by validators; slot order is the authoritative ordering.
