# 🛡️ SolSentry: a sentinel for what you already hold on Solana

**Live:** https://jackmaster99.github.io/solsentry/ · **Track:** Long Tail, AI Agents with CoinGecko Data · by [@jackmaster273](https://x.com/jackmaster273)

Buying a Solana token takes one click. What hurts beginners is what changes **after** they buy: the liquidity they would sell into is pulled, the creator switches on a mint or freeze power, a Token-2022 fee goes up, or buyers keep coming while nobody manages to sell.

SolSentry is an **autonomous agent** that watches tokens and wallets for those changes. Every 15 minutes it patrols on its own with no server and nobody pressing a button. It reads the CoinGecko API and the Solana chain, compares what it sees with the moment it started watching, and opens a **sourced alert in Portuguese and English** when something material changes. When the problem goes away, it closes the alert as *resolved*. Each alert comes with ready-to-paste X and Telegram drafts.

> It never buys, sells or moves funds. It watches, explains and cites.

| Hero + live alerts (PT) | One alert, every number sourced (EN) |
|---|---|
| ![](docs/screenshots/01-hero-alerts-pt.png) | ![](docs/screenshots/02-alert-sources-en.png) |
| **On patrol: baseline vs now (EN)** | **Mobile (PT)** |
| ![](docs/screenshots/03-on-patrol-en.png) | ![](docs/screenshots/04-mobile-pt.png) |

## What the agent does on its own

Each patrol is `node agent/run.mjs`, run by GitHub Actions on a 15-minute cron:

1. **Wallets:** for each watched wallet, it reads every SPL and Token-2022 account straight from Solana, prices the holdings with CoinGecko and puts the 8 largest positions on patrol. When the user sells a position, that position leaves the patrol.
2. **Scout cohort:** it keeps up to 6 fresh **Pump.fun graduates** (PumpSwap pools 1 to 8 h old, found with the megafilter) on patrol for 72 h. These are exactly the tokens a beginner tends to have just bought, and they give the sentry real "after you bought" events to catch.
3. **Observe:** it batches CoinGecko calls (tokens/multi, pools/multi, plus token info once an hour). Solana mint accounts come in one `getMultipleAccounts` call.
4. **Detect:** pure, unit-tested rules compare *baseline → previous patrol → now*. See the detector table below.
5. **Explain:** a fixed PT/EN template is always produced. The agent can also ask a free, keyless AI endpoint (Pollinations by default, any OpenAI-compatible URL via `LLM_URL`) for friendlier wording. (GitHub Models, the first choice, was retired by GitHub on 30 Jul 2026.) That text is **rejected unless every number in it is already in the facts**, and it is also rejected if it gives buy or sell advice. Each alert shows which writer produced it.
6. **Publish:** the results are committed to `docs/data/*.json`, which serves as both the public audit log and the website's data. GitHub Pages redeploys after each commit.

Alerts are **stateful**. A condition alerts once when it appears, stays *open* while it is true and becomes *resolved* when it clears, so the agent does not spam the same warning every 15 minutes.

### Detectors (SolSentry's own rules, not CoinGecko fields)

| Alert | Fires when | Data |
|---|---|---|
| Liquidity pulled | The exit pool (the same pool over time) loses ≥ 40% in one patrol, or falls ≥ 60% below its peak since watching started. Only pools that were ≥ $5k count. It is **high** severity under $10k. | pools/multi |
| Mint authority set / tokens minted | No authority at baseline and one now, or supply up ≥ 0.5% between patrols while the authority is live | Solana mint account |
| Freeze authority set | A freeze authority appears after the baseline | Solana mint account |
| Account frozen | A token account of a watched wallet is `frozen` | Solana token accounts |
| Fee raised / fee scheduled | The Token-2022 transfer fee goes up, or a higher `newerTransferFee` is scheduled for a future epoch | Solana mint account + epoch |
| New power / paused | A permanent delegate, transfer hook, pausable or default-frozen extension appears, or the token is paused | Solana mint account |
| Concentration up | The top 10 holders' share rises ≥ 10 percentage points vs the baseline | token info (holders) |
| Stablecoin depeg | USDC, USDT or PYUSD is ≥ 0.5% from $1 (high at 2%) | tokens/multi |
| Sells dried up | ≥ 8 buys and 0 sells in 6 h on the exit pool | pools/multi |
| Few sellers | ≥ 200 distinct buyers in 6 h, but distinct sellers ≤ 2% of that | pools/multi |
| Market silent | 0 trades in 24 h when there were ≥ 20 at baseline | pools/multi |
| Sharp drop | Price −40% or worse in 1 h (context) | pools/multi |

Powers that already existed when watching started, such as USDC's freeze authority or PYUSD's permanent delegate, are shown on the token card as *known powers*. They are not raised as alerts. SolSentry reports **changes**.

