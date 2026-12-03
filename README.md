# 🛡️ SolSentry: a sentinel for what you already hold on Solana

**Live:** https://jackmaster99.github.io/solsentry/ · **Track:** Long Tail, AI Agents with CoinGecko Data · by [@jackmaster273](https://x.com/jackmaster273)

Buying a Solana token takes one click. What hurts beginners is what changes **after** they buy: the liquidity they would sell into is pulled, the creator switches on a mint or freeze power, a Token-2022 fee goes up, or buyers keep coming while nobody manages to sell.

SolSentry lets you **check any token now with one click**. The check runs in your browser: it reads the public GeckoTerminal API (CoinGecko's onchain data, no key in the page) and the Solana chain, then applies the same risk rules the agent uses. There is no server and no secret in the client.

An **autonomous agent** also watches tokens and wallets over time, as an extra. It re-checks on its own a couple of times a day (GitHub Actions; the schedule is best-effort and the click never waits on it), compares what it sees with the moment it started watching, and opens a **sourced alert in Portuguese and English** when something material changes. When the problem goes away, it closes the alert as *resolved*. Each alert comes with ready-to-paste X and Telegram drafts.

> It never buys, sells or moves funds. It watches, explains and cites.

| Hero + live alerts (PT) | One alert, every number sourced (EN) |
|---|---|
| ![](docs/screenshots/01-hero-alerts-pt.png) | ![](docs/screenshots/02-alert-sources-en.png) |
| **On patrol: baseline vs now (EN)** | **Mobile (PT)** |
| ![](docs/screenshots/03-on-patrol-en.png) | ![](docs/screenshots/04-mobile-pt.png) |

## What the agent does on its own

Each patrol is `node agent/run.mjs`, run by GitHub Actions twice a day, or on demand, or when someone opens a `[watch]` issue:

1. **Wallets:** for each watched wallet, it reads every SPL and Token-2022 account straight from Solana, prices the holdings with CoinGecko and puts the 8 largest positions on patrol. When the user sells a position, that position leaves the patrol.
2. **Scout cohort:** it keeps up to 6 fresh **Pump.fun graduates** (PumpSwap pools 1 to 8 h old, found with the megafilter) on patrol for 72 h. These are exactly the tokens a beginner tends to have just bought, and they give the sentry real "after you bought" events to catch.
3. **Observe:** it batches CoinGecko calls (tokens/multi, pools/multi, plus token info once an hour). Solana mint accounts come in one `getMultipleAccounts` call.
4. **Detect:** pure, unit-tested rules compare *baseline → previous patrol → now*. See the detector table below.
5. **Explain:** a fixed PT/EN template is always produced. The agent can also ask a free, keyless AI endpoint (Pollinations by default, any OpenAI-compatible URL via `LLM_URL`) for friendlier wording. (GitHub Models, the first choice, was retired by GitHub on 30 Jul 2026.) That text is **rejected unless every number in it is already in the facts**, and it is also rejected if it gives buy or sell advice. Each alert shows which writer produced it.
6. **Publish:** the results are committed to `docs/data/*.json`, which serves as both the public audit log and the website's data. GitHub Pages redeploys after each commit.

Alerts are **stateful**. A condition alerts once when it appears, stays *open* while it is true and becomes *resolved* when it clears, so the agent does not spam the same warning on every patrol.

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

## Check now, and "Watch this"

**Check now** is the main action. You paste a mint (or a wallet) and click. The site fetches live price and pool data from the public GeckoTerminal API (`api.geckoterminal.com`, CoinGecko's onchain data, CORS-enabled, no key) and mint/freeze authority, supply and Token-2022 fees from a public Solana RPC. It then runs the same detectors the agent uses. If the token is already on the watch list, the check is compared with the published baseline; otherwise you get a live snapshot of risks that are visible right now. Nothing secret is shipped to the browser, and this path does not depend on GitHub Actions.

**Watch it** is how a token or wallet gets memory over time. The button checks that the input is a base58 address and opens a prefilled **GitHub issue** (template `[watch]`). The same workflow picks up the issue and checks the address on Solana, so mints and wallets are told apart and anything else is rejected. It adds the address to the watchlist, runs a patrol right away, and **replies on the issue with the baseline**. User tokens stay on the list for 10 days. The automatic patrol also re-checks the list a couple of times a day, as an extra.

The issue text is treated as untrusted: only base58 addresses are extracted (at most 3), it goes to the script through environment variables (never interpolated into shell), and there are caps of 45 tokens and 6 wallets.

## How CoinGecko API is used

**Check now** (in the browser) calls the public GeckoTerminal API at `https://api.geckoterminal.com/api/v2` (CoinGecko's onchain data, no key). It uses `GET /networks/solana/tokens/{address}`, `GET /networks/solana/tokens/{address}/pools` and `GET /networks/solana/tokens/{address}/info`. These are the public counterparts of the Pro onchain endpoints below. That is how a visitor gets a live reading without a server and without ever seeing the CoinGecko key.

The **autonomous patrol** still runs **server-side** in GitHub Actions, with the Pro API. The key is a repository secret. It never goes to the browser or the repo. The site also reads the JSON the agent publishes after each patrol.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Price, FDV, total reserve and volume for every watched token (30 per call), and pricing wallet holdings |
| `GET /onchain/networks/solana/pools/multi/{addresses}` | The exit pool of every token in one call: reserve, buys, sells, buyers and sellers (1 h / 6 h / 24 h), 1 h price change. This drives the liquidity, sell-side and crash detectors |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Choosing the exit pool (refreshed every 6 h) |
| `GET /onchain/networks/solana/tokens/{address}/info` | Holder count, top-10 share, GT score (hourly). This drives the concentration detector |
| `GET /onchain/pools/megafilter` (Analyst) | The scout cohort: fresh PumpSwap pools, 1 to 8 h old, ≥ $15k liquidity, sorted by volume |

A typical patrol makes **2 to about 35 CoinGecko calls** for about 15 tokens, depending on whether hourly or 6-hourly refreshes are due. Every number on the site and in every alert links to a public GeckoTerminal page and to the API doc of the endpoint it came from, and the footer reads **"Data by CoinGecko API"**.

## How Solana is used

SolSentry reads the chain directly through public JSON-RPC. Two endpoints are tried in order, and no key is needed. **Check now** uses the same public RPCs from the browser (they allow CORS): `getAccountInfo` to classify the address and parse a mint, `getEpochInfo` for scheduled Token-2022 fees, and `getTokenAccountsByOwner` when the address is a wallet. The patrol uses the same methods in batch, as below.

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
npm test                        # 25 unit tests: detectors, in-browser check rules, parsing, grounding check, scout, watch requests
npm run patrol                  # one patrol: updates docs/data/*.json
npm run serve                   # open http://localhost:8080
```

To make it autonomous in your own fork:

1. Add the repository secret `COINGECKO_API_KEY` (Settings → Secrets → Actions).
2. Turn on Pages from the `main` branch, `/docs` folder.
3. The workflow `.github/workflows/patrol.yml` runs twice a day (`17 11,23 * * *` UTC), on demand (Run workflow), and on every `[watch]` issue. It needs the `contents: write` and `issues: write` permissions, which are already declared. No AI key is required: without the AI endpoint the templates are used. Check now on the site does not use this workflow.

To check a token, open the site and click **Check now**. To ask for a watch, open an issue with the "Watch a token or wallet" template, or use **Watch it** on the site.

### Honest limits

- **Check now** depends on the public GeckoTerminal API and a public Solana RPC being reachable from the browser. If one of them is down or rate-limits the request, the page says so; it does not invent numbers.
- **GitHub cron is best-effort**, and the automatic patrol is only an extra. Scheduled runs can start late or be skipped under load. The site shows the time of the last automatic patrol. Check now does not wait for it. SolSentry is a watchdog, not a stop-loss.
- CoinGecko's onchain data refreshes about every minute, and holder data more slowly, so the agent sees changes with that delay.
- Thresholds are heuristics, and a "few sellers" pattern can also come from bot or market-maker activity. The alert describes what the data shows and never guesses a cause.
- The scout cohort is a sample of fresh launches, not every launch.

## Built during the hackathon

All code in this repository was written from **3 Dec 2026**, inside the Long Tail window (1 to 15 Dec). It is a separate project from the author's other entries, which are a one-shot sell checker and a market census. SolSentry's core is **Check now**, plus the **agent that also keeps watching over time and acts on its own**.

## Repository map

```
agent/run.mjs            one patrol: wallets → scout → observe → detect → explain → publish
agent/observe.mjs        CoinGecko batching, exit-pool choice, pool side handling
agent/detect.mjs         pure detectors + open/resolve diff
agent/narrate.mjs        PT/EN templates, optional AI wording + grounding check, X/Telegram drafts
agent/rpc.mjs            Solana RPC with fallback, mint/Token-2022 parsing, wallet accounts
agent/scout.mjs          fresh PumpSwap graduates via megafilter
agent/watch-request.mjs  issue → validated watch → baseline reply
docs/check.mjs           in-browser Check now (public GeckoTerminal + Solana RPC, no key)
docs/lib/                shared detectors, pool helpers and mint parsing (used by the agent too)
docs/                    the static site (GitHub Pages) + data/*.json written by the agent
tests/                   node:test suites
```

Data by [CoinGecko API](https://www.coingecko.com/en/api). Onchain reads via Solana RPC. MIT license. Not financial advice.
