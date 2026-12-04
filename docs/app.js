import { checkAddress, isBase58Address } from "./check.mjs";
// SolSentry site: static. Check now runs in the browser (public GeckoTerminal + Solana RPC, no keys). Patrol JSON is published by the agent.
const REPO = "jackmaster99/solsentry";
const I18N = {
  pt: {
    navAlerts: "Alertas", navWatch: "Vigiados", navLog: "Rondas", navHow: "Como funciona",
    kicker: "Agente autônomo · Solana · CoinGecko API",
    title: "A sentinela do que você <em>já comprou</em> na Solana",
    sub: "Comprar é fácil. O problema é o que muda depois: a liquidez some, o criador ganha poder de congelar, a taxa sobe, ninguém mais consegue vender. Clique em Checar agora e o SolSentry avalia o token na hora, no seu navegador, em português simples e com a fonte de cada número. A ronda automática é um extra.",
    liveNow: "Checa qualquer token agora com um clique",
    last: (m) => `última ronda automática há ${m}`,
    late: " · a ronda automática às vezes atrasa; o clique não depende dela",
    sPatrols: "rondas feitas", sTokens: "tokens vigiados", sOpen: "alertas abertos", sTotal: "alertas emitidos",
    askBtn: "Vigiar", checkBtn: "Checar agora", askPh: "Cole o endereço de um token ou carteira Solana",
    askHint: "Checar agora mostra o resultado na hora, nesta página, sem conta. Vigiar pede à sentinela para acompanhar o token (abre um pedido no GitHub, conta grátis) por 10 dias. Só endereço público, nunca frase-semente.",
    askBad: "Isso não parece um endereço Solana.",
    askChecking: "Conferindo…",
    checkVsBase: "Comparado com o ponto de partida, quando a sentinela começou a vigiar.",
    checkFresh: "Leitura ao vivo, ainda sem ponto de partida. Para acompanhar mudanças com o tempo, use Vigiar.",
    checkClear: "Nenhum dos riscos rastreados aparece agora.",
    checkWallet: "Isto é uma carteira. Contas congeladas aparecem abaixo; clique num token para checá-lo.",
    checkWalletOnly: "Isto é uma carteira, não um token. Cole o endereço do token (mint) para checar.",
    checkSolBal: "Saldo SOL",
    checkFrozen: "congelada",
    checkClose: "Fechar",
    checkPowers: "Poderes agora",
    err_bad_address: "Isso não parece um endereço Solana.",
    err_not_found: "Esse endereço não existe na Solana.",
    err_not_mint_or_wallet: "Isso não é um token nem uma carteira comum.",
    err_no_data: "Não deu para ler esse token agora. Tente de novo em instantes.",
    err_rpc_failed: "A leitura on-chain falhou. Tente de novo em instantes.",
    alertsTitle: "Alertas", fAll: "Todos", fOpen: "Abertos", fResolved: "Resolvidos",
    alertsSub: "Cada alerta foi aberto pelo agente sozinho, numa ronda real. Cada número tem link para a fonte.",
    watchTitle: "Em vigia agora", kAll: "Todos", kCore: "Principais", kStable: "Stablecoins", kScout: "Recém-lançados", kUser: "Pedidos",
    watchSub: "Ponto de partida = o que a sentinela viu quando começou a vigiar. Recém-lançados: tokens que acabaram de sair da Pump.fun, vigiados por 72 h, como os que um iniciante compra.",
    logTitle: "Diário de rondas", logSub: "Cada ronda vira um commit no repositório público: dá pra auditar tudo o que o agente fez.",
    howTitle: "Como funciona",
    h1t: "Você clica", h1d: "Cole um token e aperte Checar agora. O resultado sai na hora, no seu navegador, pela API pública do GeckoTerminal (dados on-chain da CoinGecko) e pela Solana. Sem servidor e sem chave.",
    h2t: "O que ela olha", h2d: "Liquidez do pool de saída, poderes de emissão e congelamento, taxa, concentração e quem está comprando ou vendendo. Cada número tem link para a fonte.",
    h3t: "Quer vigiar com o tempo", h3d: "O botão Vigiar pede à sentinela para acompanhar. Ela também reconfere sozinha, algumas vezes por dia, como extra. O clique nunca espera por isso.",
    h4t: "Alerta com fonte", h4d: "Se algo mudou desde o ponto de partida, abre um alerta em PT/EN com cada número citado e rascunhos prontos para X e Telegram. Quando normaliza, marca como resolvido.",
    dataBy: "Dados por", onchain: "Leituras on-chain:", by: "Feito por", hack: "Long Tail Hackathon · trilha AI Agents",
    disclaimer: "O SolSentry não compra, não vende e não move fundos. Não é recomendação financeira. A checagem na hora roda no seu navegador. A ronda automática é um extra e pode atrasar.",
    copyX: "Copiar post X", copyTg: "Copiar Telegram", copied: "Copiado!", source: "fonte", since: "desde",
    open: "aberto", resolved: "resolvido", event: "evento", high: "alto", medium: "atenção",
    liqNow: "Liquidez de saída", priceSince: "Preço desde o início", priceNow: "Preço", top10: "10 maiores donos", sells6: "Compras / vendas 6 h", gt: "GT Score",
    mintAuth: "pode criar tokens", freezeAuth: "pode congelar", fee: "taxa", noPowers: "sem poderes especiais",
    kind: { core: "principal", stable: "stablecoin", scout: "recém-lançado", user: "pedido", position: "posição de carteira" },
    runCols: ["Quando", "Gatilho", "Tokens", "CoinGecko", "RPC", "Novos alertas", "Texto", "Tempo"],
    noAlerts: "Nenhum alerta ainda. A sentinela segue de ronda.",
    walletLine: (a, n, usd) => `Carteira ${a}: ${n} posições vigiadas (${usd})`,
    narrTpl: "texto por modelo fixo", narrLlm: "texto por IA, conferido com os fatos",
    ago: (s) => s < 90 ? "agora" : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`,
    detect: [["Liquidez retirada", "o pool onde você venderia perde 40% numa ronda ou 60% desde o pico"], ["Poder de emissão", "alguém passa a poder criar tokens, ou cria"], ["Poder de congelar", "surge autoridade de congelamento, ou sua conta é congelada"], ["Taxa Token-2022", "taxa de transferência sobe ou é agendada para subir"], ["Poderes novos", "delegado permanente, pausa, hook de transferência"], ["Concentração", "os 10 maiores ganham +10 pontos de fatia"], ["Stablecoin", "preço sai 0,5% de US$ 1"], ["Vendas somem", "compras sem nenhuma venda em 6 h, ou quase ninguém vendendo"]],
  },
  en: {
    navAlerts: "Alerts", navWatch: "On patrol", navLog: "Patrols", navHow: "How it works",
    kicker: "Autonomous agent · Solana · CoinGecko API",
    title: "A sentinel for what you <em>already hold</em> on Solana",
    sub: "Buying is easy. The trouble is what changes afterwards: liquidity disappears, the creator gains a freeze switch, the fee goes up, nobody can sell anymore. Click Check now and SolSentry evaluates the token on the spot, in your browser, in plain words, with the source of every number. The automatic patrol is an extra.",
    liveNow: "Check any token now with one click",
    last: (m) => `last automatic patrol ${m} ago`,
    late: " · the automatic patrol can be delayed; Check now does not wait for it",
    sPatrols: "patrols run", sTokens: "tokens on patrol", sOpen: "open alerts", sTotal: "alerts raised",
    askBtn: "Watch it", checkBtn: "Check now", askPh: "Paste a Solana token or wallet address",
    askHint: "Check now shows the result instantly, on this page, no account needed. Watch it asks the sentinel to keep following the token (opens a GitHub request, free account) for 10 days. Public address only, never a seed phrase.",
    askBad: "That doesn't look like a Solana address.",
    askChecking: "Checking…",
    checkVsBase: "Compared with the starting snapshot, from when the sentinel began watching.",
    checkFresh: "Live reading, no starting snapshot yet. To track changes over time, use Watch it.",
    checkClear: "None of the tracked risks show up right now.",
    checkWallet: "This is a wallet. Frozen accounts are listed below; click a token to check it.",
    checkWalletOnly: "This is a wallet, not a token. Paste the token (mint) address to check it.",
    checkSolBal: "SOL balance",
    checkFrozen: "frozen",
    checkClose: "Close",
    checkPowers: "Powers now",
    err_bad_address: "That doesn't look like a Solana address.",
    err_not_found: "That address does not exist on Solana.",
    err_not_mint_or_wallet: "That is not a token mint or a regular wallet.",
    err_no_data: "Could not read that token right now. Try again in a moment.",
    err_rpc_failed: "The on-chain read failed. Try again in a moment.",
    alertsTitle: "Alerts", fAll: "All", fOpen: "Open", fResolved: "Resolved",
    alertsSub: "Every alert was opened by the agent on its own, during a real patrol. Every number links to its source.",
    watchTitle: "On patrol now", kAll: "All", kCore: "Majors", kStable: "Stablecoins", kScout: "Fresh launches", kUser: "Requests",
    watchSub: "Baseline = what the sentinel saw when it started watching. Fresh launches: tokens that just graduated from Pump.fun, watched for 72 h, like the ones beginners buy.",
    logTitle: "Patrol log", logSub: "Every patrol is a commit in the public repo, so everything the agent did can be audited.",
    howTitle: "How it works",
    h1t: "You click", h1d: "Paste a token and hit Check now. The result appears on the spot, in your browser, from the public GeckoTerminal API (CoinGecko onchain data) and Solana. No server, no key.",
    h2t: "What it looks at", h2d: "Exit-pool liquidity, mint and freeze powers, fee, holder concentration and who is buying or selling. Every number links to its source.",
    h3t: "Watch it over time", h3d: "Watch it asks the sentinel to keep following the token. It also re-checks on its own a couple of times a day, as an extra. The click never waits on that.",
    h4t: "Sourced alert", h4d: "If something changed since the starting snapshot, it opens a PT/EN alert with every number cited and ready X and Telegram drafts. When things normalise, it marks it resolved.",
    dataBy: "Data by", onchain: "Onchain reads:", by: "Built by", hack: "Long Tail Hackathon · AI Agents track",
    disclaimer: "SolSentry never buys, sells or moves funds. Not financial advice. Check now runs in your browser. The automatic patrol is an extra and can be delayed.",
    copyX: "Copy X post", copyTg: "Copy Telegram", copied: "Copied!", source: "source", since: "since",
    open: "open", resolved: "resolved", event: "event", high: "high", medium: "watch",
    liqNow: "Exit liquidity", priceSince: "Price since start", priceNow: "Price", top10: "Top 10 holders", sells6: "Buys / sells 6 h", gt: "GT Score",
    mintAuth: "can mint", freezeAuth: "can freeze", fee: "fee", noPowers: "no special powers",
    kind: { core: "major", stable: "stablecoin", scout: "fresh launch", user: "request", position: "wallet position" },
    runCols: ["When", "Trigger", "Tokens", "CoinGecko", "RPC", "New alerts", "Text", "Time"],
    noAlerts: "No alerts yet. The sentinel is on patrol.",
    walletLine: (a, n, usd) => `Wallet ${a}: ${n} positions on patrol (${usd})`,
    narrTpl: "fixed-template text", narrLlm: "AI text, checked against the facts",
    ago: (s) => s < 90 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`,
    detect: [["Liquidity pulled", "the pool you'd sell into loses 40% in one patrol or 60% from its peak"], ["Mint power", "someone becomes able to mint, or mints"], ["Freeze power", "a freeze authority appears, or your account gets frozen"], ["Token-2022 fee", "transfer fee raised or scheduled to rise"], ["New powers", "permanent delegate, pause, transfer hook"], ["Concentration", "top 10 holders gain 10+ points of supply"], ["Stablecoin", "price drifts 0.5% from $1"], ["Sellers vanish", "buys with zero sells in 6 h, or almost nobody selling"]],
  },
};

