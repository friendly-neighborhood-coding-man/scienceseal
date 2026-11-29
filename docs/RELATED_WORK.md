# Related work and positioning

Research was time-boxed (hackathon). Sources were consulted on 2026-11-29 unless marked "background knowledge"; claims marked that way were not re-checked during the hackathon and should be verified before being cited.

**ScienceSeal is not the first blockchain-based research timestamping or preregistration tool.** Hash-anchoring of research documents is a known, well-published idea. ScienceSeal's contribution is a specific, carefully scoped combination: a domain-separated, salted, project- and type-bound commitment format; typed research commitments with an explicit correction chain; independent reviewer attestations with self-attestation labelling; server-independent discovery and verification; and an explicit, tested state machine that never turns an RPC failure into a "tampered" or "verified" verdict.

## Prior art

| Work | What it does | Relation to ScienceSeal |
|---|---|---|
| Irving & Holden, *How blockchain-timestamped protocols could improve the trustworthiness of medical science*, F1000Research 2016 (https://europepmc.org/article/MED/27239273) | Timestamped a clinical-trial protocol's SHA-256 on Bitcoin to detect outcome switching. | The core idea ScienceSeal builds on. We add salting, typed commitments, corrections, attestations and a verifier. |
| Nugent et al., *Improving data transparency in clinical trials using blockchain smart contracts*, F1000Research 2016 (https://pmc.ncbi.nlm.nih.gov/articles/PMC5357027) | Ethereum smart contracts as trial "administrators". | Heavier approach (custom contracts). We deliberately use no custom program. |
| OpenTimestamps (https://en.wikipedia.org/wiki/OpenTimestamps, https://github.com/WebOfTrustInfo/rwot3-sf/blob/master/topics-and-advance-readings/opentimestamps.md) | Free, trust-minimized Bitcoin timestamps via Merkle aggregation; local hashing with a nonce; verification against Bitcoin headers. | Better for durable, cheap *existence* proofs. It has no notion of author signature, research types, corrections or reviewer statements. A natural complement: a future version can also anchor ScienceSeal commitments with OTS. |
| OSF Registrations (https://osf.io) — background knowledge | Frozen, timestamped preregistrations hosted by the Center for Open Science, with optional embargo. | The standard for preregistration *content and workflow*. Its timestamps are trusted to the platform. ScienceSeal can complement it (seal the OSF PDF) rather than replace it. |
| AsPredicted (https://aspredicted.org) — background knowledge | Short, private-until-released preregistrations with a server-side date. | Same: workflow and templates are its strength; timestamp trust rests on the operator. |
| Wittek et al. 2020, bloxberg research blockchain (cited in the Algorand guide below) | Research-consortium chain with proof-of-existence certificates. | Similar purpose on a permissioned research chain. |
| *Quantum-resistant timestamping for open science: a non-technical guide* (Algorand), 2026 (https://tandfonline.com/doi/full/10.1080/29974100.2026.2639409) | Explains hashing preregistrations into Algorand transaction notes for non-technical researchers. | Same pattern on another chain, manual workflow, no verifier tooling or attestations. |
| snaproot, arXiv 2606.10625 (2026) (https://arxiv.org/abs/2606.10625) | SHA-256 file anchoring on Solana with a threat model; separates existence proof from authorship proof; evaluated on Devnet. | Closest academic Solana work on generic file integrity. ScienceSeal adopts the same existence/authorship separation and adds research-specific semantics, salting, corrections and attestations. |
| SolSci (https://solanascience.vercel.app) | Solana program storing research file hashes in PDAs with endorsements. | Closest Solana product. Uses a custom program and unsalted hashes; endorsements are counts. ScienceSeal uses the official Memo program, salted commitments, typed verdicts and self-attestation flags. |
| Inked (https://github.com/ssolit/Inked), UPenn Blockchain Conference hackathon 2023 | "Proof of discovery" on Solana with private storage and NFT gating. | Focus on scooping/priority and private sharing; ScienceSeal focuses on pre-registration integrity and independent verification. |
| Deep Idea (https://github.com/eamag/deepidea) | AI research-idea tool that mints "Timestamped Research Artifact" NFTs on Solana. | NFT-based; ScienceSeal avoids tokens entirely. |

Colosseum Copilot and the Dev3pack site's detailed rules could not be inspected from the build environment (the site's FAQ answers were not present in the fetched content). Hackathon requirements used: public repo, public app URL, ≤3-minute video, deadline 2026-11-29 07:00 UTC (from the operator's brief and the hackathon homepage dates).

## What existing tools already do (and we reuse)
- SHA-256 of exact bytes, salted with a nonce (as OpenTimestamps does) → reused as the core primitive.
- Solana's official **SPL Memo program** → reused instead of writing a contract.
- Standard injected wallets (Phantom, Solflare) → reused for signing.
- Block explorers → linked, never trusted for verification.

## Gap ScienceSeal addresses
1. **Confidential, low-entropy artifacts.** A bare hash of "prediction: A > B" can be brute-forced. ScienceSeal uses a 256-bit secret salt and separates public receipts from private openings.
2. **Research semantics.** Commitments are typed (hypothesis, protocol, evaluation criteria, prediction, result) and bound to a project and type inside the digest, so a protocol commitment cannot be passed off as a prediction or moved to another project.
3. **Corrections without erasure.** Amendments reference the commitment they correct; the original stays visible.
4. **Independent review.** A second wallet can sign a typed verdict about a specific commitment; self-attestation is detected and labelled.
5. **No hidden infrastructure.** History is discoverable directly from Solana via a deterministic per-project index address; verification needs only the file, the receipt and any devnet RPC.
6. **Honest failure modes.** Six explicit states; RPC failure is never reported as tampering or success.
7. **Agent-ready.** A JSON CLI lets AI research agents seal predictions before evaluation and verify them afterwards.

## Why Solana rather than a database
- Ordering and timestamps come from an independent network, not from the party being audited (or from us).
- Records are signed with the researcher's own key; a database row is not.
- Anyone can re-verify with any RPC node; there is no account, API key or ScienceSeal server in the trust path.
- Low fees and ~seconds to finality make one transaction per commitment practical (relevant for agents that seal many predictions).
- Limits: devnet is a test network without data-retention guarantees; wallet ≠ real-world identity; block time is validator-estimated.

## Supported differentiation claims
- Only claims about ScienceSeal's own design are made; we do not claim to be first or unique.
