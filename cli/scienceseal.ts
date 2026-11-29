#!/usr/bin/env -S npx tsx
/**
 * ScienceSeal CLI — for researchers and automated research agents. All output is JSON on stdout.
 *
 *   hash <file>                                         SHA-256 of exact bytes
 *   prepare <file> --type <t> --project <id> [--prev <sig>] [--amends <sig>]
 *                                                       local commitment + memo (no network, no signing)
 *   seal <file> --type <t> --project-file <project.json> --keypair <devnet-key.json> [--amends <sig>] [--out <receipt.json>]
 *   new-project --title <t> [--description <d>] --keypair <devnet-key.json> [--out <project.json>]
 *   verify <file> --receipt <r.json> [--expect-author <wallet>]     exit 0 only if VERIFIED
 *   verify-attestation --receipt <a.json> [--report <file>] [--expect-reviewer <wallet>]
 *   timeline <projectId>
 *
 * Signing commands require an explicit --keypair path (a disposable DEVNET key). The CLI never looks for default wallets.
 * Env: SCIENCESEAL_RPC (default https://api.devnet.solana.com)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Connection, Keypair } from "@solana/web3.js";
import {
  NETWORKS, COMMITMENT_TYPES, JsonRpcReader, sha256Hex, prepareCommitment, prepareProject, makeCommitmentReceipt, buildRecordTx, sendAndFinalize,
  verifyCommitment, verifyAttestation, buildTimeline, parseReceipt, toPublicReceipt, isCommitmentType, explorerTxUrl, makeProjectRef, isProjectId, deriveProjectId, type ProjectRef,
} from "../src/core";

const RPC = process.env.SCIENCESEAL_RPC ?? NETWORKS.devnet.defaultRpc;
const [cmd, ...rest] = process.argv.slice(2);
const pos: string[] = [];
const flags: Record<string, string> = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) {
    const k = rest[i].slice(2);
    if (k === "public-meta") { flags[k] = "1"; continue; }
    const v = rest[++i];
    if (v === undefined || v.startsWith("--")) { console.log(JSON.stringify({ ok: false, error: `--${k} needs a value` })); process.exit(2); }
    flags[k] = v;
  }
  else pos.push(rest[i]);
}
const out = (o: unknown) => console.log(JSON.stringify(o, null, 2));
const fail = (msg: string, code = 2): never => {
  out({ ok: false, error: msg });
  process.exit(code);
};
const need = (k: string) => flags[k] ?? fail(`missing --${k}`);
function keypair(): Keypair {
  const p = need("keypair");
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
  } catch {
    return fail("could not read --keypair (expected a JSON array secret key file)");
  }
}
async function record(kp: Keypair, projectId: string, memo: string) {
  const conn = new Connection(RPC, "confirmed");
  if ((await conn.getGenesisHash()) !== NETWORKS.devnet.genesisHash) fail("RPC is not Solana devnet; refusing to sign");
  const { blockhash } = await conn.getLatestBlockhash("finalized");
  const tx = await buildRecordTx({ author: kp.publicKey.toBase58(), projectId, memo, recentBlockhash: blockhash });
  tx.sign(kp);
  const sig = await sendAndFinalize(conn, tx, (s) => process.stderr.write(`${s}\n`), 120000);
  const t = await conn.getTransaction(sig, { commitment: "finalized", maxSupportedTransactionVersion: 0 });
  return { sig, slot: t?.slot ?? null, blockTime: t?.blockTime ?? null };
}

async function main() {
  switch (cmd) {
    case "hash": {
      const f = pos[0] ?? fail("usage: hash <file>");
      const b = readFileSync(f);
      return out({ ok: true, file: f, bytes: b.length, sha256: await sha256Hex(b) });
    }
    case "prepare": {
      const f = pos[0] ?? fail("usage: prepare <file> --type <type> --project <id>");
      const type = need("type");
      if (!isCommitmentType(type)) fail(`--type must be one of ${COMMITMENT_TYPES.join(", ")}`);
      const p = await prepareCommitment({ projectId: need("project"), type: type as any, artifact: readFileSync(f), prev: flags.prev ?? null, amends: flags.amends ?? null });
      return out({ ok: true, ...p, warning: "salt is PRIVATE opening material; store it with the artifact" });
    }
    case "new-project": {
      const kp = keypair();
      const pp = await prepareProject({ owner: kp.publicKey.toBase58(), title: need("title"), description: flags.description ?? "" });
      const r = await record(kp, pp.id, pp.memo);
      // Title/description go into receipts only with --public-meta; otherwise keep them (and their salt) in a private file.
      const project: ProjectRef = makeProjectRef(pp, kp.publicKey.toBase58(), r.sig, "public-meta" in flags);
      const o = flags.out ?? "project.json";
      writeFileSync(o, JSON.stringify(project, null, 2));
      writeFileSync(o.replace(/\.json$/, "") + ".PRIVATE-metadata.json", JSON.stringify({ projectId: pp.id, title: pp.title, description: pp.description, metaSalt: pp.metaSalt }, null, 2));
      return out({ ok: true, project, projectFile: o, explorer: explorerTxUrl(r.sig) });
    }
    case "seal": {
      const f = pos[0] ?? fail("usage: seal <file> --type <t> --project-file <project.json> --keypair <key.json>");
      const type = need("type");
      if (!isCommitmentType(type)) fail(`--type must be one of ${COMMITMENT_TYPES.join(", ")}`);
      let project: ProjectRef;
      try {
        project = JSON.parse(readFileSync(need("project-file"), "utf8"));
      } catch {
        return fail("could not read --project-file");
      }
      if (!isProjectId(project?.id) || (await deriveProjectId(project.owner, project.nonce)) !== project.id) fail("invalid --project-file");
      const kp = keypair();
      if (kp.publicKey.toBase58() !== project.owner) fail("keypair is not the project owner");
      const prev = flags.prev ?? null;
      const amends = flags.amends ?? null;
      const prep = await prepareCommitment({ projectId: project.id, type: type as any, artifact: readFileSync(f), prev, amends });
      const r = await record(kp, project.id, prep.memo);
      const receipt = makeCommitmentReceipt({ project, type: type as any, prepared: prep, prev, amends, author: project.owner, signature: r.sig, slot: r.slot, blockTime: r.blockTime, fileName: f.split("/").pop() });
      parseReceipt(receipt);
      const o = flags.out ?? `${f}.scienceseal-receipt.json`;
      writeFileSync(o, JSON.stringify(receipt, null, 2));
      writeFileSync(o.replace(/\.json$/, ".public.json"), JSON.stringify(toPublicReceipt(receipt), null, 2));
      return out({ ok: true, receipt: o, signature: r.sig, explorer: explorerTxUrl(r.sig) });
    }
    case "verify": {
      const f = pos[0];
      const rep = await verifyCommitment(readFileSync(need("receipt"), "utf8"), f ? readFileSync(f) : null, new JsonRpcReader(RPC), { expectedAuthor: flags["expect-author"] });
      out(rep);
      process.exit(rep.status === "VERIFIED" ? 0 : 1);
    }
    case "verify-attestation": {
      const rep = await verifyAttestation(readFileSync(need("receipt"), "utf8"), new JsonRpcReader(RPC), {
        expectedReviewer: flags["expect-reviewer"],
        report: flags.report ? readFileSync(flags.report) : null,
      });
      out(rep);
      process.exit(rep.status === "VERIFIED" ? 0 : 1);
    }
    case "timeline": {
      const id = pos[0] ?? fail("usage: timeline <projectId>");
      return out(await buildTimeline(new JsonRpcReader(RPC), id));
    }
    default:
      fail("commands: hash | prepare | new-project | seal | verify | verify-attestation | timeline (see header of cli/scienceseal.ts)");
  }
}
main().catch((e) => fail((e as Error).message, 3));
