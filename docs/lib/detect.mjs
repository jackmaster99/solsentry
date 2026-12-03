// Pure change detectors. Input: the baseline (when watching started), the previous patrol, the current patrol.
// Output: conditions, each with the facts that prove it and where each fact came from.
import { RULES, STABLES } from "./rules.mjs";
import { cite } from "./cite.mjs";
import { usd, plainPct, int } from "./format.mjs";

const f = (en, pt, value, source) => ({ en, pt, value, source });

/**
 * @param {object} p
 * @param {string} p.mintAddr
 * @param {object} p.base   baseline snapshot
 * @param {object|null} p.prev  previous snapshot
 * @param {object} p.cur    current snapshot
 * @param {number} p.peakLiq highest exit-pool liquidity seen since watching started (same pool)
 * @returns {Array<{key:string,type:string,severity:"high"|"medium",facts:Array,oneShot?:boolean}>}
 */
export function detect({ mintAddr, base, prev, cur, peakLiq }) {
  const out = [];
  const L = RULES.liquidity;
  const poolSrc = cur.pool ? cite.pools(cur.pool.address) : null;
  const mintSrc = cite.mint(mintAddr);
  const infoSrc = cite.tokenInfo(mintAddr);

  // 1. Liquidity pulled from the exit pool (same pool compared over time).
  if (cur.pool) {
    const now = cur.pool.reserveUsd;
    const samePrev = prev?.pool && prev.pool.address === cur.pool.address ? prev.pool.reserveUsd : null;
    const ref = Math.max(peakLiq || 0, samePrev || 0);
    const sudden = samePrev != null && samePrev >= L.minReferenceUsd && now <= samePrev * (1 - L.suddenDropPct / 100);
    const total = ref >= L.minReferenceUsd && now <= ref * (1 - L.totalDropPct / 100);
    if (sudden || total) {
      const from = sudden ? samePrev : ref;
      const drop = (1 - now / from) * 100;
      out.push({
        key: "liquidity_pulled", type: "liquidity_pulled", severity: now < L.criticalBelowUsd ? "high" : "medium",
        facts: [
          f(sudden ? "Exit pool liquidity at the previous patrol" : "Highest exit pool liquidity since watching started", sudden ? "Liquidez do pool de saída na ronda anterior" : "Maior liquidez do pool de saída desde o início", usd(from), poolSrc),
          f("Exit pool liquidity now", "Liquidez do pool de saída agora", usd(now), poolSrc),
          f("Drop", "Queda", plainPct(drop, 0), poolSrc),
          f("Pool", "Pool", cur.pool.name || cur.pool.address, poolSrc),
        ],
      });
    }
  }

  // 2. Mint authority: newly set, or used (supply grew).
  const bm = base.mint, pm = prev?.mint, cm = cur.mint;
  if (cm && bm) {
    if (!bm.mintAuthority && cm.mintAuthority) out.push({ key: "mint_authority_set", type: "mint_authority_set", severity: "high", facts: [f("Mint authority at start", "Autoridade de emissão no início", "none", mintSrc), f("Mint authority now", "Autoridade de emissão agora", cm.mintAuthority, mintSrc)] });
    if (pm && cm.mintAuthority && pm.supply > 0 && cm.supply > pm.supply * (1 + RULES.supplyMintedPct / 100)) {
      out.push({ key: `supply_minted:${Math.round(cm.supply)}`, type: "supply_minted", severity: "high", oneShot: true, facts: [
        f("Supply at the previous patrol", "Oferta na ronda anterior", int(pm.supply), mintSrc),
        f("Supply now", "Oferta agora", int(cm.supply), mintSrc),
        f("New tokens created", "Tokens novos criados", plainPct((cm.supply / pm.supply - 1) * 100, 2), mintSrc),
      ] });
    }
    if (!bm.freezeAuthority && cm.freezeAuthority) out.push({ key: "freeze_authority_set", type: "freeze_authority_set", severity: "high", facts: [f("Freeze authority at start", "Autoridade de congelamento no início", "none", mintSrc), f("Freeze authority now", "Autoridade de congelamento agora", cm.freezeAuthority, mintSrc)] });

    // 3. Token-2022: transfer fee raised, a fee change scheduled, new powers, paused.
    if (cm.feeBps > (bm.feeBps || 0)) out.push({ key: `fee_raised:${cm.feeBps}`, type: "fee_raised", severity: "high", facts: [f("Transfer fee at start", "Taxa de transferência no início", plainPct((bm.feeBps || 0) / 100, 2), mintSrc), f("Transfer fee now", "Taxa de transferência agora", plainPct(cm.feeBps / 100, 2), mintSrc)] });
    if (cm.pendingFee && cm.pendingFee.bps > cm.feeBps) out.push({ key: `fee_scheduled:${cm.pendingFee.bps}:${cm.pendingFee.epoch}`, type: "fee_scheduled", severity: "medium", facts: [f("Transfer fee now", "Taxa de transferência agora", plainPct(cm.feeBps / 100, 2), mintSrc), f("Scheduled fee", "Taxa agendada", plainPct(cm.pendingFee.bps / 100, 2), mintSrc), f("Takes effect at epoch", "Vale a partir da época", String(cm.pendingFee.epoch), mintSrc)] });
    const added = (cm.powers || []).filter((p) => !(bm.powers || []).includes(p));
    if (added.length) out.push({ key: `new_power:${added.join(",")}`, type: "new_power", severity: "high", facts: [f("New Token-2022 power", "Novo poder Token-2022", added.join(", "), mintSrc)] });
    if (cm.paused && !bm.paused) out.push({ key: "paused", type: "paused", severity: "high", facts: [f("Token transfers", "Transferências do token", "paused", mintSrc)] });
  }

  // 4. Holder concentration rising (CoinGecko token info).
  const b10 = base.info?.top10Pct, c10 = cur.info?.top10Pct;
  if (Number.isFinite(b10) && Number.isFinite(c10) && c10 - b10 >= RULES.concentrationUpPp) {
    out.push({ key: "concentration_up", type: "concentration_up", severity: "medium", facts: [f("Top 10 holders' share at start", "Fatia dos 10 maiores no início", plainPct(b10), infoSrc), f("Top 10 holders' share now", "Fatia dos 10 maiores agora", plainPct(c10), infoSrc)] });
  }

  // 5. Stablecoin off its peg.
  if (STABLES.has(mintAddr) && Number.isFinite(cur.priceUsd)) {
    const off = Math.abs(cur.priceUsd - 1) * 100;
    if (off >= RULES.depeg.warnPct) out.push({ key: "depeg", type: "depeg", severity: off >= RULES.depeg.highPct ? "high" : "medium", facts: [f("Price", "Preço", `$${cur.priceUsd.toFixed(4)}`, cite.tokensMulti(mintAddr)), f("Distance from $1", "Distância de US$ 1", plainPct(off, 2), cite.tokensMulti(mintAddr))] });
  }

  // 6. The sell side dried up: people buy but nobody manages to sell (or the market went silent).
  const p = cur.pool;
  if (p && !STABLES.has(mintAddr)) {
    if (p.h6.sells === 0 && p.h6.buys >= RULES.sells.h6MinBuys) {
      out.push({ key: "sells_dried", type: "sells_dried", severity: "high", facts: [f("Buys in the last 6 h", "Compras nas últimas 6 h", int(p.h6.buys), poolSrc), f("Sells in the last 6 h", "Vendas nas últimas 6 h", "0", poolSrc)] });
    }
    else if (p.h6.buyers >= RULES.sells.scarceMinBuyers && p.h6.sellers <= p.h6.buyers * RULES.sells.scarceSellerRatio) {
      out.push({ key: "sellers_scarce", type: "sellers_scarce", severity: "medium", facts: [f("Wallets that bought in 6 h", "Carteiras que compraram em 6 h", int(p.h6.buyers), poolSrc), f("Wallets that sold in 6 h", "Carteiras que venderam em 6 h", int(p.h6.sellers), poolSrc), f("Sell transactions in 6 h", "Transações de venda em 6 h", int(p.h6.sells), poolSrc)] });
    }
    const baseTx = (base.pool?.h24.buys || 0) + (base.pool?.h24.sells || 0);
    const nowTx = p.h24.buys + p.h24.sells;
    if (nowTx === 0 && baseTx >= RULES.sells.h24MinTxBaseline) {
      out.push({ key: "market_silent", type: "market_silent", severity: "medium", facts: [f("Trades in 24 h when watching started", "Negociações em 24 h no início", int(baseTx), poolSrc), f("Trades in the last 24 h", "Negociações nas últimas 24 h", "0", poolSrc)] });
    }
    if (Number.isFinite(p.change1h) && p.change1h <= RULES.crashH1Pct) {
      out.push({ key: "crash", type: "crash", severity: "medium", facts: [f("Price change in 1 h", "Variação do preço em 1 h", plainPct(p.change1h, 0), poolSrc), f("Price now", "Preço agora", usd(p.priceUsd), poolSrc)] });
    }
  }
  return out;
}

