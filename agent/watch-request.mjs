// Handles a "watch request" GitHub issue: anyone can ask the sentry to watch a token mint or a wallet.
// The issue text is untrusted: only base58 addresses are extracted, each is checked on Solana, limits apply.
import { writeFile } from "node:fs/promises";
import { classifyAddress, isBase58Address } from "./rpc.mjs";
import { LIMITS, SITE_URL } from "./config.mjs";
import { load, save } from "./store.mjs";
import { patrol } from "./run.mjs";
import { usd, plainPct } from "./format.mjs";

/** Pure: pull candidate addresses out of free text (max 3, de-duplicated). */
export function extractAddresses(text) {
  const words = String(text || "").split(/[^1-9A-HJ-NP-Za-km-z]+/);
  return [...new Set(words.filter(isBase58Address))].slice(0, 3);
}

export async function handleRequest({ title, body, number, now = Date.now() }) {
  const addrs = extractAddresses(`${title}\n${body}`);
  const watch = await load("watchlist.json", { tokens: [], wallets: [] });
  const added = [], skipped = [];
  for (const a of addrs) {
    if (watch.tokens.some((t) => t.mint === a) || watch.wallets.some((w) => w.address === a)) { skipped.push([a, "already watched / já vigiado"]); continue; }
    let kind = null;
    try { kind = await classifyAddress(a); } catch { skipped.push([a, "Solana RPC unavailable, try again / RPC indisponível, tente de novo"]); continue; }
    if (kind === "mint") {
      if (watch.tokens.length >= LIMITS.maxTokens) {
        const oldest = watch.tokens.filter((t) => t.kind === "user").sort((x, y) => x.addedAt - y.addedAt)[0];
        if (!oldest) { skipped.push([a, "watchlist full / lista cheia"]); continue; }
        watch.tokens = watch.tokens.filter((t) => t !== oldest);
      }
      watch.tokens.push({ mint: a, kind: "user", source: `issue #${number}`, addedAt: now, expiresAt: now + LIMITS.userTokenTtlDays * 86400e3 });
      added.push([a, "token"]);
    } else if (kind === "wallet") {
      if (watch.wallets.length >= LIMITS.maxWallets) { skipped.push([a, "wallet slots full / sem vaga para carteiras"]); continue; }
      watch.wallets.push({ address: a, source: `issue #${number}`, addedAt: now });
      added.push([a, "wallet"]);
    } else skipped.push([a, kind ? "not a token mint or wallet / não é token nem carteira" : "not found on Solana / não encontrado na Solana"]);
  }
  if (added.length) await save("watchlist.json", watch);
  const run = added.length ? await patrol({ trigger: `issue #${number}`, now }) : null;
  const tokens = await load("tokens.json", []);

  const lines = [];
  if (!addrs.length) lines.push("No Solana address found in this request. / Nenhum endereço Solana encontrado no pedido.");
  for (const [a, k] of added) {
    if (k === "wallet") {
      const st = (await load("status.json", {})).walletsView?.find((w) => w.address === a);
      lines.push(`✅ **Wallet / carteira** \`${a}\` — ${st?.positions?.length ?? 0} positions on patrol / posições vigiadas: ${(st?.positions || []).map((p) => `${p.symbol} (${usd(p.usd)})`).join(", ") || "—"}`);
    } else {
      const t = tokens.find((x) => x.mint === a);
      const n = t?.now || {};
      lines.push(`✅ **${t?.symbol || a}** \`${a}\`\n   Baseline / ponto de partida: price ${usd(n.priceUsd)} · exit pool liquidity ${usd(n.liquidityUsd)} · top 10 holders ${plainPct(n.top10Pct)} · mint authority ${n.mintAuthority ? "ON" : "none"} · freeze ${n.freezeAuthority ? "ON" : "none"} · transfer fee ${plainPct((n.feeBps || 0) / 100, 2)}`);
    }
  }
  for (const [a, why] of skipped) lines.push(`⚠️ \`${a}\`: ${why}`);
  const comment = [
    "🛡️ **SolSentry**",
    "",
    ...lines,
    "",
    added.length ? `EN: The sentry added this to its watch list. You can also hit Check now on the site any time for a live reading. Automatic re-checks run a couple of times a day, and an alert opens when something changes after you bought (liquidity pulled, new mint/freeze powers, fee raised, sellers vanish…). Tokens are watched for ${LIMITS.userTokenTtlDays} days.` : "",
    added.length ? `PT: A sentinela adicionou isso à lista. Você também pode apertar Checar agora no site a qualquer momento para uma leitura ao vivo. Ela reconfere sozinha algumas vezes por dia e abre um alerta quando algo muda depois da compra (liquidez retirada, novos poderes de emissão/congelamento, taxa maior, vendedores somem…). Tokens ficam vigiados por ${LIMITS.userTokenTtlDays} dias.` : "",
    "",
    `Live / ao vivo: ${SITE_URL} · Data by CoinGecko API + Solana RPC`,
    run ? `\n<sub>Patrol: ${run.coingeckoCalls} CoinGecko calls, ${run.rpcCalls} RPC calls, ${run.opened.length} new alerts.</sub>` : "",
  ].filter((x) => x !== "").join("\n");
  return { added, skipped, comment };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await handleRequest({ title: process.env.ISSUE_TITLE, body: process.env.ISSUE_BODY, number: process.env.ISSUE_NUMBER });
  await writeFile(process.env.COMMENT_FILE || "comment.md", r.comment);
  console.log(`watch request: ${r.added.length} added, ${r.skipped.length} skipped`);
}
