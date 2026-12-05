import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMint, isBase58Address } from "../agent/rpc.mjs";
import { pickMainPool, poolForToken, poolSnapshot, observe } from "../agent/observe.mjs";
import { isGrounded, templateText, drafts } from "../agent/narrate.mjs";
import { extractAddresses } from "../agent/watch-request.mjs";
import { pickScouts } from "../agent/scout.mjs";
import { detect } from "../agent/detect.mjs";
import { usd, numberTokens } from "../agent/format.mjs";

const T22 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

test("parseMint reads authorities, Token-2022 fee (current vs scheduled) and powers", () => {
  const acc = { owner: T22, data: { parsed: { type: "mint", info: { decimals: 6, supply: "5000000000", mintAuthority: null, freezeAuthority: "F1", extensions: [
    { extension: "transferFeeConfig", state: { olderTransferFee: { transferFeeBasisPoints: 100, epoch: 1 }, newerTransferFee: { transferFeeBasisPoints: 300, epoch: 950 } } },
    { extension: "permanentDelegate", state: { delegate: "D1" } }, { extension: "transferHook", state: { programId: "H1" } },
  ] } } } };
  const m = parseMint(acc, 900);
  assert.equal(m.program, "spl-token-2022"); assert.equal(m.supply, 5000); assert.equal(m.freezeAuthority, "F1");
  assert.equal(m.feeBps, 100); assert.deepEqual(m.pendingFee, { bps: 300, epoch: 950 });
  assert.deepEqual(m.powers, ["permanentDelegate", "transferHook"]);
  assert.equal(parseMint(acc, 960).feeBps, 300);
  assert.equal(parseMint({ owner: "Other", data: { parsed: { type: "mint", info: {} } } }, 1), null);
});

test("pickMainPool ignores fake deep pools that never trade and caps at the token reserve", () => {
  const pools = [
    { attributes: { address: "FAKE", name: "X / SOL", reserve_in_usd: "2000000000", volume_usd: { h24: "3" } } },
    { attributes: { address: "REAL", name: "X / SOL", reserve_in_usd: "80000", volume_usd: { h24: "500000" } } },
    { attributes: { address: "SIDE", name: "X / USDC", reserve_in_usd: "30000", volume_usd: { h24: "90000" } } },
  ];
  assert.equal(pickMainPool(pools, 120000).address, "REAL");
  assert.equal(pickMainPool([], 1), null);
});

test("poolForToken flips buys/sells when the watched token is the quote side", () => {
  const p = poolSnapshot({ attributes: { address: "P", name: "SOL / USDC", base_token_price_usd: "140", quote_token_price_usd: "0.999", reserve_in_usd: "1000", transactions: { h6: { buys: 10, sells: 3, buyers: 8, sellers: 2 } } }, relationships: { base_token: { data: { id: "solana_SoLMint" } } } });
  const q = poolForToken(p, "USDCMint");
  assert.equal(q.side, "quote"); assert.equal(q.priceUsd, 0.999); assert.equal(q.h6.buys, 3); assert.equal(q.h6.sells, 10); assert.equal(q.change1h, null);
  assert.equal(poolForToken(p, "SoLMint").h6.buys, 10);
});

test("observe has local pool helpers and num, so a known main pool does not throw ReferenceError", async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("offline"); };
  try {
    const errors = [];
    const mint = "So1aNaTestMint1111111111111111111111111111";
    const out = await observe([mint], { [mint]: { mainPool: "SomePoolAddress111", mainPoolAt: Date.now() } }, Date.now(), errors);
    assert.equal(typeof out, "object");
    assert.ok(!errors.some((e) => /is not defined/.test(String(e))), errors.join(" | "));
  } finally {
    globalThis.fetch = orig;
  }
});

test("grounding: numbers must come from the facts", () => {
  const facts = ["$100,000", "$4,000", "96%"];
  assert.ok(isGrounded("Liquidity fell from $100,000 to $4,000, a 96% drop.", facts));
  assert.ok(isGrounded("A liquidez caiu de $100.000 para $4.000 (96%).", facts));
  assert.ok(!isGrounded("Liquidity fell 97% to $4,000.", facts));
  assert.ok(!isGrounded("Sell now before it goes to zero.", facts));
  assert.ok(!isGrounded("", facts));
});

test("every detector type has PT and EN text, and X drafts fit 280 characters", () => {
  const MINT = "So1aNaTestMint1111111111111111111111111111";
  const pool = (r, h6, x = {}) => ({ address: "P", name: "T / SOL", reserveUsd: r, h1: h6, h6, h24: { buys: 0, sells: 0 }, change1h: -60, priceUsd: 0.001, ...x });
  const base = { priceUsd: 1, pool: { ...pool(100000, { buys: 9, sells: 9, buyers: 9, sellers: 9 }), h24: { buys: 50, sells: 50 }, change1h: 0 }, info: { top10Pct: 10 }, mint: { mintAuthority: null, freezeAuthority: null, supply: 100, feeBps: 0, powers: [] } };
  const cur = { priceUsd: 0.9, pool: pool(1000, { buys: 20, sells: 0, buyers: 15, sellers: 0 }), info: { top10Pct: 40 }, mint: { mintAuthority: "A", freezeAuthority: "F", supply: 200, feeBps: 900, pendingFee: { bps: 2000, epoch: 999 }, powers: ["pausable"], paused: true } };
  const conds = detect({ mintAddr: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", base, prev: { ...base, mint: { ...base.mint, mintAuthority: "A" } }, cur, peakLiq: 100000 });
  assert.ok(conds.length >= 8);
  for (const c of conds) {
    const t = templateText(c.type, "TEST", c.facts);
    for (const l of ["en", "pt"]) { assert.ok(t.headline[l].length > 5); assert.ok(!t.body[l].includes("undefined")); }
    const d = drafts("TEST", t, "a-1", c.facts);
    assert.ok(d.x.en.length <= 280 && d.x.pt.length <= 280, c.type);
    assert.match(d.telegram.pt, /CoinGecko/);
  }
  const extra = templateText("sellers_scarce", "Q", [{ value: "1,970" }, { value: "11" }, { value: "5,162" }]);
  assert.match(extra.body.en, /1,970.*11/);
});

test("watch requests only accept base58 addresses", () => {
  assert.deepEqual(extractAddresses("watch JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN pls; rm -rf / $(x)"), ["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"]);
  assert.equal(extractAddresses("a b c 0OIl").length, 0);
  assert.ok(!isBase58Address("0xabc"));
});

test("scout skips fake reserves, quote tokens and already-watched mints", () => {
  const mf = { data: [
    { attributes: { address: "P1", name: "A / SOL", reserve_in_usd: "2100000000" }, relationships: { base_token: { data: { id: "solana_FAKE" } } } },
    { attributes: { address: "P2", name: "B / SOL", reserve_in_usd: "40000" }, relationships: { base_token: { data: { id: "solana_GOOD" } } } },
    { attributes: { address: "P3", name: "C / SOL", reserve_in_usd: "40000" }, relationships: { base_token: { data: { id: "solana_WATCHED" } } } },
  ] };
  assert.deepEqual(pickScouts(mf, new Set(["WATCHED"]), 5).map((s) => s.mint), ["GOOD"]);
});

test("formatting", () => {
  assert.equal(usd(1234567), "$1.23M"); assert.equal(usd(12345), "$12,345"); assert.equal(usd(0.00005617), "$0.0000562");
  assert.deepEqual(numberTokens("de $1.234,5 para 7%"), ["12345", "7"]);
});
