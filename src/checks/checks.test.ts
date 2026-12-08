import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coinGeckoChecks, parseMint, solanaChecks, sortChecks, type Check } from "./checks.ts";
import { isAddress, rpc } from "./solana.ts";

const fx = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const byId = (cs: Check[]) => Object.fromEntries(cs.map((c) => [c.id, c]));

test("BONK on Solana: supply fixed, cannot be frozen", () => {
  const mint = parseMint(fx("mint-bonk.json"));
  assert.equal(mint?.program, "spl-token");
  const c = byId(solanaChecks(mint));
  assert.equal(c.mint!.level, "good");
  assert.equal(c.freeze!.level, "good");
});

test("PYUSD (Token-2022): authorities and permanent delegate are flagged", () => {
  const mint = parseMint(fx("mint-pyusd.json"));
  assert.equal(mint?.program, "spl-token-2022");
  const c = byId(solanaChecks(mint));
  assert.equal(c.mint!.level, "danger");
  assert.equal(c.freeze!.level, "danger");
  assert.equal(c.permanentDelegate!.level, "danger");
  assert.equal(c.transferHook, undefined); // hook extension present but no program set
  assert.equal(c.transferFee, undefined); // fee extension present but 0%
});

test("Token-2022 fees, hooks, pause and default-frozen states", () => {
  const c = byId(
    solanaChecks({
      program: "spl-token-2022",
      mintAuthority: null,
      freezeAuthority: null,
      extensions: [
        { extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 1000 } } },
        { extension: "transferHook", state: { programId: "HookProgram1111111111111111111111111111111" } },
        { extension: "pausableConfig", state: { paused: true } },
        { extension: "defaultAccountState", state: { accountState: "frozen" } },
        { extension: "nonTransferable", state: {} },
      ],
    }),
  );
  assert.equal(c.transferFee!.title, "A 10% fee is taken on every transfer");
  assert.equal(c.transferFee!.level, "danger");
  assert.equal(c.transferHook!.level, "caution");
  assert.equal(c.pausable!.level, "danger");
  assert.equal(c.defaultFrozen!.level, "danger");
  assert.equal(c.nonTransferable!.level, "danger");
});

test("not a mint gives one unknown check", () => {
  assert.equal(parseMint({ value: null }), null);
  assert.equal(parseMint({ value: { data: { parsed: { type: "account" } } } }), null);
  const cs = solanaChecks(null);
  assert.equal(cs.length, 1);
  assert.equal(cs[0]!.level, "unknown");
});

test("CoinGecko info for BONK: spread holders, creator holds little", () => {
  const c = byId(coinGeckoChecks(fx("info-bonk.json")));
  assert.equal(c.creator!.level, "good");
  assert.equal(c.top10!.level, "caution"); // about 41%
  assert.match(c.top10!.title, /41%/);
  assert.equal(c.launchpad, undefined);
});

test("CoinGecko info for a brand-new pump token: creator holds most, still on launchpad", () => {
  const c = byId(coinGeckoChecks(fx("info-newpump.json")));
  assert.equal(c.creator!.level, "danger");
  const dev = Math.round(Number(fx("info-newpump.json").data.attributes.developer_holding_percentage));
  assert.equal(c.creator!.title, `The creator holds ${dev}% of the supply`);
  assert.equal(c.top10!.level, "unknown");
  assert.equal(c.launchpad!.level, "caution");
  assert.match(c.launchpad!.detail, /% of the way to moving to an open market/);
});

test("honeypot flag and empty info", () => {
  const c = byId(coinGeckoChecks({ data: { attributes: { is_honeypot: "yes" } } }));
  assert.equal(c.honeypot!.level, "danger");
  assert.deepEqual(coinGeckoChecks({}), []);
});

test("checks sort danger first and never use em dashes or advice words", () => {
  const all = sortChecks([
    ...solanaChecks(parseMint(fx("mint-pyusd.json"))),
    ...coinGeckoChecks(fx("info-newpump.json")),
  ]);
  const ranks = all.map((c) => ["danger", "caution", "unknown", "good"].indexOf(c.level));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  for (const c of all) assert.ok(!/—|\bbuy\b|safe to|guarantee/i.test(c.title + c.detail), c.id);
});

test("address check and RPC errors", async () => {
  assert.ok(isAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"));
  assert.ok(!isAddress("0xabc"));
  assert.ok(!isAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB26O")); // O is not base58
  const f = (async () =>
    new Response(JSON.stringify({ error: { message: "Too many requests" } }), { status: 429 })) as unknown as typeof fetch;
  await assert.rejects(rpc("getAccountInfo", [], { fetch: f }), /Too many requests/);
});

test("regulated stablecoins get context instead of a scam alert", async () => {
  const { ISSUERS, withIssuerContext } = await import("./issuers.ts");
  const c = byId(withIssuerContext(solanaChecks(parseMint(fx("mint-pyusd.json"))), ISSUERS["2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo"]));
  assert.equal(c.mint!.level, "caution");
  assert.match(c.freeze!.detail, /Paxos can freeze accounts/);
  assert.equal(withIssuerContext([c.mint!], undefined)[0], c.mint);
});
