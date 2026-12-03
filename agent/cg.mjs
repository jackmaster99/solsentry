// CoinGecko API client. Server-side only (GitHub Actions); the key never reaches the browser or the repo.
const BASE = process.env.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3";

export const stats = { calls: 0, errors: 0 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function cg(path, { retries = 2 } = {}) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY missing");
  for (let i = 0; ; i++) {
    stats.calls++;
    let res;
    try {
      res = await fetch(BASE + path, { headers: { "x-cg-pro-api-key": key, accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      if (i < retries) { await sleep(800 * (i + 1)); continue; }
      stats.errors++; throw new Error(`CoinGecko network error on ${path.split("?")[0]}`);
    }
    if (res.status === 429 || res.status >= 500) {
      if (i < retries) { await sleep(1500 * (i + 1)); continue; }
    }
    if (!res.ok) { stats.errors++; throw new Error(`CoinGecko ${res.status} on ${path.split("?")[0]}`); }
    return res.json();
  }
}

export { cite } from "../docs/lib/cite.mjs";