let lang = (["pt", "en"].includes(new URLSearchParams(location.search).get("lang")) && new URLSearchParams(location.search).get("lang")) || localStorage.getItem("ss-lang") || (navigator.language?.startsWith("pt") ? "pt" : "en");
let D = { status: null, alerts: [], tokens: [], runs: [], state: { tokens: {}, wallets: {} } };
let alertFilter = "all", kindFilter = "all";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
const L = () => I18N[lang];
// PT shows 1.970 / 2,5% instead of 1,970 / 2.5% (display only; the data keeps one format).
const loc = (t) => (lang === "pt" ? String(t ?? "").replace(/(\d)([.,])(?=\d)/g, (m, d, sep) => d + (sep === "." ? "," : ".")) : String(t ?? ""));
const nf = (n, o = {}) => (n == null || !Number.isFinite(n) ? "—" : n.toLocaleString(lang === "pt" ? "pt-BR" : "en-US", o));
const usd = (n) => n == null || !Number.isFinite(n) ? "—" : Math.abs(n) >= 1e6 ? `$${nf(n / 1e6, { maximumFractionDigits: 2 })}M` : Math.abs(n) >= 1 ? `$${nf(n, { maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 })}` : `$${n.toPrecision(3)}`;
const short = (a) => a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "";
const ago = (t) => L().ago((Date.now() - t) / 1000);

