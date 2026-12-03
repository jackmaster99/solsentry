// One patrol. Run by GitHub Actions on a twice-daily schedule, or `node agent/run.mjs` locally.
import { observe, tokensMulti } from "./observe.mjs";
import { detect, detectFrozen, diffConditions } from "./detect.mjs";
import { templateText, llmRewrite, llmStats, drafts } from "./narrate.mjs";
import { scout } from "./scout.mjs";
import { getWalletTokenAccounts } from "./rpc.mjs";
import { stats as cgStats } from "./cg.mjs";
import { rpcStats } from "./rpc.mjs";
import { LIMITS, STABLES } from "./config.mjs";
import { load, save } from "./store.mjs";

const HIST = 96; // ~24 h of patrols per token

const snapshotView = (o) => o && ({
  priceUsd: o.priceUsd, liquidityUsd: o.pool?.reserveUsd ?? null, pool: o.pool ? { address: o.pool.address, name: o.pool.name, dex: o.pool.dex } : null,
  h6: o.pool?.h6 ?? null, h24: o.pool?.h24 ?? null, change1h: o.pool?.change1h ?? null, change24h: o.pool?.change24h ?? null,
  top10Pct: o.info?.top10Pct ?? null, holders: o.info?.holders ?? null, gtScore: o.info?.gtScore ?? null,
  program: o.mint?.program ?? null, mintAuthority: o.mint?.mintAuthority ?? null, freezeAuthority: o.mint?.freezeAuthority ?? null,
  feeBps: o.mint?.feeBps ?? null, pendingFee: o.mint?.pendingFee ?? null, powers: o.mint?.powers ?? [], t: o.t,
});

const slug = (s) => String(s || "token").replace(/[^a-z0-9]+/gi, "").slice(0, 12).toLowerCase() || "token";

