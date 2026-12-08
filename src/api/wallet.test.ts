import { test } from "node:test";
import assert from "node:assert/strict";
import { handleWallet, MAX_TOKENS } from "./wallet.ts";

const acct = (mint: string, ui: string) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { uiAmountString: ui } } } } } });
const W = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

test("lists held tokens, skips empty accounts, merges the same mint, caps the list", async () => {
  const many = Array.from({ length: MAX_TOKENS + 3 }, (_, i) => acct(`mint${i}`, "1"));
  const r = await handleWallet(W, null, {
    tokenAccounts: async (_o, p) => ({ value: p.startsWith("Tokenkeg") ? [acct("A", "2"), acct("A", "3"), acct("B", "0"), ...many] : [] }),
  });
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.cluster, "devnet");
  assert.deepEqual(r.body.holdings[0], { mint: "A", amount: 5 });
  assert.ok(!r.body.holdings.some((h) => h.mint === "B"));
  assert.equal(r.body.holdings.length, MAX_TOKENS);
  assert.equal(r.body.more, 4);
});

test("bad address and RPC failure", async () => {
  assert.equal((await handleWallet("nope", "mainnet", { tokenAccounts: async () => ({}) })).status, 400);
  const r = await handleWallet(W, "mainnet", { tokenAccounts: async () => { throw new Error("429"); }, retryMs: 0 });
  assert.equal(r.status, 502);
  assert.match((r.body as { message: string }).message, /mainnet/);
});

test("one failed call is retried once", async () => {
  let n = 0;
  const r = await handleWallet(W, "devnet", { retryMs: 0, tokenAccounts: async () => { if (n++ === 0) throw new Error("429"); return { value: [acct("A", "1")] }; } });
  assert.equal(r.status, 200);
});
