// In-browser on-demand check. Uses the public GeckoTerminal API (CoinGecko onchain data, no key)
// and public Solana RPCs. Nothing secret is shipped to the client.
import { detect, scanPresent } from "./lib/detect.mjs";
import { parseMint, isBase58Address, TOKEN_PROGRAM, TOKEN_2022_PROGRAM, SYSTEM_PROGRAM } from "./lib/mint.mjs";
import { pickMainPool, poolSnapshot, poolForToken } from "./lib/pools.mjs";

const GT = "https://api.geckoterminal.com/api/v2";
// Keyless, CORS-enabled public RPCs, verified with Origin https://jackmaster99.github.io.
// publicnode: account/sigs/tx OK; getTokenAccountsByOwner returns -32602 "Request blocked".
// zan.top: account/sigs/tx OK (CORS echoes this origin); token accounts require a paid plan.
// tatum: getAccountInfo OK; indexed methods are paid-only.
// official: CORS allows this origin; often 403 from datacenter IPs, may work in a visitor's browser.
export const RPCS = [
  "https://solana-rpc.publicnode.com",
  "https://api.zan.top/solana-mainnet",
  "https://solana-mainnet.gateway.tatum.io",
  "https://api.mainnet-beta.solana.com",
];
const num = (x) => (x == null || x === "" ? null : Number(x));

/** True when an RPC error should be retried on the next endpoint (blocked/rate-limited/forbidden), not treated as a bad request. */
export function isTransientRpcError(err) {
  const code = err?.code ?? err?.error?.code;
  const msg = String(err?.message ?? err?.error?.message ?? err ?? "").toLowerCase();
  if (code === 403 || code === 401 || code === 429 || code === -32029 || code === -32002) return true;
  return /blocked|forbidden|unauthorized|personal token|too many requests|api key|not available|paid plan|unregistered|access forbidden/.test(msg);
}

