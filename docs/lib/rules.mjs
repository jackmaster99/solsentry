// SolSentry thresholds. These are SolSentry's own rules, not CoinGecko fields.
export const RULES = {
  liquidity: {
    minReferenceUsd: 5_000,     // ignore pools that were never meaningful
    suddenDropPct: 40,          // vs the previous patrol
    totalDropPct: 60,           // vs the baseline taken when watching started
    criticalBelowUsd: 10_000,   // after the drop, under this = can barely sell
  },
  supplyMintedPct: 0.5,         // supply up this much between patrols, mint authority live
  concentrationUpPp: 10,        // top-10 holders' share up this many percentage points vs baseline
  depeg: { warnPct: 0.5, highPct: 2 },
  sells: {
    h6MinBuys: 8,               // "nobody sold in 6h" only counts when at least this many bought
    h24MinTxBaseline: 20,       // "market went silent" only when it used to trade
    scarceMinBuyers: 200,       // "few wallets sell" needs at least this many distinct buyers in 6 h
    scarceSellerRatio: 0.02,    // ...and distinct sellers at or below 2% of distinct buyers
  },
  crashH1Pct: -40,              // context alert: price fell this much in one hour
};

export const STABLES = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
]);
