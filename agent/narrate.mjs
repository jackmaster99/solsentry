// Turns a condition + its facts into plain PT/EN text. Templates always work; an AI model (optional) only
// rewrites them in friendlier words, and its text is rejected unless every number in it comes from the facts.
// Provider: any OpenAI-compatible chat endpoint (LLM_URL). Default: Pollinations' keyless anonymous endpoint (GitHub Models was retired on 30 Jul 2026).
import { numberTokens } from "./format.mjs";
import { LIMITS, SITE_URL } from "./config.mjs";

const T = {
  liquidity_pulled: {
    en: (s, F) => [`${s}: liquidity pulled from the exit pool`, `The pool you would sell into went from ${F[0]} to ${F[1]} (${F[2]} down). With less money in the pool, selling now costs more, or may not be possible.`],
    pt: (s, F) => [`${s}: liquidez retirada do pool de saída`, `O pool onde você venderia caiu de ${F[0]} para ${F[1]} (queda de ${F[2]}). Com menos dinheiro no pool, vender agora custa mais caro, ou pode nem ser possível.`],
  },
  mint_authority_set: {
    en: (s, F) => [`${s}: someone can now create new tokens`, `When SolSentry started watching, no one could mint more ${s}. Now an authority can (${F[1]}). New supply dilutes what you hold.`],
    pt: (s, F) => [`${s}: alguém agora pode criar novos tokens`, `Quando o SolSentry começou a vigiar, ninguém podia criar mais ${s}. Agora uma autoridade pode (${F[1]}). Oferta nova dilui o que você tem.`],
  },
  supply_minted: {
    en: (s, F) => [`${s}: new tokens were created`, `Supply went from ${F[0]} to ${F[1]} between two patrols (${F[2]} more). New supply dilutes what you hold.`],
    pt: (s, F) => [`${s}: tokens novos foram criados`, `A oferta foi de ${F[0]} para ${F[1]} entre duas rondas (${F[2]} a mais). Oferta nova dilui o que você tem.`],
  },
  freeze_authority_set: {
    en: (s, F) => [`${s}: tokens can now be frozen`, `A freeze authority was added (${F[1]}). Whoever holds it can lock any holder's ${s} so it cannot be sold.`],
    pt: (s, F) => [`${s}: agora os tokens podem ser congelados`, `Uma autoridade de congelamento foi adicionada (${F[1]}). Quem tem esse poder pode travar o ${s} de qualquer pessoa, que fica sem poder vender.`],
  },
  fee_raised: {
    en: (s, F) => [`${s}: transfer fee raised`, `Every transfer or sale of ${s} now pays ${F[1]} (it was ${F[0]} when watching started). The fee comes out of what you receive.`],
    pt: (s, F) => [`${s}: taxa de transferência aumentou`, `Toda transferência ou venda de ${s} agora paga ${F[1]} (era ${F[0]} quando a vigia começou). A taxa sai do que você recebe.`],
  },
  fee_scheduled: {
    en: (s, F) => [`${s}: a higher fee is scheduled`, `The token's transfer fee is ${F[0]} today and is set to become ${F[1]} at Solana epoch ${F[2]}. Selling after that costs more.`],
    pt: (s, F) => [`${s}: uma taxa maior está agendada`, `A taxa de transferência do token é ${F[0]} hoje e está programada para virar ${F[1]} na época ${F[2]} da Solana. Vender depois disso custa mais.`],
  },
  new_power: {
    en: (s, F) => [`${s}: the token gained a new power`, `A new Token-2022 power was switched on: ${F[0]}. Powers like this let the issuer move, block or tax transfers.`],
    pt: (s, F) => [`${s}: o token ganhou um poder novo`, `Um novo poder Token-2022 foi ativado: ${F[0]}. Poderes assim deixam o emissor mover, bloquear ou taxar transferências.`],
  },
  paused: {
    en: (s) => [`${s}: transfers are paused`, `The issuer paused the token. While paused, nobody can transfer or sell ${s}.`],
    pt: (s) => [`${s}: transferências pausadas`, `O emissor pausou o token. Enquanto estiver pausado, ninguém consegue transferir nem vender ${s}.`],
  },
  concentration_up: {
    en: (s, F) => [`${s}: a few wallets now hold much more`, `The top 10 holders went from ${F[0]} to ${F[1]} of the supply. If they sell, the price can fall hard.`],
    pt: (s, F) => [`${s}: poucas carteiras agora concentram muito mais`, `Os 10 maiores donos foram de ${F[0]} para ${F[1]} da oferta. Se eles venderem, o preço pode despencar.`],
  },
  depeg: {
    en: (s, F) => [`${s}: off its $1 peg`, `${s} trades at ${F[0]}, ${F[1]} away from $1. A stablecoin should stay at $1.`],
    pt: (s, F) => [`${s}: fora da paridade de US$ 1`, `${s} está sendo negociado a ${F[0]}, ${F[1]} longe de US$ 1. Uma stablecoin deveria ficar em US$ 1.`],
  },
  sells_dried: {
    en: (s, F) => [`${s}: people buy, nobody sells`, `In the last 6 hours there were ${F[0]} buys and ${F[1]} sells in the exit pool. When nobody sells, holders may be unable to.`],
    pt: (s, F) => [`${s}: todo mundo compra, ninguém vende`, `Nas últimas 6 horas houve ${F[0]} compras e ${F[1]} vendas no pool de saída. Quando ninguém vende, pode ser que ninguém consiga.`],
  },
  sellers_scarce: {
    en: (s, F) => [`${s}: many buyers, very few sellers`, `${F[0]} different wallets bought in the last 6 hours, but only ${F[1]} wallets sold (${F[2]} sell transactions). Selling is concentrated in a handful of wallets.`],
    pt: (s, F) => [`${s}: muitos compram, quase ninguém vende`, `${F[0]} carteiras diferentes compraram nas últimas 6 horas, mas só ${F[1]} carteiras venderam (${F[2]} vendas). As vendas estão concentradas em poucas carteiras.`],
  },
  market_silent: {
    en: (s, F) => [`${s}: the market went silent`, `It had ${F[0]} trades in 24 hours when watching started. In the last 24 hours: ${F[1]}. A silent market is hard to sell into.`],
    pt: (s, F) => [`${s}: o mercado ficou em silêncio`, `Tinha ${F[0]} negociações em 24 horas quando a vigia começou. Nas últimas 24 horas: ${F[1]}. Mercado parado é difícil de vender.`],
  },
  crash: {
    en: (s, F) => [`${s}: sharp drop in one hour`, `The price moved ${F[0]} in the last hour and is now ${F[1]}.`],
    pt: (s, F) => [`${s}: queda forte em uma hora`, `O preço variou ${F[0]} na última hora e agora está em ${F[1]}.`],
  },
  account_frozen: {
    en: (s, F) => [`${s}: tokens frozen in a watched wallet`, `The token account ${F[1]} holding ${F[2]} ${s} is frozen. The owner cannot move or sell these tokens until it is unfrozen.`],
    pt: (s, F) => [`${s}: tokens congelados numa carteira vigiada`, `A conta de token ${F[1]}, com ${F[2]} ${s}, está congelada. O dono não consegue mover nem vender esses tokens até ela ser liberada.`],
  },
};