/** Wallet-level check: a token account of a watched wallet is frozen (the holder can no longer move it). */
export function detectFrozen(walletAddr, accounts, symbols = {}) {
  return accounts.filter((a) => a.frozen).map((a) => ({
    key: `frozen:${a.account}`, type: "account_frozen", severity: "high", mint: a.mint, wallet: walletAddr,
    facts: [f("Token", "Token", symbols[a.mint] || a.mint, cite.mint(a.mint)), f("Frozen token account", "Conta de token congelada", a.account, cite.account(walletAddr)), f("Amount held", "Quantidade", int(a.amount), cite.account(walletAddr))],
  }));
}

/** Diff active conditions: which ones are new (alert) and which ones cleared (resolved). Pure. */
export function diffConditions(activeBefore, conditions) {
  const nowKeys = new Set(conditions.map((c) => c.key));
  const opened = conditions.filter((c) => !(c.key in (activeBefore || {})));
  const resolved = Object.keys(activeBefore || {}).filter((k) => !nowKeys.has(k) && !k.startsWith("supply_minted"));
  return { opened, resolved };
}

/** Risks visible on a single live snapshot, with no baseline. Used by the in-browser "Check now" when the token is not yet watched.
 *  Does not flag mint/freeze authorities merely being present (those are shown as facts). History-dependent alerts (liquidity pulled, authority newly set, concentration up, market silent) need a baseline. */