**Fake-pool protection.** The exit pool is the deepest pool among those that actually trade (≥ 5% of the busiest pool's 24 h volume). Its reserve is capped at the token-level reserve, so a junk pool reporting billions of dollars cannot hide a rug. If the watched token is the **quote** side of the pool, for example USDC in SOL/USDC, buys and sells are flipped and the price comes from that token's side.

## "Watch this": how a user asks

There is no server. The site's "Watch it" box checks that the input is a base58 address and opens a prefilled **GitHub issue** (template `[watch]`). The same workflow picks up the issue and checks the address on Solana, so mints and wallets are told apart and anything else is rejected. It adds the address to the watchlist and runs a patrol right away. It then **replies on the issue with the baseline**, and from then on the address is patrolled every 15 minutes for 10 days.

I chose this over querying from the browser for three reasons. The CoinGecko key never has to reach the browser. Every request and every answer stays public and auditable. And watching an address needs memory across time, which a browser tab doesn't have. The issue text is treated as untrusted: only base58 addresses are extracted (at most 3), it goes to the script through environment variables (never interpolated into shell), and there are caps of 45 tokens and 6 wallets.

## How CoinGecko API is used

All calls run **server-side** in GitHub Actions. The key is a repository secret. It never goes to the browser or the repo, and the site only reads the published JSON.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Price, FDV, total reserve and volume for every watched token (30 per call), and pricing wallet holdings |
| `GET /onchain/networks/solana/pools/multi/{addresses}` | The exit pool of every token in one call: reserve, buys, sells, buyers and sellers (1 h / 6 h / 24 h), 1 h price change. This drives the liquidity, sell-side and crash detectors |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Choosing the exit pool (refreshed every 6 h) |
| `GET /onchain/networks/solana/tokens/{address}/info` | Holder count, top-10 share, GT score (hourly). This drives the concentration detector |
| `GET /onchain/pools/megafilter` (Analyst) | The scout cohort: fresh PumpSwap pools, 1 to 8 h old, ≥ $15k liquidity, sorted by volume |

A typical patrol makes **2 to about 35 CoinGecko calls** for about 15 tokens, depending on whether hourly or 6-hourly refreshes are due. Every number on the site and in every alert links to a public GeckoTerminal page and to the API doc of the endpoint it came from, and the footer reads **"Data by CoinGecko API"**.

## How Solana is used

SolSentry reads the chain directly through public JSON-RPC. Two endpoints are tried in order, and no key is needed.

- `getMultipleAccounts` (jsonParsed) on all watched **mints** every patrol: mint and freeze authority, supply, Token-2022 extensions (`transferFeeConfig` with the current fee and any **scheduled** future fee, `permanentDelegate`, `transferHook`, `pausableConfig`, `defaultAccountState`).
- `getEpochInfo` to tell whether a newer transfer fee is already in force or still scheduled.
- `getTokenAccountsByOwner` for both the SPL Token and Token-2022 programs on watched **wallets**: holdings, plus each account's `frozen` state.
- `getAccountInfo` to classify a requested address as a mint, a wallet or something else.

Alert facts from the chain link to Solscan.

## Run it yourself

Requirements: Node 20 or later. There are no npm dependencies.

```bash
git clone https://github.com/jackmaster99/solsentry && cd solsentry
cp .env.example .env            # put your CoinGecko API key in .env
set -a; . ./.env; set +a
npm test                        # 20 unit tests: detectors, parsing, grounding check, scout, watch requests
npm run patrol                  # one patrol: updates docs/data/*.json
npm run serve                   # open http://localhost:8080
```

To make it autonomous in your own fork:

1. Add the repository secret `COINGECKO_API_KEY` (Settings → Secrets → Actions).
2. Turn on Pages from the `main` branch, `/docs` folder.
3. The workflow `.github/workflows/patrol.yml` runs every 15 minutes, on demand (Run workflow), and on every `[watch]` issue. It needs the `contents: write` and `issues: write` permissions, which are already declared. No AI key is required: without the AI endpoint the templates are used.

To ask for a watch, open an issue with the "Watch a token or wallet" template, or use the box on the site.

### Honest limits

- **GitHub cron is best-effort.** Scheduled runs often start 5 to 30 minutes late, and are occasionally skipped under load. The site shows the time of the last patrol and says when it is late. The 15-minute rhythm is a target, not a guarantee, so SolSentry is a watchdog, not a stop-loss.
- CoinGecko's onchain data refreshes about every minute, and holder data more slowly, so the agent sees changes with that delay.
- Thresholds are heuristics, and a "few sellers" pattern can also come from bot or market-maker activity. The alert describes what the data shows and never guesses a cause.
- The scout cohort is a sample of fresh launches, not every launch.

## Built during the hackathon

All code in this repository was written from **3 Dec 2026**, inside the Long Tail window (1 to 15 Dec). It is a separate project from the author's other entries, which are a one-shot sell checker and a market census. SolSentry's core is the **agent that keeps watching over time and acts on its own**.

## Repository map

```
agent/run.mjs            one patrol: wallets → scout → observe → detect → explain → publish
agent/observe.mjs        CoinGecko batching, exit-pool choice, pool side handling
agent/detect.mjs         pure detectors + open/resolve diff
agent/narrate.mjs        PT/EN templates, optional AI wording + grounding check, X/Telegram drafts
agent/rpc.mjs            Solana RPC with fallback, mint/Token-2022 parsing, wallet accounts
agent/scout.mjs          fresh PumpSwap graduates via megafilter
agent/watch-request.mjs  issue → validated watch → baseline reply
docs/                    the static site (GitHub Pages) + data/*.json written by the agent
tests/                   node:test suites
```

Data by [CoinGecko API](https://www.coingecko.com/en/api). Onchain reads via Solana RPC. MIT license. Not financial advice.
