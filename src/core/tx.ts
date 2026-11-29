import { Buffer } from "buffer";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction, type Connection } from "@solana/web3.js";
import { MAX_TX_BYTES, MEMO_PROGRAM_ID } from "./constants";
import { projectTagBytes } from "./commitment";
import { toBase58, utf8 } from "./encoding";

export async function projectTagAddress(projectId: string): Promise<string> {
  return toBase58(await projectTagBytes(projectId));
}

/**
 * Build an unsigned legacy transaction carrying one ScienceSeal memo.
 * Instructions: (1) a 0-lamport System transfer to the project's tag address so the record is indexed under it
 * (no funds move), (2) an SPL Memo instruction whose single required signer is the author.
 */
export async function buildRecordTx(args: { author: string; projectId: string; memo: string; recentBlockhash: string }): Promise<Transaction> {
  const author = new PublicKey(args.author);
  const tag = new PublicKey(await projectTagAddress(args.projectId));
  const tx = new Transaction({ feePayer: author, recentBlockhash: args.recentBlockhash });
  tx.add(SystemProgram.transfer({ fromPubkey: author, toPubkey: tag, lamports: 0 }));
  tx.add(
    new TransactionInstruction({
      programId: new PublicKey(MEMO_PROGRAM_ID),
      keys: [{ pubkey: author, isSigner: true, isWritable: false }],
      data: Buffer.from(utf8(args.memo)),
    }),
  );
  const size = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length;
  if (size > MAX_TX_BYTES) throw new Error(`transaction too large (${size} > ${MAX_TX_BYTES} bytes)`);
  return tx;
}

/** Send an already-signed transaction through OUR devnet connection (never the wallet's own network) and wait for finalization. */
export async function sendAndFinalize(conn: Connection, signed: Transaction, onStatus?: (s: string) => void, timeoutMs = 90000): Promise<string> {
  const sig = await conn.sendRawTransaction(signed.serialize(), { skipPreflight: false, preflightCommitment: "confirmed" });
  onStatus?.(`submitted ${sig}`);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const st = (await conn.getSignatureStatuses([sig], { searchTransactionHistory: true })).value[0];
    if (st?.err) throw new Error(`transaction failed: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === "finalized") return sig;
    onStatus?.(st?.confirmationStatus ? `${st.confirmationStatus}…` : "waiting…");
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`not finalized within ${timeoutMs / 1000}s; signature ${sig} (check again later)`);
}