async function load() {
  const q = `?t=${Math.floor(Date.now() / 60000)}`;
  const get = (f, d) => fetch(`data/${f}${q}`).then((r) => (r.ok ? r.json() : d)).catch(() => d);
  [D.status, D.alerts, D.tokens, D.runs, D.state] = await Promise.all([get("status.json", null), get("alerts.json", []), get("tokens.json", []), get("runs.json", []), get("state.json", { tokens: {}, wallets: {} })]);
  render();
}

function render() {
  document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => { const v = L()[el.dataset.i18n]; if (typeof v === "string") el.innerHTML = v; });
  document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
  $("#askInput").placeholder = L().askPh;
  renderLive(); renderStats(); renderAlerts(); renderTokens(); renderRuns();
  $("#detectList").innerHTML = L().detect.map(([a, b]) => `<div><b>${esc(a)}</b> — ${esc(b)}</div>`).join("");
  if (location.hash.startsWith("#a-")) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

function renderLive() {
  const s = D.status;
  if (!s) { $("#liveText").textContent = L().liveNow; return; }
  const ageMs = Date.now() - s.lastPatrol;
  const late = Number.isFinite(s.lastPatrol) && ageMs > 16 * 3600e3;
  $(".pulse").classList.toggle("late", late);
  const auto = Number.isFinite(s.lastPatrol) ? L().last(L().ago(ageMs / 1000)) : "";
  $("#liveText").textContent = L().liveNow + (auto ? " · " + auto : "") + (late ? L().late : "");
}