async function gt(path) {
  let last;
  for (let i = 0; i < 3; i++) {
    const res = await fetch(GT + path, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    if (res.status === 429 || res.status >= 500) { last = new Error(`GeckoTerminal ${res.status}`); await new Promise((r) => setTimeout(r, 800 * (i + 1))); continue; }
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GeckoTerminal ${res.status}`);
    return res.json();
  }
  throw last || new Error("GeckoTerminal failed");
}

async function rpc(method, params) {
  let last;
  for (const url of RPCS) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(20_000) });
      let j = null;
      try { j = await res.json(); } catch { j = null; }
      // HTTP errors and JSON-RPC error bodies both count as a failure and fall through.
      if (!res.ok) {
        const msg = j?.error?.message || j?.message || `${method} HTTP ${res.status}`;
        last = Object.assign(new Error(msg), { code: j?.error?.code ?? res.status });
        continue;
      }
      if (j?.error) { last = Object.assign(new Error(`${method}: ${j.error.message}`), { code: j.error.code }); continue; }
      if (!j || !("result" in j)) { last = new Error(`${method} empty response`); continue; }
      return j.result;
    } catch (e) { last = e; }
  }
  throw last || new Error(`${method} failed`);
}

function classifyValue(v) {
  if (!v) return { kind: null, sol: null, lamports: null };
  const lamports = Number(v.lamports);
  const sol = Number.isFinite(lamports) ? lamports / 1e9 : null;
  if (v.data?.parsed?.type === "mint") return { kind: "mint", sol, lamports };
  if (v.owner === SYSTEM_PROGRAM && !v.executable) return { kind: "wallet", sol, lamports };
  return { kind: "other", sol, lamports };
}

async function inspectAddress(addr) {
  const r = await rpc("getAccountInfo", [addr, { encoding: "jsonParsed" }]);
  return classifyValue(r?.value);
}

async function walletAccounts(owner) {
  const all = [];
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const r = await rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]);
    for (const a of r?.value || []) {
      const info = a.account?.data?.parsed?.info;
      if (!info) continue;
      const amount = Number(info.tokenAmount?.uiAmount) || 0;
      if (amount <= 0) continue;
      all.push({ account: a.pubkey, mint: info.mint, amount, frozen: info.state === "frozen" });
    }
  }
  return all.sort((a, b) => b.amount - a.amount);
}

function infoOf(j) {
  const a = j?.data?.attributes || {};
  return {
    gtScore: num(a.gt_score),
    holders: num(a.holders?.count),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    devHoldingPct: num(a.developer_holding_percentage),
    honeypot: a.is_honeypot ?? null,
    categories: a.categories || [],
  };
}

async function observeMint(mint, errors) {
  const [tok, poolsJ, infoJ, epochJ, acc] = await Promise.all([
    gt(`/networks/solana/tokens/${mint}`).catch((e) => { errors.push(e.message); return null; }),
    gt(`/networks/solana/tokens/${mint}/pools?page=1`).catch((e) => { errors.push(e.message); return null; }),
    gt(`/networks/solana/tokens/${mint}/info`).catch((e) => { errors.push(e.message); return null; }),
    rpc("getEpochInfo", []).catch((e) => { errors.push(e.message); return null; }),
    rpc("getAccountInfo", [mint, { encoding: "jsonParsed" }]).catch((e) => { errors.push(e.message); return null; }),
  ]);
  const a = tok?.data?.attributes || {};
  const totalReserveUsd = num(a.total_reserve_in_usd);
  const pools = poolsJ?.data || [];
  const best = pickMainPool(pools, totalReserveUsd);
  const raw = best ? pools.find((p) => (p.attributes || p).address === best.address) : null;
  const pool = raw ? poolForToken({ ...poolSnapshot(raw), dex: best.dex }, mint) : null;
  if (pool) pool.reserveUsd = Math.min(pool.reserveUsd, totalReserveUsd ?? Infinity);
  const epoch = Number(epochJ?.epoch);
  const mintData = parseMint(acc?.value, epoch);
  const info = infoJ ? infoOf(infoJ) : null;
  return {
    t: Date.now(),
    name: a.name || null,
    symbol: a.symbol || null,
    image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    coingeckoId: a.coingecko_coin_id || null,
    priceUsd: num(a.price_usd) ?? pool?.priceUsd ?? null,
    fdvUsd: num(a.fdv_usd),
    totalReserveUsd,
    pool,
    info,
    mint: mintData,
    epoch: Number.isFinite(epoch) ? epoch : null,
  };
}

/**
 * Check a Solana address on demand. `memory` (optional) is the agent's published
 * { base, prev, peakLiq } for a watched token, so the same change detectors can run.
 */
export async function checkAddress(addr, memory = null) {
  const address = String(addr || "").trim();
  if (!isBase58Address(address)) return { ok: false, error: "bad_address" };
  const errors = [];
  let info;
  try { info = await inspectAddress(address); }
  catch (e) { return { ok: false, error: "rpc_failed", detail: String(e.message || e), errors }; }
  const kind = info.kind;
  if (kind == null) return { ok: false, error: "not_found" };
  if (kind === "other") return { ok: false, error: "not_mint_or_wallet" };
  if (kind === "wallet") {
    try {
      const accounts = await walletAccounts(address);
      return { ok: true, kind: "wallet", address, accounts, sol: info.sol, errors };
    } catch (e) {
      // Indexed token-account reads are often blocked on public RPCs. Still confirm it is a wallet and show the SOL balance.
      errors.push(String(e.message || e));
      return { ok: true, kind: "wallet", address, accounts: null, accountsUnavailable: true, sol: info.sol, errors };
    }
  }
  const cur = await observeMint(address, errors);
  if (!cur.symbol && !cur.mint && !cur.pool) return { ok: false, error: "no_data", errors, cur };
  const comparedToBaseline = Boolean(memory?.base);
  const conditions = comparedToBaseline
    ? detect({ mintAddr: address, base: memory.base, prev: memory.prev || null, cur, peakLiq: memory.peakLiq })
    : scanPresent({ mintAddr: address, cur });
  if (comparedToBaseline) {
    for (const c of scanPresent({ mintAddr: address, cur })) {
      if (c.type === "honeypot" && !conditions.some((x) => x.key === c.key)) conditions.push(c);
    }
  }
  return { ok: true, kind: "mint", address, cur, conditions, comparedToBaseline, errors };
}

export { isBase58Address };
