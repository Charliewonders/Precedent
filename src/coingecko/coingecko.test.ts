import { test } from "node:test";
import assert from "node:assert/strict";
import { CoinGeckoClient, PRO_BASE, PUBLIC_BASE } from "./client.ts";
import { chunk, dueCheckpoints, finished } from "./schedule.ts";

const H = 3_600_000;

function fakeFetch(responses: Array<{ status: number; body?: unknown; retryAfter?: string } | Error>) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string> });
    const r = responses.shift();
    if (!r) throw new Error("no more responses");
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body ?? {}), {
      status: r.status,
      headers: r.retryAfter ? { "retry-after": r.retryAfter } : {},
    });
  }) as unknown as typeof fetch;
  return { f, calls };
}

function client(f: typeof fetch, apiKey?: string) {
  const sleeps: number[] = [];
  let t = 0;
  const c = new CoinGeckoClient({
    apiKey,
    fetch: f,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
    now: () => t,
  });
  return { c, sleeps };
}

test("uses the public endpoint without a key and sends no key header", async () => {
  const { f, calls } = fakeFetch([{ status: 200, body: { data: [] } }]);
  const { c } = client(f);
  assert.deepEqual(await c.newPools(1), { data: [] });
  assert.equal(calls[0]!.url, `${PUBLIC_BASE}/networks/solana/new_pools?page=1`);
  assert.equal(calls[0]!.headers["x-cg-pro-api-key"], undefined);
  assert.equal(c.maxPages, 10);
});

test("uses the paid endpoint with the key as a header only", async () => {
  const { f, calls } = fakeFetch([{ status: 200, body: {} }]);
  const { c } = client(f, " test-key ");
  await c.pools(["A", "B"]);
  assert.equal(calls[0]!.url, `${PRO_BASE}/networks/solana/pools/multi/A,B`);
  assert.equal(calls[0]!.headers["x-cg-pro-api-key"], "test-key");
  assert.ok(!calls[0]!.url.includes("test-key"));
});

test("reads older price bars with before_timestamp", async () => {
  const { f, calls } = fakeFetch([{ status: 200 }, { status: 200 }]);
  const { c } = client(f, "k");
  await c.ohlcv("P");
  await c.ohlcv("P", 1796523290.7);
  assert.ok(!calls[0]!.url.includes("before_timestamp"));
  assert.ok(calls[1]!.url.endsWith("&before_timestamp=1796523290"));
});

test("backs off on 429 and network errors, honouring retry-after", async () => {
  const { f } = fakeFetch([{ status: 429, retryAfter: "30" }, new Error("reset"), { status: 200, body: { ok: 1 } }]);
  const { c, sleeps } = client(f);
  assert.deepEqual(await c.newPools(2), { ok: 1 });
  assert.ok(sleeps.includes(30_000));
  assert.ok(sleeps.includes(10_000));
});

test("does not retry client errors and gives up after the retry limit", async () => {
  const bad = fakeFetch([{ status: 401 }]);
  await assert.rejects(client(bad.f).c.newPools(11), /401/);
  assert.equal(bad.calls.length, 1);
  const down = fakeFetch(Array.from({ length: 5 }, () => ({ status: 503 })));
  await assert.rejects(client(down.f).c.newPools(1), /after 5 tries/);
});

test("paces calls by the minimum gap", async () => {
  const { f } = fakeFetch([{ status: 200 }, { status: 200 }]);
  const { c, sleeps } = client(f);
  await Promise.all([c.newPools(1), c.newPools(2)]);
  assert.deepEqual(sleeps, [6_500]);
});

test("pools() checks the batch size", () => {
  const { c } = client(fakeFetch([]).f);
  assert.throws(() => c.pools([]), RangeError);
  assert.throws(() => c.pools(Array(31).fill("x")), RangeError);
});

test("schedules each checkpoint once and skips missed ones", () => {
  const t = { pool: "P", createdAt: 0, done: [] as number[] };
  assert.deepEqual(dueCheckpoints(t, 0.5 * H), []);
  assert.deepEqual(dueCheckpoints(t, 1.2 * H), [1]);
  assert.deepEqual(dueCheckpoints(t, 7 * H), [6]); // 1 h was missed: 7 h is past 1.5 h
  assert.deepEqual(dueCheckpoints({ ...t, done: [6] }, 7 * H), []);
  assert.ok(!finished(t, 100 * H));
  assert.ok(finished(t, 300 * H));
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});