function renderStats() {
  const s = D.status || {};
  const box = (n, l) => `<div class="stat"><b>${nf(n)}</b><span>${esc(l)}</span></div>`;
  $("#stats").innerHTML = box(s.patrols, L().sPatrols) + box(s.tokens, L().sTokens) + box(s.openAlerts, L().sOpen) + box(s.alertsTotal, L().sTotal);
}

function tokIcon(img, sym) {
  const u = safeUrl(img);
  return u ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<i aria-hidden="true"></i>`;
}

function renderAlerts() {
  const list = D.alerts.filter((a) => alertFilter === "all" || (alertFilter === "open" ? a.status === "open" || a.status === "event" : a.status === "resolved"));
  if (!list.length) { $("#alertList").innerHTML = `<div class="empty">${esc(L().noAlerts)}</div>`; return; }
  $("#alertList").innerHTML = list.slice(0, 60).map((a) => {
    const st = a.status === "resolved" ? "resolved" : a.severity;
    const facts = a.facts.map((f) => {
      const page = safeUrl(f.source?.page), doc = safeUrl(f.source?.doc);
      const host = page ? new URL(page).hostname.replace("www.", "") : "";
      return `<tr><td>${esc(f[lang])}</td><td>${esc(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(f.value) ? f.value : loc(f.value))}</td><td>${page ? `<a href="${esc(page)}" target="_blank" rel="noopener" title="${esc(f.source.endpoint)}">${esc(host)} ↗</a>` : ""}${doc ? ` · <a href="${esc(doc)}" target="_blank" rel="noopener" title="${esc(f.source.endpoint)}">API</a>` : ""}</td></tr>`;
    }).join("");
    return `<article class="alert ${esc(st)}" id="${esc(a.id)}">
      <div class="a-top"><span class="tok">${tokIcon(a.image, a.symbol)}${esc(a.symbol)}</span>
        <span class="badge ${esc(st)}">${esc(a.status === "resolved" ? L().resolved : L()[a.severity])}</span>
        <span class="when">${esc(ago(a.t))}${a.resolvedAt ? ` · ${esc(L().resolved)} ${esc(ago(a.resolvedAt))}` : ""}</span></div>
      <h3>${esc(loc(a.headline[lang]))}</h3><p>${esc(loc(a.body[lang]))}</p>
      <table class="facts">${facts}</table>
      <div class="a-foot"><button class="ghost" data-copy="x" data-id="${esc(a.id)}">${esc(L().copyX)}</button><button class="ghost" data-copy="tg" data-id="${esc(a.id)}">${esc(L().copyTg)}</button>
      <span class="narr">${esc(a.narrator === "template" ? L().narrTpl : L().narrLlm)} · <a href="https://solscan.io/token/${esc(a.mint)}" target="_blank" rel="noopener">${esc(short(a.mint))}</a></span></div>
    </article>`;
  }).join("");
}

function spark(hist) {
  const pts = (hist || []).filter((h) => Number.isFinite(h[1]));
  if (pts.length < 2) return "";
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const path = pts.map((p, i) => `${i ? "L" : "M"}${((p[0] - x0) / (x1 - x0 || 1) * 240).toFixed(1)},${(36 - (p[1] - y0) / (y1 - y0 || 1) * 32).toFixed(1)}`).join("");
  const dn = ys[ys.length - 1] < ys[0];
  return `<svg class="spark" viewBox="0 0 240 40" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="${dn ? "#ff5d6c" : "#d4af37"}" stroke-width="2"/></svg>`;
}