export async function patrol({ trigger = process.env.TRIGGER || "local", now = Date.now(), onlyMints = null } = {}) {
  const t0 = Date.now();
  const errors = [];
  const watch = await load("watchlist.json", { tokens: [], wallets: [] });
  const state = await load("state.json", { tokens: {}, wallets: {}, scoutDays: {}, patrols: 0 });
  const alerts = await load("alerts.json", []);
  const runs = await load("runs.json", []);

  // 1. Expire old scout / user entries.
  watch.tokens = watch.tokens.filter((w) => !w.expiresAt || w.expiresAt > now);

  // 2. Wallets: read holdings from Solana, price them with CoinGecko, keep the top positions on patrol.
  const walletConds = [];
  for (const w of watch.wallets) {
    try {
      const accs = await getWalletTokenAccounts(w.address);
      const held = [...new Set(accs.map((a) => a.mint))].slice(0, 90);
      const px = held.length ? await tokensMulti(held) : {};
      const valued = held.map((m) => ({ mint: m, usd: accs.filter((a) => a.mint === m).reduce((s, a) => s + a.amount, 0) * (px[m]?.priceUsd || 0), symbol: px[m]?.symbol }))
        .filter((v) => v.usd >= LIMITS.minPositionUsd).sort((a, b) => b.usd - a.usd).slice(0, LIMITS.positionsPerWallet);
      state.wallets[w.address] = { t: now, tokenAccounts: accs.length, positions: valued.map((v) => ({ mint: v.mint, symbol: v.symbol, usd: Math.round(v.usd) })), totalUsd: Math.round(valued.reduce((s, v) => s + v.usd, 0)) };
      for (const v of valued) if (!watch.tokens.some((t) => t.mint === v.mint) && watch.tokens.length < LIMITS.maxTokens) watch.tokens.push({ mint: v.mint, kind: "position", source: `wallet ${w.address}`, wallet: w.address, addedAt: now });
      const symbols = Object.fromEntries(Object.entries(px).map(([m, v]) => [m, v.symbol]));
      walletConds.push(...detectFrozen(w.address, accs, symbols));
    } catch (e) { errors.push(`wallet ${w.address.slice(0, 6)}: ${e.message}`); }
  }
  // Positions no longer held leave the patrol.
  watch.tokens = watch.tokens.filter((t) => t.kind !== "position" || state.wallets[t.wallet]?.positions?.some((p) => p.mint === t.mint));

  // 3. Scout cohort: keep a few fresh launchpad graduates on patrol.
  const day = new Date(now).toISOString().slice(0, 10);
  const scoutsActive = watch.tokens.filter((t) => t.kind === "scout").length;
  const room = Math.min(LIMITS.scoutPerDay - (state.scoutDays[day] || 0), LIMITS.scoutPerDay - scoutsActive, LIMITS.maxTokens - watch.tokens.length);
  if (!onlyMints && room > 0) {
    try {
      const picks = await scout(new Set(watch.tokens.map((t) => t.mint)), room);
      for (const p of picks) watch.tokens.push({ mint: p.mint, kind: "scout", source: "scout: PumpSwap graduate", pool: p.pool, addedAt: now, expiresAt: now + LIMITS.scoutTtlHours * 3600e3 });
      state.scoutDays[day] = (state.scoutDays[day] || 0) + picks.length;
    } catch (e) { errors.push(`scout: ${e.message}`); }
  }

  // 4. Observe and detect.
  const mints = (onlyMints || watch.tokens.map((t) => t.mint));
  const obs = mints.length ? await observe(mints, state.tokens, now, errors) : {};
  const opened = [], resolvedIds = [];
  const condsByMint = {};
  for (const m of mints) {
    const s = state.tokens[m];
    const cur = obs[m];
    if (!cur) continue;
    if (!s.base) { s.base = cur; s.baseAt = now; s.peakLiq = cur.pool?.reserveUsd ?? 0; s.peakPool = cur.pool?.address ?? null; s.prev = null; s.active = {}; s.hist = []; }
    if (cur.pool && cur.pool.address !== s.peakPool) { s.peakPool = cur.pool.address; s.peakLiq = cur.pool.reserveUsd; }
    const conds = detect({ mintAddr: m, base: s.base, prev: s.prev, cur, peakLiq: s.peakLiq });
    condsByMint[m] = conds;
    if (cur.pool && cur.pool.address === s.peakPool) s.peakLiq = Math.max(s.peakLiq || 0, cur.pool.reserveUsd);
    s.prev = cur;
    s.hist = [...(s.hist || []), { t: now, liq: cur.pool?.reserveUsd ?? null, p: cur.priceUsd ?? null }].slice(-HIST);
  }
  // Wallet-level frozen accounts are attached to the token they concern.
  for (const c of walletConds) (condsByMint[c.mint] ||= []).push(c);

  for (const [m, conds] of Object.entries(condsByMint)) {
    const s = (state.tokens[m] ||= { active: {} });
    s.active ||= {};
    const { opened: neu, resolved } = diffConditions(s.active, conds);
    const symbol = obs[m]?.symbol || s.prev?.symbol || m.slice(0, 4);
    for (const c of neu) {
      const tpl = templateText(c.type, symbol, c.facts);
      const id = `a-${now.toString(36)}-${slug(symbol)}-${c.type.replace(/_/g, "")}`;
      const llm = c.severity === "high" || c.type !== "crash" ? await llmRewrite(symbol, c.facts, tpl) : null;
      const text = { headline: tpl.headline, body: llm ? { en: llm.en, pt: llm.pt } : tpl.body };
      const alert = {
        id, t: now, mint: m, symbol, name: obs[m]?.name || null, image: obs[m]?.image || null, type: c.type, severity: c.severity, status: c.oneShot ? "event" : "open",
        wallet: c.wallet || null, ...text, narrator: llm ? `AI (${llm.model}), checked against the facts` : "template",
        facts: c.facts, drafts: drafts(symbol, text, id, c.facts),
      };
      alerts.unshift(alert);
      opened.push(alert);
      if (!c.oneShot) s.active[c.key] = { since: now, alertId: id };
    }
    for (const k of resolved) {
      const a = alerts.find((x) => x.id === s.active[k]?.alertId);
      if (a) { a.status = "resolved"; a.resolvedAt = now; resolvedIds.push(a.id); }
      delete s.active[k];
    }
  }

  // 5. Drop state of tokens that left the watchlist (alerts stay in the history).
  const live = new Set(watch.tokens.map((t) => t.mint));
  for (const m of Object.keys(state.tokens)) if (!live.has(m)) delete state.tokens[m];
  state.patrols = (state.patrols || 0) + 1;

  // 6. View model for the site.
  const tokens = watch.tokens.map((w) => {
    const s = state.tokens[w.mint] || {};
    const open = Object.values(s.active || {}).map((a) => alerts.find((x) => x.id === a.alertId)).filter(Boolean);
    return {
      ...w, symbol: s.prev?.symbol || null, name: s.prev?.name || null, image: s.prev?.image || null, stable: STABLES.has(w.mint),
      baseAt: s.baseAt || null, base: snapshotView(s.base), now: snapshotView(s.prev), peakLiq: s.peakLiq ?? null,
      status: open.some((a) => a.severity === "high") ? "alert" : open.length ? "watch" : "calm",
      openAlerts: open.map((a) => a.id), hist: (s.hist || []).map((h) => [h.t, h.liq]),
    };
  });
  const run = {
    t: now, trigger, ms: Date.now() - t0, tokens: mints.length, wallets: watch.wallets.length,
    coingeckoCalls: cgStats.calls, coingeckoErrors: cgStats.errors, rpcCalls: rpcStats.calls, rpcErrors: rpcStats.errors,
    opened: opened.map((a) => a.id), resolved: resolvedIds, llm: { ...llmStats }, errors: errors.slice(0, 8),
  };
  runs.unshift(run);

  await save("watchlist.json", watch);
  await save("state.json", state);
  await save("alerts.json", alerts.slice(0, LIMITS.alertsKept));
  await save("runs.json", runs.slice(0, LIMITS.runsKept));
  await save("tokens.json", tokens);
  await save("status.json", {
    lastPatrol: now, patrols: state.patrols, tokens: tokens.length, wallets: watch.wallets.length,
    openAlerts: tokens.reduce((n, t) => n + t.openAlerts.length, 0), alertsTotal: Math.min(alerts.length, LIMITS.alertsKept),
    walletsView: watch.wallets.map((w) => ({ ...w, ...(state.wallets[w.address] || {}) })),
    schedule: "automatic twice a day (GitHub Actions cron; GitHub may delay or skip scheduled runs). Check now on the site does not depend on this.",
  });
  return run;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  patrol().then((r) => {
    console.log(`patrol ok: ${r.tokens} tokens, ${r.opened.length} new alerts, ${r.resolved.length} resolved, ${r.coingeckoCalls} CoinGecko calls, ${r.rpcCalls} RPC calls, ${r.ms} ms`);
    if (r.errors.length) console.log("non-fatal:", r.errors.join(" | "));
  }).catch((e) => { console.error("patrol failed:", e.message); process.exit(1); });
}
