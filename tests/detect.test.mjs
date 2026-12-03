import { test } from "node:test";
import assert from "node:assert/strict";
import { detect, detectFrozen, diffConditions } from "../agent/detect.mjs";

const MINT = "So1aNaTestMint1111111111111111111111111111";
const pool = (reserveUsd, h6 = { buys: 50, sells: 40, buyers: 30, sellers: 25 }, extra = {}) => ({ address: "Pool111", name: "TEST / SOL", reserveUsd, h1: h6, h6, h24: { buys: 200, sells: 150, buyers: 90, sellers: 80 }, change1h: 0, ...extra });
const mint = (o = {}) => ({ program: "spl-token", mintAuthority: null, freezeAuthority: null, supply: 1_000_000, feeBps: 0, pendingFee: null, powers: [], paused: false, ...o });
const snap = (o = {}) => ({ priceUsd: 0.01, pool: pool(100_000), info: { top10Pct: 30 }, mint: mint(), ...o });
const types = (c) => c.map((x) => x.type).sort();

test("calm token: no conditions", () => {
  const s = snap();
  assert.deepEqual(detect({ mintAddr: MINT, base: s, prev: s, cur: s, peakLiq: 100_000 }), []);
});

test("sudden liquidity pull vs previous patrol", () => {
  const c = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ pool: pool(4_000) }), peakLiq: 100_000 });
  assert.deepEqual(types(c), ["liquidity_pulled"]);
  assert.equal(c[0].severity, "high");
  assert.equal(c[0].facts[0].value, "$100,000");
  assert.equal(c[0].facts[1].value, "$4,000");
  assert.equal(c[0].facts[2].value, "96%");
  assert.match(c[0].facts[0].source.page, /geckoterminal\.com\/solana\/pools\/Pool111/);
});

test("slow bleed below 40% of the peak also counts; small dips do not", () => {
  assert.equal(detect({ mintAddr: MINT, base: snap(), prev: snap({ pool: pool(42_000) }), cur: snap({ pool: pool(38_000) }), peakLiq: 100_000 })[0].type, "liquidity_pulled");
  assert.deepEqual(detect({ mintAddr: MINT, base: snap(), prev: snap({ pool: pool(90_000) }), cur: snap({ pool: pool(70_000) }), peakLiq: 100_000 }), []);
});

test("tiny pools never trigger liquidity alerts", () => {
  assert.deepEqual(detect({ mintAddr: MINT, base: snap({ pool: pool(3_000) }), prev: snap({ pool: pool(3_000) }), cur: snap({ pool: pool(100) }), peakLiq: 3_000 }), []);
});

test("mint authority appears, then tokens get minted", () => {
  const c1 = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ mint: mint({ mintAuthority: "Auth1" }) }), peakLiq: 100_000 });
  assert.deepEqual(types(c1), ["mint_authority_set"]);
  const c2 = detect({ mintAddr: MINT, base: snap(), prev: snap({ mint: mint({ mintAuthority: "Auth1" }) }), cur: snap({ mint: mint({ mintAuthority: "Auth1", supply: 1_100_000 }) }), peakLiq: 100_000 });
  assert.deepEqual(types(c2), ["mint_authority_set", "supply_minted"]);
  assert.ok(c2.find((x) => x.type === "supply_minted").oneShot);
});

test("freeze authority, fee raised, scheduled fee, new power, pause", () => {
  const cur = snap({ mint: mint({ freezeAuthority: "F1", feeBps: 500, pendingFee: { bps: 1000, epoch: 900 }, powers: ["permanentDelegate"], paused: true }) });
  const c = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur, peakLiq: 100_000 });
  assert.deepEqual(types(c), ["fee_raised", "fee_scheduled", "freeze_authority_set", "new_power", "paused"]);
  assert.equal(c.find((x) => x.type === "fee_raised").facts[1].value, "5.00%");
});

test("powers present at baseline are not alerts (USDC freeze authority, PYUSD delegate)", () => {
  const s = snap({ mint: mint({ freezeAuthority: "Circle", powers: ["permanentDelegate"] }) });
  assert.deepEqual(detect({ mintAddr: MINT, base: s, prev: s, cur: s, peakLiq: 100_000 }), []);
});

test("holder concentration rises 10+ points", () => {
  const c = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ info: { top10Pct: 45 } }), peakLiq: 100_000 });
  assert.deepEqual(types(c), ["concentration_up"]);
});

test("stablecoin depeg uses the token's own price", () => {
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  assert.deepEqual(detect({ mintAddr: USDC, base: snap(), prev: snap(), cur: snap({ priceUsd: 0.9991 }), peakLiq: 100_000 }), []);
  const c = detect({ mintAddr: USDC, base: snap(), prev: snap(), cur: snap({ priceUsd: 0.97 }), peakLiq: 100_000 });
  assert.equal(c[0].type, "depeg"); assert.equal(c[0].severity, "high");
});

test("sell side: zero sells with buyers, scarce sellers, silent market, crash", () => {
  const zero = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ pool: pool(100_000, { buys: 30, sells: 0, buyers: 25, sellers: 0 }) }), peakLiq: 100_000 });
  assert.deepEqual(types(zero), ["sells_dried"]);
  const scarce = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ pool: pool(100_000, { buys: 9000, sells: 5000, buyers: 1970, sellers: 11 }) }), peakLiq: 100_000 });
  assert.deepEqual(types(scarce), ["sellers_scarce"]);
  const silent = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ pool: { ...pool(100_000, { buys: 0, sells: 0, buyers: 0, sellers: 0 }), h24: { buys: 0, sells: 0 } } }), peakLiq: 100_000 });
  assert.deepEqual(types(silent), ["market_silent"]);
  const crash = detect({ mintAddr: MINT, base: snap(), prev: snap(), cur: snap({ pool: pool(100_000, undefined, { change1h: -55, priceUsd: 0.004 }) }), peakLiq: 100_000 });
  assert.deepEqual(types(crash), ["crash"]);
});

test("frozen token account in a watched wallet", () => {
  const c = detectFrozen("Wallet1", [{ account: "Acc1", mint: MINT, amount: 1200, frozen: true }, { account: "Acc2", mint: "X", amount: 5, frozen: false }], { [MINT]: "TEST" });
  assert.equal(c.length, 1); assert.equal(c[0].type, "account_frozen"); assert.equal(c[0].facts[0].value, "TEST");
});

test("conditions alert once, then resolve", () => {
  const cond = [{ key: "sells_dried" }];
  assert.equal(diffConditions({}, cond).opened.length, 1);
  assert.equal(diffConditions({ sells_dried: {} }, cond).opened.length, 0);
  assert.deepEqual(diffConditions({ sells_dried: {} }, []).resolved, ["sells_dried"]);
  assert.deepEqual(diffConditions({ "supply_minted:5": {} }, []).resolved, []);
});