function renderTokens() {
  const ws = D.status?.walletsView || [];
  $("#wallets").innerHTML = ws.map((w) => `<div class="wallet">🛡️ ${esc(L().walletLine(short(w.address), w.positions?.length ?? 0, usd(w.totalUsd)))} · <a href="https://solscan.io/account/${esc(w.address)}" target="_blank" rel="noopener">Solscan ↗</a></div>`).join("");
  const order = { alert: 0, watch: 1, calm: 2 };
  const list = D.tokens.filter((t) => kindFilter === "all" || t.kind === kindFilter || (kindFilter === "user" && t.kind === "position"))
    .sort((a, b) => order[a.status] - order[b.status] || (b.now?.liquidityUsd || 0) - (a.now?.liquidityUsd || 0));
  $("#tokenGrid").innerHTML = list.map((t) => {
    const n = t.now || {}, b = t.base || {};
    const liqCh = b.liquidityUsd ? (n.liquidityUsd / b.liquidityUsd - 1) * 100 : null;
    const pCh = b.priceUsd ? (n.priceUsd / b.priceUsd - 1) * 100 : null;
    const sg = (v) => v == null || !Number.isFinite(v) ? "" : `<small class="${v < 0 ? "down" : "up"}"> ${v > 0 ? "+" : ""}${nf(v, { maximumFractionDigits: 1 })}%</small>`;
    const pw = [];
    if (n.mintAuthority) pw.push(`<em class="warn">${esc(L().mintAuth)}</em>`);
    if (n.freezeAuthority) pw.push(`<em class="warn">${esc(L().freezeAuth)}</em>`);
    if (n.feeBps) pw.push(`<em class="warn">${esc(L().fee)} ${nf(n.feeBps / 100, { maximumFractionDigits: 2 })}%</em>`);
    (n.powers || []).forEach((p) => pw.push(`<em class="warn">${esc(p)}</em>`));
    if (!pw.length) pw.push(`<em>${esc(L().noPowers)}</em>`);
    return `<div class="card"><span class="dot ${esc(t.status)}"></span>
      <div class="tok">${tokIcon(t.image, t.symbol)}<a href="https://www.geckoterminal.com/solana/tokens/${esc(t.mint)}" target="_blank" rel="noopener">${esc(t.symbol || short(t.mint))}</a> <span class="badge kind">${esc(L().kind[t.kind] || t.kind)}</span></div>
      <div class="src">${esc(L().since)} ${esc(ago(t.baseAt || t.addedAt))}${n.pool ? ` · ${esc(n.pool.name)}` : ""}</div>
      <div class="kv"><span>${esc(L().liqNow)}</span><b>${usd(n.liquidityUsd)}${sg(liqCh)}</b>
      <span>${esc(L().priceSince)}</span><b>${usd(n.priceUsd)}${sg(pCh)}</b>
      <span>${esc(L().top10)}</span><b>${n.top10Pct != null ? nf(n.top10Pct, { maximumFractionDigits: 1 }) + "%" : "—"}</b>
      <span>${esc(L().sells6)}</span><b>${n.h6 ? `${nf(n.h6.buys)} / ${nf(n.h6.sells)}` : "—"}</b></div>
      <div class="pw">${pw.join("")}</div>${spark(t.hist)}
      <div class="row-btn"><button type="button" class="ghost" data-check="${esc(t.mint)}">${esc(L().checkBtn)}</button></div></div>`;
  }).join("");
}

