import { test } from "node:test";
import assert from "node:assert/strict";
import { scanPresent, detect } from "../docs/lib/detect.mjs";
import { pickMainPool, poolForToken } from "../docs/lib/pools.mjs";

const MINT = "So1aNaTestMint1111111111111111111111111111";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const pool = (over = {}) => ({
  address: "Pool11111111111111111111111111111111111111",
  name: "TEST / SOL",
  reserveUsd: 80_000,
  priceUsd: 1,
  h6: { buys: 10, sells: 10, sellers: 8, buyers: 8 },
  h24: { buys: 40, sells: 40, sellers: 20, buyers: 20 },
  change1h: 0,
  ...over,
});

const mint = (over = {}) => ({
  mintAuthority: null, freezeAuthority: null, supply: 1_000_000, feeBps: 0, pendingFee: null, powers: [], paused: false, ...over,
});

test("scanPresent: calm token with mint/freeze already set is not an alert", () => {
  const cur = { priceUsd: 1.2, mint: mint({ mintAuthority: "Auth111", freezeAuthority: "Frz111" }), pool: pool(), info: { top10Pct: 40, honeypot: "unknown" } };
  assert.equal(scanPresent({ mintAddr: MINT, cur }).length, 0);
});

test("scanPresent: sells dried, crash, honeypot, paused", () => {
  const base = { priceUsd: 1, mint: mint(), pool: pool({ h6: { buys: 20, sells: 0, sellers: 0, buyers: 15 }, change1h: -55, priceUsd: 0.4 }), info: { honeypot: true } };
  const keys = scanPresent({ mintAddr: MINT, cur: { ...base, mint: mint({ paused: true }) } }).map((c) => c.type).sort();
  assert.deepEqual(keys, ["crash", "honeypot", "paused", "sells_dried"]);
});

test("scanPresent: stablecoin depeg; no sell-side rules on stables", () => {
  const cur = { priceUsd: 0.97, mint: mint(), pool: pool({ h6: { buys: 20, sells: 0, sellers: 0, buyers: 15 } }) };
  const c = scanPresent({ mintAddr: USDC, cur });
  assert.equal(c.length, 1);
  assert.equal(c[0].type, "depeg");
});

test("check now with a baseline uses the same detect() as the agent", () => {
  const base = { priceUsd: 1, mint: mint(), pool: pool({ reserveUsd: 100_000 }), info: { top10Pct: 20 } };
  const prev = { priceUsd: 1, mint: mint(), pool: pool({ reserveUsd: 100_000 }) };
  const cur = { priceUsd: 1, mint: mint(), pool: pool({ reserveUsd: 20_000 }), info: { top10Pct: 20 } };
  const c = detect({ mintAddr: MINT, base, prev, cur, peakLiq: 100_000 });
  assert.equal(c[0].type, "liquidity_pulled");
});

test("docs/lib pool helpers still flip quote-side buys and ignore fake deep pools", () => {
  const fake = { attributes: { address: "fake", name: "FAKE", reserve_in_usd: "999999999", volume_usd: { h24: "0" } }, relationships: { dex: { data: { id: "x" } } } };
  const real = { attributes: { address: "real", name: "REAL", reserve_in_usd: "80000", volume_usd: { h24: "50000" } }, relationships: { dex: { data: { id: "y" } } } };
  assert.equal(pickMainPool([fake, real], 100_000).address, "real");
  const snap = { address: "p", name: "USDC / TOK", base: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", reserveUsd: 10, basePriceUsd: 1, quotePriceUsd: 2, h1: { buys: 1, sells: 9, sellers: 3, buyers: 2 }, h6: { buys: 1, sells: 9, sellers: 3, buyers: 2 }, h24: { buys: 1, sells: 9, sellers: 3, buyers: 2 }, change1h: 1, change24h: 1, vol24: 10 };
  const flipped = poolForToken(snap, "TokenMint111111111111111111111111111111111");
  assert.equal(flipped.side, "quote");
  assert.equal(flipped.h6.buys, 9);
});

import { isTransientRpcError } from "../docs/check.mjs";

test("RPC blocked/forbidden errors are transient and fall through", () => {
  assert.equal(isTransientRpcError({ code: -32602, message: "Request blocked" }), true);
  assert.equal(isTransientRpcError({ code: -32602, message: "Indexed requests require a personal token" }), true);
  assert.equal(isTransientRpcError({ code: 403, message: "Access forbidden" }), true);
  assert.equal(isTransientRpcError({ code: -32602, message: "Invalid params" }), false);
});
