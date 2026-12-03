// Pure helpers for choosing and normalising an exit pool. Shared by the agent and the in-browser check.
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
