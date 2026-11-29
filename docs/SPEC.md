# ScienceSeal commitment and receipt specification (v1)

Status: v1, implemented in `src/core/`. Network: **Solana devnet only** (genesis `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`, CAIP-2 `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`).

## 1. Identifiers
- `projectId`: 16 random bytes, 32 lowercase hex chars.
- `type` ∈ `hypothesis | protocol | evaluation_criteria | prediction | result`.
- `verdict` ∈ `integrity_verified | replication_attempted | replication_succeeded | replication_failed | inconclusive`.
- Signatures: base58 Solana transaction signatures (64 bytes). Wallets: base58 public keys (32 bytes).

## 2. Hashes (all SHA-256, lowercase hex)
`LP(x)` = 2-byte big-endian length ‖ UTF-8(x). Every hash starts with a distinct domain label followed by a 0x00 byte.

```
artifactSha256 = SHA256(artifact bytes, exactly as stored; no normalization)
salt           = 32 bytes from a CSPRNG
commitment     = SHA256("scienceseal:v1:commitment"   ‖ 0x00 ‖ LP(projectId) ‖ LP(type) ‖ artifactSha256[32 bytes] ‖ salt[32 bytes])
projectMeta    = SHA256("scienceseal:v1:project-meta" ‖ 0x00 ‖ LP(title) ‖ LP(description))
projectTag     = SHA256("scienceseal:v1:project-tag"  ‖ 0x00 ‖ UTF-8(projectId))      → used as a 32-byte Solana address
reportSha256   = SHA256(review report bytes)          (attestations; unsalted, optional)
```

Test vector (from `tests/__snapshots__`): projectId `0123456789abcdef0123456789abcdef`, type `protocol`, artifactSha256 `aa…aa` (64×`a`), salt `bb…bb` (64×`b`).

## 3. On-chain records
Each record is one **legacy** transaction, fee-paid and signed by the record's author, containing:
1. `SystemProgram.transfer` of **0 lamports** from the author to `projectTag` (indexing only; no value moves).
2. One SPL Memo (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) instruction whose **only** account is the author (as signer) and whose data is exactly one of:

```
scienceseal:v1|P|<projectId>|<projectMeta>
scienceseal:v1|C|<projectId>|<type>|<commitment>|<prevSig or ->|<amendsSig or ->
scienceseal:v1|A|<projectId>|<targetCommitmentSig>|<verdict>|<reportSha256 or ->
```
- `prev`: the author's previous commitment in this project (a hash-linked chain).
- `amends`: the commitment this record corrects. The corrected record remains valid history.
- A memo is valid only if re-encoding the parsed fields reproduces it byte-for-byte (canonical form). Max ~315 bytes; transactions are checked to be ≤1232 bytes.

## 4. Receipts (`scienceseal.receipt.v1`, JSON)
Commitment receipt fields: `schema, kind:"commitment", network{cluster,chainId,genesisHash}, project{id, owner, signature, metaHash, title?, description?}, type, commitment, prev, amends, author, signature, memo, slot?, blockTime?, label?, opening?`.

- **Public receipt** = receipt without `opening`. Safe to publish at sealing time; reveals only that a commitment exists.
- **Full receipt** = public receipt + `opening{artifactSha256, salt, byteLength?, fileName?}`. Private until disclosure: with it, anyone can test guesses of a low-entropy artifact.
- `slot`/`blockTime` are informational; verifiers re-read them from chain. `label` is never on-chain and is untrusted display text.
- Unknown fields are rejected. Max receipt size 64 KiB.

Attestation receipt: `schema, kind:"attestation", network, projectId, target, verdict, reportSha256, reviewer, signature, memo, slot?, blockTime?`.

## 5. Verification algorithm (commitment)
Statuses: `VERIFIED, ARTIFACT_MISMATCH, INVALID_RECEIPT, TX_NOT_FOUND, PENDING, UNAVAILABLE`.
1. Parse strictly; reject wrong schema, non-devnet network, malformed fields, inconsistent memo → `INVALID_RECEIPT`.
2. If public title/description are present, they must hash to `project.metaHash`.
3. If the verifier supplied an expected author, it must equal `author`; `author` must equal `project.owner`.
4. With an artifact: opening must reproduce `commitment` (else `INVALID_RECEIPT`); SHA-256 of the artifact must equal `opening.artifactSha256` (else `ARTIFACT_MISMATCH`).
5. RPC genesis hash must equal devnet's (else `UNAVAILABLE`); any RPC error → `UNAVAILABLE`.
6. `getTransaction(signature, finalized)`: missing → `getSignatureStatuses`: not finalized → `PENDING`; unknown → `TX_NOT_FOUND`. Failed tx → `INVALID_RECEIPT`.
7. Exactly one ScienceSeal memo; its text must equal `memo`; its single account must be a transaction signer and equal `author`.
8. The project transaction must contain a `P` memo with the same id and metaHash, signed by `project.owner`, at a slot ≤ the commitment's slot.
9. → `VERIFIED`.

Attestation: steps 1, 5–7 for the attestation (signer = reviewer), optional report hash check, then the target must be a valid `C` record of the same project at an earlier slot. `selfAttestation = (target signer == reviewer)`; it still verifies but is labelled.

## 6. Timeline
`getSignaturesForAddress(projectTag)` (finalized) → re-fetch and re-parse each transaction → keep memos for this project → sort by slot. Owner = signer of the earliest `P` record (or a verifier-supplied wallet). Commitments by non-owners and attestations about non-existent targets are shown as "not trusted". Timelines are never claimed to be complete.

## 7. Versioning
Any change to labels, field order or encodings requires `scienceseal:v2` and a new receipt schema. v1 verifiers must reject v2 data.