function renderRuns() {
  const c = L().runCols;
  $("#runTable").innerHTML = `<tr>${c.map((x) => `<th>${esc(x)}</th>`).join("")}</tr>` + D.runs.slice(0, 24).map((r) => `<tr>
    <td>${esc(new Date(r.t).toLocaleString(lang === "pt" ? "pt-BR" : "en-US", { dateStyle: "short", timeStyle: "short" }))}</td><td>${esc(r.trigger)}</td><td>${nf(r.tokens)}</td>
    <td>${nf(r.coingeckoCalls)}</td><td>${nf(r.rpcCalls)}</td><td>${r.opened.length ? r.opened.map((id) => `<a href="#${esc(id)}">${esc(id.split("-").slice(2).join(" "))}</a>`).join(", ") : "—"}</td>
    <td>${r.llm?.used ? `IA ${r.llm.used}` : "template"}</td><td>${nf(r.ms / 1000, { maximumFractionDigits: 1 })} s</td></tr>`).join("");
}

function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); setTimeout(() => el.classList.remove("on"), 1400); }

function openWatch(v) {
  const url = `https://github.com/${REPO}/issues/new?template=watch.yml&title=${encodeURIComponent("[watch] " + v)}&address=${encodeURIComponent(v)}`;
  window.open(url, "_blank", "noopener");
}

function memoryFor(mint) {
  const s = D.state?.tokens?.[mint];
  if (!s?.base) return null;
  return { base: s.base, prev: s.prev || null, peakLiq: s.peakLiq };
}