export function scanPresent({ mintAddr, cur }) {
  const out = [];
  const poolSrc = cur.pool ? cite.pools(cur.pool.address) : null;
  const mintSrc = cite.mint(mintAddr);
  const infoSrc = cite.tokenInfo(mintAddr);
  const cm = cur.mint;
  if (cm?.paused) out.push({ key: "paused", type: "paused", severity: "high", facts: [f("Token transfers", "Transferências do token", "paused", mintSrc)] });
  if (cm?.pendingFee && cm.pendingFee.bps > (cm.feeBps || 0)) {
    out.push({ key: `fee_scheduled:${cm.pendingFee.bps}:${cm.pendingFee.epoch}`, type: "fee_scheduled", severity: "medium", facts: [f("Transfer fee now", "Taxa de transferência agora", plainPct((cm.feeBps || 0) / 100, 2), mintSrc), f("Scheduled fee", "Taxa agendada", plainPct(cm.pendingFee.bps / 100, 2), mintSrc), f("Takes effect at epoch", "Vale a partir da época", String(cm.pendingFee.epoch), mintSrc)] });
  }
  const honey = cur.info?.honeypot;
  if (honey === true || honey === "true" || honey === "yes") {
    out.push({ key: "honeypot", type: "honeypot", severity: "high", facts: [f("GeckoTerminal honeypot flag", "Sinal de honeypot no GeckoTerminal", String(honey), infoSrc)] });
  }
  if (STABLES.has(mintAddr) && Number.isFinite(cur.priceUsd)) {
    const off = Math.abs(cur.priceUsd - 1) * 100;
    if (off >= RULES.depeg.warnPct) out.push({ key: "depeg", type: "depeg", severity: off >= RULES.depeg.highPct ? "high" : "medium", facts: [f("Price", "Preço", `$${cur.priceUsd.toFixed(4)}`, cite.tokensMulti(mintAddr)), f("Distance from $1", "Distância de US$ 1", plainPct(off, 2), cite.tokensMulti(mintAddr))] });
  }
  const p = cur.pool;
  if (p && !STABLES.has(mintAddr)) {
    if (p.h6.sells === 0 && p.h6.buys >= RULES.sells.h6MinBuys) {
      out.push({ key: "sells_dried", type: "sells_dried", severity: "high", facts: [f("Buys in the last 6 h", "Compras nas últimas 6 h", int(p.h6.buys), poolSrc), f("Sells in the last 6 h", "Vendas nas últimas 6 h", "0", poolSrc)] });
    } else if (p.h6.buyers >= RULES.sells.scarceMinBuyers && p.h6.sellers <= p.h6.buyers * RULES.sells.scarceSellerRatio) {
      out.push({ key: "sellers_scarce", type: "sellers_scarce", severity: "medium", facts: [f("Wallets that bought in 6 h", "Carteiras que compraram em 6 h", int(p.h6.buyers), poolSrc), f("Wallets that sold in 6 h", "Carteiras que venderam em 6 h", int(p.h6.sellers), poolSrc), f("Sell transactions in 6 h", "Transações de venda em 6 h", int(p.h6.sells), poolSrc)] });
    }
    if (Number.isFinite(p.change1h) && p.change1h <= RULES.crashH1Pct) {
      out.push({ key: "crash", type: "crash", severity: "medium", facts: [f("Price change in 1 h", "Variação do preço em 1 h", plainPct(p.change1h, 0), poolSrc), f("Price now", "Preço agora", usd(p.priceUsd), poolSrc)] });
    }
  }
  return out;
}
