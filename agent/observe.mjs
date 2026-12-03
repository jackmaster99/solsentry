// One patrol's observation of every watched token: CoinGecko market + holder data, Solana mint account.
import { cg } from "./cg.mjs";
import { getMints } from "./rpc.mjs";

const num = (x) => (x == null || x === "" ? null : Number(x));

/** Pick the "exit pool": deepest pool among those that actually trade, each reserve capped at the token-level reserve
 *  (fake pools pairing a junk token with SOL/USDC can report impossible reserves). Pure, unit-tested. */
export function pickMainPool(pools, tokenReserveUsd) {
  const rows = (pools || []).map((p) => {
    const a = p.attributes || p;
    return { address: a.address, name: a.name, dex: p.relationships?.dex?.data?.id || null, reserve: num(a.reserve_in_usd) || 0, vol24: num(a.volume_usd?.h24) || 0 };
  }).filter((r) => r.address);
  if (!rows.length) return null;
  const cap = Number.isFinite(tokenReserveUsd) && tokenReserveUsd > 0 ? tokenReserveUsd : Infinity;
  const busiest = Math.max(...rows.map((r) => r.vol24));
  const trading = busiest > 0 ? rows.filter((r) => r.vol24 >= busiest * 0.05) : rows;
  const best = trading.map((r) => ({ ...r, reserve: Math.min(r.reserve, cap) })).sort((a, b) => b.reserve - a.reserve)[0];
  return best || null;
}

export function poolSnapshot(p) {
  const a = p.attributes || p;
  const tx = a.transactions || {};
  const t = (w) => ({ buys: num(tx[w]?.buys) ?? 0, sells: num(tx[w]?.sells) ?? 0, sellers: num(tx[w]?.sellers) ?? 0, buyers: num(tx[w]?.buyers) ?? 0 });
  return {
    address: a.address, name: a.name,
    base: p.relationships?.base_token?.data?.id?.replace(/^solana_/, "") || null,
    reserveUsd: num(a.reserve_in_usd) ?? 0,
    basePriceUsd: num(a.base_token_price_usd), quotePriceUsd: num(a.quote_token_price_usd),
    h1: t("h1"), h6: t("h6"), h24: t("h24"),
    change1h: num(a.price_change_percentage?.h1),
    change24h: num(a.price_change_percentage?.h24),
    vol24: num(a.volume_usd?.h24) ?? 0,
  };
}

/** View a pool from the watched token's side: if the token is the quote, its buys are the pool's sells. Pure. */
export function poolForToken(pool, mint) {
  if (!pool) return null;
  const isBase = !pool.base || pool.base === mint;
  const flip = (x) => ({ buys: x.sells, sells: x.buys, buyers: x.sellers, sellers: x.buyers });
  return {
    ...pool, side: isBase ? "base" : "quote",
    priceUsd: isBase ? pool.basePriceUsd : pool.quotePriceUsd,
    h1: isBase ? pool.h1 : flip(pool.h1), h6: isBase ? pool.h6 : flip(pool.h6), h24: isBase ? pool.h24 : flip(pool.h24),
    change1h: isBase ? pool.change1h : null, change24h: isBase ? pool.change24h : null,
  };
}

const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

export async function tokensMulti(mints) {
  const out = {};
  for (const c of chunks(mints, 30)) {
    const j = await cg(`/onchain/networks/solana/tokens/multi/${c.join(",")}`);
    for (const d of j.data || []) {
      const a = d.attributes;
      out[a.address] = { name: a.name, symbol: a.symbol, image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null, priceUsd: num(a.price_usd), fdvUsd: num(a.fdv_usd), totalReserveUsd: num(a.total_reserve_in_usd), vol24: num(a.volume_usd?.h24), coingeckoId: a.coingecko_coin_id || null };
    }
  }
  return out;
}

export async function poolsMulti(addresses) {
  const out = {};
  for (const c of chunks([...new Set(addresses)], 30)) {
    const j = await cg(`/onchain/networks/solana/pools/multi/${c.join(",")}?include=base_token`);
    for (const p of j.data || []) out[p.attributes.address] = poolSnapshot(p);
  }
  return out;
}

export async function tokenPools(mint) {
  const j = await cg(`/onchain/networks/solana/tokens/${mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc&include=dex`);
  return j.data || [];
}

export async function tokenInfo(mint) {
  const a = (await cg(`/onchain/networks/solana/tokens/${mint}/info`)).data?.attributes || {};
  return {
    gtScore: num(a.gt_score),
    holders: num(a.holders?.count),
    top10Pct: num(a.holders?.distribution_percentage?.top_10),
    devHoldingPct: num(a.developer_holding_percentage),
    honeypot: a.is_honeypot ?? null,
    categories: a.categories || [],
  };
}

/**
 * Observe all watched mints. `state` carries per-token memory (main pool, cached info) so patrols stay cheap:
 * tokens/multi and pools/multi are batched; the pool list and token info are refreshed on a slower rotation.
 */
export async function observe(mints, state, now = Date.now(), errors = []) {
  const market = await tokensMulti(mints).catch((e) => { errors.push(String(e.message)); return {}; });
  const chain = await getMints(mints).catch((e) => { errors.push(String(e.message)); return { mints: {}, epoch: null }; });

  // (Re)select the exit pool when unknown or older than 6 h.
  for (const m of mints) {
    const s = (state[m] ||= {});
    const stale = !s.mainPool || now - (s.mainPoolAt || 0) > 6 * 3600e3;
    if (!stale) continue;
    try {
      const pools = await tokenPools(m);
      const best = pickMainPool(pools, market[m]?.totalReserveUsd);
      if (best) { if (s.mainPool && s.mainPool !== best.address) s.mainPoolChangedAt = now; s.mainPool = best.address; s.mainPoolName = best.name; s.mainPoolDex = best.dex; s.mainPoolAt = now; }
    } catch (e) { errors.push(`pools ${m.slice(0, 6)}: ${e.message}`); }
  }
  const pools = await poolsMulti(mints.map((m) => state[m]?.mainPool).filter(Boolean)).catch((e) => { errors.push(String(e.message)); return {}; });

  // Holder data changes slowly: refresh each token about hourly, spread across patrols.
  for (const m of mints) {
    const s = state[m];
    if (s.info && now - (s.infoAt || 0) < 55 * 60e3) continue;
    try { s.info = await tokenInfo(m); s.infoAt = now; } catch (e) { errors.push(`info ${m.slice(0, 6)}: ${e.message}`); }
  }

  const obs = {};
  for (const m of mints) {
    const s = state[m];
    const mk = market[m];
    const pool = s.mainPool ? poolForToken(pools[s.mainPool], m) : null;
    if (!mk && !chain.mints[m]) continue; // nothing observed this patrol; keep the previous snapshot
    obs[m] = {
      t: now,
      name: mk?.name ?? s.prev?.name ?? null, symbol: mk?.symbol ?? s.prev?.symbol ?? null, image: mk?.image ?? s.prev?.image ?? null,
      coingeckoId: mk?.coingeckoId ?? null,
      priceUsd: mk?.priceUsd ?? pool?.priceUsd ?? null,
      fdvUsd: mk?.fdvUsd ?? null,
      totalReserveUsd: mk?.totalReserveUsd ?? null,
      pool: pool ? { ...pool, reserveUsd: Math.min(pool.reserveUsd, mk?.totalReserveUsd ?? Infinity), dex: s.mainPoolDex } : null,
      info: s.info || null, infoAt: s.infoAt || null,
      mint: chain.mints[m] || null, epoch: chain.epoch,
    };
  }
  return obs;
}