export function templateText(type, symbol, facts) {
  const vals = facts.map((x) => x.value);
  const t = T[type];
  const [hen, ben] = t.en(symbol, vals);
  const [hpt, bpt] = t.pt(symbol, vals);
  return { headline: { en: hen, pt: hpt }, body: { en: ben, pt: bpt } };
}

const BANNED = /\b(buy now|sell now|compre agora|venda agora|financial advice|guaranteed|garantid)/i;

/** Every number in `text` must already be in the facts (or in the template). Pure, unit-tested. */
export function isGrounded(text, allowedTexts) {
  if (!text || typeof text !== "string" || BANNED.test(text)) return false;
  const allowed = new Set(allowedTexts.flatMap(numberTokens));
  ["1", "10", "24", "6", "2022"].forEach((n) => allowed.add(n)); // words used by the templates ("1 hour", "top 10", "Token-2022")
  return numberTokens(text).every((n) => allowed.has(n));
}

let llmCalls = 0;
export const llmStats = { used: 0, rejected: 0, failed: 0, model: null };

/** Ask the AI model for a friendlier wording. Returns null when unavailable or not grounded. */
export async function llmRewrite(symbol, facts, tpl) {
  if (process.env.LLM_DISABLED === "1" || llmCalls >= LIMITS.llmCallsPerRun) return null;
  llmCalls++;
  const url = process.env.LLM_URL || "https://text.pollinations.ai/openai";
  const model = process.env.LLM_MODEL || "openai-fast";
  llmStats.model = model;
  const factLines = facts.map((x) => `- ${x.en}: ${x.value}`).join("\n");
  const body = {
    model, temperature: 0.2, max_tokens: 400,
    messages: [
      { role: "system", content: "You explain Solana token risk changes to beginners. Rules: use ONLY the facts given; copy every number exactly as written; never add numbers, dates, causes or predictions; never tell anyone to buy or sell; no emojis; at most 2 short sentences per language. Answer as JSON: {\"en\":\"...\",\"pt\":\"...\"} where pt is Brazilian Portuguese." },
      { role: "user", content: `Token: ${symbol}\nWhat changed: ${tpl.headline.en}\nFacts:\n${factLines}\nReference explanation: ${tpl.body.en}` },
    ],
  };
  try {
    const headers = { "content-type": "application/json", accept: "application/json" };
    if (process.env.LLM_API_KEY) headers.authorization = `Bearer ${process.env.LLM_API_KEY}`;
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
    if (!res.ok) { llmStats.failed++; llmStats.lastError = `HTTP ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`; return null; }
    const j = await res.json();
    const txt = j.choices?.[0]?.message?.content || "";
    const m = txt.match(/\{[\s\S]*\}/);
    const out = m ? JSON.parse(m[0]) : null;
    const allowed = [...facts.map((x) => x.value), tpl.body.en, tpl.body.pt, symbol];
    if (!out || !isGrounded(out.en, allowed) || !isGrounded(out.pt, allowed) || out.en.length > 420 || out.pt.length > 460) { llmStats.rejected++; return null; }
    llmStats.used++;
    return { en: out.en.trim(), pt: out.pt.trim(), model };
  } catch (e) { llmStats.failed++; llmStats.lastError = String(e?.message || e).slice(0, 200); return null; }
}

/** Ready-to-paste drafts. Not posted anywhere by the agent. */
export function drafts(symbol, text, alertId, facts) {
  const link = `${SITE_URL}#${alertId}`;
  const x = (lang) => {
    const tag = lang === "pt" ? "Dados: @coingecko_api" : "Data: @coingecko_api";
    let s = `🛡️ SolSentry · ${text.headline[lang]}\n\n${text.body[lang]}\n\n${tag}\n${link}`;
    if (s.length > 280) s = `🛡️ SolSentry · ${text.headline[lang]}\n\n${tag}\n${link}`;
    return s;
  };
  const tg = (lang) => `*SolSentry · ${text.headline[lang]}*\n${text.body[lang]}\n\n${facts.map((x) => `• ${x[lang]}: ${x.value}${x.source?.page ? ` — ${x.source.page}` : ""}`).join("\n")}\n\n${lang === "pt" ? "Dados da CoinGecko API e da rede Solana" : "Data by CoinGecko API and Solana RPC"}`;
  return { x: { en: x("en"), pt: x("pt") }, telegram: { en: tg("en"), pt: tg("pt") } };
}