function factRows(facts) {
  return (facts || []).map((f) => {
    const page = safeUrl(f.source?.page), doc = safeUrl(f.source?.doc);
    const host = page ? new URL(page).hostname.replace("www.", "") : "";
    const val = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(f.value) ? f.value : loc(f.value);
    return `<tr><td>${esc(f[lang])}</td><td>${esc(val)}</td><td>${page ? `<a href="${esc(page)}" target="_blank" rel="noopener">${esc(host)} ↗</a>` : ""}${doc ? ` · <a href="${esc(doc)}" target="_blank" rel="noopener">API</a>` : ""}</td></tr>`;
  }).join("");
}

function renderCheck(r) {
  const box = $("#checkResult");
  box.hidden = false;
  const close = `<button type="button" class="ghost" data-closecheck="1">${esc(L().checkClose)}</button>`;
  if (!r.ok) {
    box.innerHTML = `<div class="cr-top"><h3>${esc(L().checkBtn)}</h3>${close}</div><p class="cr-err">${esc(L()["err_" + r.error] || L().err_no_data)}</p>`;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  if (r.kind === "wallet") {
    const sol = Number.isFinite(r.sol) ? `${nf(r.sol, { maximumFractionDigits: 4 })} SOL` : "—";
    const solLine = `<p class="cr-note"><b>${esc(L().checkSolBal)}:</b> ${esc(sol)}</p>`;
    if (r.accountsUnavailable || r.accounts == null) {
      box.innerHTML = `<div class="cr-top"><h3>${esc(short(r.address))}</h3>${close}</div>
        ${solLine}
        <p class="cr-note">${esc(L().checkWalletOnly)}</p>
        <div class="a-foot"><a href="https://solscan.io/account/${esc(r.address)}" target="_blank" rel="noopener">Solscan ↗</a></div>`;
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    const rows = r.accounts.slice(0, 16).map((a) => `<div>
      <code>${esc(short(a.mint))}</code>
      <span>${esc(nf(a.amount, { maximumFractionDigits: 4 }))}</span>
      ${a.frozen ? `<span class="badge high">${esc(L().checkFrozen)}</span>` : ""}
      <button type="button" class="ghost" data-check="${esc(a.mint)}">${esc(L().checkBtn)}</button>
      <a href="https://solscan.io/token/${esc(a.mint)}" target="_blank" rel="noopener">Solscan ↗</a>
    </div>`).join("") || `<div class="empty">${esc("—")}</div>`;
    box.innerHTML = `<div class="cr-top"><h3>${esc(short(r.address))}</h3>${close}</div>
      ${solLine}
      <p class="cr-note">${esc(L().checkWallet)}</p>
      <div class="wallet-rows">${rows}</div>`;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  const n = r.cur || {};
  const conditions = r.conditions || [];
  const pw = [];
  if (n.mint?.mintAuthority) pw.push(`<em class="warn">${esc(L().mintAuth)}</em>`);
  if (n.mint?.freezeAuthority) pw.push(`<em class="warn">${esc(L().freezeAuth)}</em>`);
  if (n.mint?.feeBps) pw.push(`<em class="warn">${esc(L().fee)} ${nf(n.mint.feeBps / 100, { maximumFractionDigits: 2 })}%</em>`);
  (n.mint?.powers || []).forEach((x) => pw.push(`<em class="warn">${esc(x)}</em>`));
  if (!pw.length) pw.push(`<em>${esc(L().noPowers)}</em>`);
  const condHtml = conditions.length
    ? conditions.map((c) => `<article class="alert ${esc(c.severity)}"><div class="a-top"><span class="badge ${esc(c.severity)}">${esc(L()[c.severity] || c.severity)}</span></div><table class="facts">${factRows(c.facts)}</table></article>`).join("")
    : `<p class="cr-note">${esc(L().checkClear)}</p>`;
  const gt = n.info?.gtScore != null ? nf(n.info.gtScore, { maximumFractionDigits: 0 }) : "—";
  box.innerHTML = `<div class="cr-top">
      <span class="tok">${tokIcon(n.image, n.symbol)}${esc(n.symbol || short(r.address))}</span>
      <b>${esc(n.name || "")}</b>${close}
    </div>
    <p class="cr-note">${esc(r.comparedToBaseline ? L().checkVsBase : L().checkFresh)}</p>
    <div class="kv"><span>${esc(L().liqNow)}</span><b>${usd(n.pool?.reserveUsd)}</b>
      <span>${esc(L().priceNow)}</span><b>${usd(n.priceUsd)}</b>
      <span>${esc(L().top10)}</span><b>${n.info?.top10Pct != null ? nf(n.info.top10Pct, { maximumFractionDigits: 1 }) + "%" : "—"}</b>
      <span>${esc(L().sells6)}</span><b>${n.pool?.h6 ? `${nf(n.pool.h6.buys)} / ${nf(n.pool.h6.sells)}` : "—"}</b>
      <span>${esc(L().gt)}</span><b>${esc(gt)}</b></div>
    <div class="pw">${pw.join("")}</div>
    ${condHtml}
    <div class="a-foot" style="margin-top:10px">
      <button type="button" class="ghost" data-watch="${esc(r.address)}">${esc(L().askBtn)}</button>
      <a href="https://www.geckoterminal.com/solana/tokens/${esc(r.address)}" target="_blank" rel="noopener">GeckoTerminal ↗</a>
      <a href="https://solscan.io/token/${esc(r.address)}" target="_blank" rel="noopener">Solscan ↗</a>
    </div>`;
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function runCheck(addr, btn) {
  const v = String(addr || "").trim();
  if (!isBase58Address(v)) { toast(L().askBad); return; }
  const buttons = [btn, $("#checkBtn"), $("#watchBtn")].filter(Boolean);
  buttons.forEach((b) => { b.disabled = true; });
  if (btn) btn.dataset._old = btn.textContent;
  if ($("#checkBtn")) $("#checkBtn").textContent = L().askChecking;
  try {
    const r = await checkAddress(v, memoryFor(v));
    renderCheck(r);
  } catch (e) {
    renderCheck({ ok: false, error: "rpc_failed" });
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
    if ($("#checkBtn")) $("#checkBtn").textContent = L().checkBtn;
  }
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.lang) { lang = b.dataset.lang; localStorage.setItem("ss-lang", lang); render(); }
  if (b.dataset.f) { alertFilter = b.dataset.f; document.querySelectorAll("#alertFilter button").forEach((x) => x.classList.toggle("on", x === b)); renderAlerts(); }
  if (b.dataset.k) { kindFilter = b.dataset.k; document.querySelectorAll("#kindFilter button").forEach((x) => x.classList.toggle("on", x === b)); renderTokens(); }
  if (b.dataset.copy) {
    const a = D.alerts.find((x) => x.id === b.dataset.id);
    const txt = loc(b.dataset.copy === "x" ? a.drafts.x[lang] : a.drafts.telegram[lang]);
    try { await navigator.clipboard.writeText(txt); toast(L().copied); } catch { prompt("", txt); }
  }
  if (b.dataset.check) runCheck(b.dataset.check, b);
  if (b.dataset.watch) { const v = b.dataset.watch; $("#askInput").value = v; openWatch(v); }
  if (b.dataset.closecheck) { $("#checkResult").hidden = true; $("#checkResult").innerHTML = ""; }
});

$("#askForm").addEventListener("submit", (e) => {
  e.preventDefault();
  runCheck($("#askInput").value.trim(), $("#checkBtn"));
});

$("#watchBtn").addEventListener("click", () => {
  const v = $("#askInput").value.trim();
  if (!isBase58Address(v)) { toast(L().askBad); return; }
  openWatch(v);
});

load();
if (!new URLSearchParams(location.search).has("shot")) { setInterval(load, 60_000); setInterval(renderLive, 20_000); }
