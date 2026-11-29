import { test, expect, type Page } from "@playwright/test";
import { Keypair } from "@solana/web3.js";
import { ed25519 } from "@noble/curves/ed25519";
import { readFileSync, existsSync } from "node:fs";

/** Inject a minimal Phantom-shaped wallet whose signing happens in the Node test process with a disposable DEVNET key. */
async function injectWallet(page: Page, kp: Keypair) {
  await page.exposeFunction("__ssSign", (msgB64: string) => {
    const sig = ed25519.sign(Buffer.from(msgB64, "base64"), kp.secretKey.slice(0, 32));
    return Buffer.from(sig).toString("base64");
  });
  await page.addInitScript((pk: string) => {
    const w: any = {
      isPhantom: true,
      publicKey: null,
      async connect() {
        this.publicKey = { toBase58: () => pk };
        return { publicKey: this.publicKey };
      },
      async signTransaction(tx: any) {
        const msg = tx.serializeMessage();
        const b64 = (globalThis as any).Buffer.from(msg).toString("base64");
        const sig = await (window as any).__ssSign(b64);
        tx.addSignature(tx.feePayer, (globalThis as any).Buffer.from(sig, "base64"));
        return tx;
      },
    };
    (window as any).phantom = { solana: w };
  }, kp.publicKey.toBase58());
}

test("overview explains the product and its limits", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /verifiable, not just believable/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Does not prove/ })).toBeVisible();
  await expect(page.getByText(/DEVNET/).first()).toBeVisible();
});

test("malformed receipt is reported as invalid, not as verified", async ({ page }) => {
  await page.goto("/#/verify");
  await page.getByTestId("receipt-text").fill('{"schema":"scienceseal.receipt.v1","kind":"commitment"}');
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Invalid or inconsistent receipt");
});

test("bundled real-devnet example: original verifies, edited copy is rejected", async ({ page }) => {
  test.skip(!existsSync("public/examples/devnet/protocol.receipt.json"), "no devnet example bundled yet");
  await page.goto("/#/verify");
  await page.getByTestId("example-original").click();
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Verified", { timeout: 60_000 });
  await page.getByTestId("example-tampered").click();
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Artifact mismatch", { timeout: 60_000 });
});

test("REAL DEVNET: seal through the UI with an injected test wallet, then verify", async ({ page }) => {
  const keyPath = process.env.SCIENCESEAL_E2E_KEY;
  test.skip(!keyPath, "set SCIENCESEAL_E2E_KEY to a funded disposable devnet keypair file");
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath!, "utf8"))));
  await injectWallet(page, kp);
  await page.goto("/#/seal");
  await page.getByTestId("connect").click();
  await page.getByTestId("project-title").fill("SYNTHETIC Playwright E2E project");
  await page.getByTestId("create-project").click();
  await expect(page.getByTestId("status")).toContainText("Project created", { timeout: 120_000 });
  const text = `SYNTHETIC hypothesis ${Date.now()}: method A beats method B on held-out split.`;
  await page.getByTestId("type").selectOption("hypothesis");
  await page.getByTestId("artifact-text").fill(text);
  const dlArtifact = page.waitForEvent("download", { timeout: 150_000 });
  await page.getByTestId("seal").click();
  await dlArtifact;
  await expect(page.getByTestId("sealed")).toBeVisible({ timeout: 150_000 });
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download FULL receipt/ }).click();
  const receiptPath = await (await dl).path();
  const receipt = readFileSync(receiptPath!, "utf8");
  console.log("E2E sealed signature:", JSON.parse(receipt).signature);

  await page.goto("/#/verify");
  await page.getByTestId("receipt-text").fill(receipt);
  await page.getByTestId("verify-artifact").setInputFiles({ name: "h.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Verified", { timeout: 60_000 });
  await page.getByTestId("verify-artifact").setInputFiles({ name: "h.txt", mimeType: "text/plain", buffer: Buffer.from(text + " ") });
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Artifact mismatch", { timeout: 60_000 });
});

test("SIMULATED tutorial works without wallet or network and is labelled", async ({ page }) => {
  await page.goto("/#/verify");
  await page.getByTestId("example-sim").click();
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Verified");
  await expect(page.getByText(/SIMULATED RESULT/)).toBeVisible();
  await page.getByRole("button", { name: "simulate an edited file" }).click();
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toContainText("Artifact mismatch");
});
