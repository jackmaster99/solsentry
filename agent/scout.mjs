// Scout cohort: fresh Pump.fun graduates (PumpSwap pools, 1-8 h old) are auto-watched for 72 h, so the sentry
// always has real, newly bought tokens on patrol. This is how most beginners' "just bought" tokens look.
import { cg, cite } from "./cg.mjs";
import { LIMITS } from "./config.mjs";

const QUOTES = new Set(["So11111111111111111111111111111111111111112", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"]);

/** Pure: pick candidate mints from a megafilter response. */
export function pickScouts(megafilter, watched, n) {
  const out = [];
  for (const p of megafilter?.data || []) {
    const a = p.attributes;
    const mint = p.relationships?.base_token?.data?.id?.replace(/^solana_/, "");
    const reserve = Number(a.reserve_in_usd);
    if (!mint || QUOTES.has(mint) || watched.has(mint) || out.some((o) => o.mint === mint)) continue;
    if (!(reserve >= 15_000 && reserve <= 3_000_000)) continue; // impossible reserves = fake pools
    out.push({ mint, pool: a.address, name: a.name, reserveUsd: reserve, createdAt: a.pool_created_at });
    if (out.length >= n) break;
  }
  return out;
}

export async function scout(watched, want) {
  if (want <= 0) return [];
  const j = await cg(`/onchain/pools/megafilter?networks=solana&dexes=pumpswap&include=base_token&pool_created_hour_min=1&pool_created_hour_max=8&reserve_in_usd_min=15000&h24_volume_usd_min=20000&sort=h24_volume_usd_desc&page=1`);
  return pickScouts(j, watched, Math.min(want, LIMITS.scoutPerDay)).map((s) => ({ ...s, source: cite.megafilter() }));
}
