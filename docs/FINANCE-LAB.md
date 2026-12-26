# AETHER Markets & Probability Lab

## Current capabilities

The Trading & Betting section is an educational research and simulation workspace. Paper journals remain local to the browser; optional market and SEC data are retrieved server-side from their named providers.

- **Live market quotes and charts:** on-demand US stock quote snapshots and historical daily candles via Finnhub when `FINNHUB_API_KEY` is configured. See the Live US stock quote and chart connector section below.\n- **SEC XBRL fundamentals:** reported company facts with filing provenance when SEC access is configured.\n- **Official SEC filings:** look up a US-listed ticker against the SEC company directory and retrieve recent official EDGAR filings (10-K, 10-Q, 8-K and other forms), with links to original filing documents. This is primary-source company disclosure data, not a live quote feed. Requires a declared `SEC_USER_AGENT` contact identity on the server.
- **Watchlist:** symbols and user-entered reference prices. These are notes, not live market quotes.
- **Paper trade journal:** hypothetical long/short entries, manual exit prices, realized price-only P/L, open-position count, win rate, profit factor, and aggregate performance summary.
- **Position risk sizing:** derives a hypothetical quantity from equity, risk percentage, entry and stop distance. Risk is capped at 5% of the supplied equity per calculation.
- **Odds math:** decimal and American odds conversion, implied probability, hypothetical return/profit, and expected value from the user's own probability estimate.
- **Bookmaker margin:** sums all mutually exclusive outcomes' implied probabilities, reports overround, and normalizes outcome probabilities. The user must include every possible outcome.
- **Journal export:** exports a JSON backup of local finance records and a CSV of paper trades.
- **Historical strategy backtest:** selectable long/cash simple moving-average crossover, RSI mean-reversion (30/55 thresholds), and dual-lookback Donchian breakout over a user-selected CSV. The CSV is parsed in the browser and is not uploaded by this feature. Configurable fast/slow or strategy lookback periods, fee basis points and slippage basis points are applied. Signals use completed bars and apply returns on the next bar; the CSV is processed locally and is not uploaded. These are simplified educational models, not optimized or validated strategies.
- **AETHER review:** submits a user-written research question and user-supplied data to the selected AI provider for balanced analysis.

## AETHER Decision Engine (stocks-first, paper-only)

The candidate queue ranks user-entered stock setups using directional entry/stop/target geometry, a subjective win-probability estimate, account risk percentage, data age, thesis quality and catalyst clarity. Expected value is expressed in R multiples: p × reward/risk − (1 − p). A setup is blocked when reward/risk is below 1.5R, expected value is not positive, data is older than 24 hours, thesis quality is below 2.5/5, or catalyst clarity is below 1.5/5. Per-trade risk input is capped at 2%. The 0–100 score is a deterministic sorting aid, not a probability of success or validated alpha signal. User estimates are not independently verified.

A passing setup remains pending until the user approves it. Approval labels it for paper testing only; it does not create a paper position automatically, connect to a broker, or place an order. Rejection and approval are recorded in the local finance journal. AI review can critique the queue but cannot override deterministic gates or authorize execution.

## Calculation notes

For decimal odds (d), stake (s), and estimated win probability (p):

- Raw implied probability: (1/d).
- Potential return: (s d).
- Potential profit: (s(d-1)).
- Expected value: (s[p(d-1)-(1-p)]).

American odds are converted to decimal before these calculations. A single outcome's raw implied probability is not de-vigged. For a complete market, overround is the sum of raw implied probabilities minus 1; normalized probabilities divide each raw implied probability by that sum. This is one simple normalization method, not a uniquely correct de-vigging method. A user probability estimate is subjective and is not an independently validated forecast.

For account equity (E), risk percentage (r), entry (P_e), and stop (P_s):

- Risk budget: (E(r/100)).
- Hypothetical quantity: risk budget divided by (|P_e-P_s|).
- Position notional: quantity times entry price.

The position calculation assumes the stop executes at the specified price. Gaps, liquidity, fees, slippage, leverage, financing and taxes can make realized losses larger.

The moving-average backtest computes each signal from data available at that bar and applies the resulting position to the following bar's price return. It is long/cash only; it does not short, model order-book liquidity, dividends, funding, borrow costs, corporate actions, partial fills, taxes or intrabar stop execution. Fees and slippage are simplified per-side basis-point costs. It is not a production-grade backtesting engine and past simulated performance does not predict future results.

## Sports Intelligence data connector

A separate Sports Intelligence workspace can retrieve the provider's in-season sports/league catalog, bookmaker odds and selected live/recent scores using The Odds API. Configure `ODDS_API_KEY` on the server. The API key is sent in the `x-api-key` header and is never sent to the browser. AETHER requests data only when the user submits the form; it does not poll continuously. Odds requests default to one region and one market to control provider credit use. The provider documents one credit per region per market for odds, and two credits for scores when `daysFrom` is used. The sports catalog endpoint does not consume quota. Coverage of scores varies by sport/league. This connector returns event scores, not full player-level statistics, predictive picks or wager placement. The region selector describes the bookmaker data source, not the user's location or legal eligibility.\n\n- `GET /api/sports/status` reports configuration without revealing the key.\n- `GET /api/sports/leagues` returns the active sport/league catalog.\n- `GET /api/sports/:sport/odds` retrieves a selected market and bookmaker region.\n- `GET /api/sports/:sport/scores` retrieves upcoming/live and recent event scores.\n- Official provider documentation: https://the-odds-api.com/liveapi/guides/v4/\n\n## Live US stock quote and chart connector

AETHER can request an on-demand US stock quote and daily candles through Finnhub. Configure `FINNHUB_API_KEY` in the server environment. The token is sent in the `X-Finnhub-Token` header and never exposed to the browser. Quotes are cached for 30 seconds and daily candles for five minutes; the app does not continuously poll. Quote coverage is US equities; symbol, exchange, plan and provider entitlement restrictions apply. Finnhub recommends WebSocket rather than constant polling for continuous real-time updates. This initial integration is a request-driven snapshot and historical daily chart, not a streaming terminal.

- `GET /api/finance/market/status` reports whether a key is configured without revealing it.
- `GET /api/finance/market/quote/:symbol` retrieves an on-demand quote.
- `GET /api/finance/market/candles/:symbol?range=30d|90d|1y` retrieves daily candles.

## SEC XBRL fundamentals\n\nThe same SEC ticker-to-CIK resolver can retrieve the public `companyfacts` XBRL dataset for a filer. AETHER extracts the latest reported revenue, net income, assets, liabilities, cash, operating cash flow, gross profit and diluted EPS when those tags are available. Every displayed metric retains its filing form, filed date, reporting period and XBRL tag. Not every issuer reports every concept under the same standard tag; missing facts are omitted rather than estimated.\n\n- `GET /api/finance/sec/:symbol/facts` retrieves structured fundamentals.\n- Uses the SEC `data.sec.gov/api/xbrl/companyfacts/` API and the same declared `SEC_USER_AGENT` identity.\n- Figures are reported historical facts, not live valuations, normalized GAAP comparisons or recommendations. Check original filings for context and restatements.\n\n## SEC EDGAR connector

The connector uses the SEC's public company ticker directory and submissions API. It sends a declared `User-Agent`, rejects redirects, validates ticker and filing-document fields, caps response size, caches the ticker directory for 24 hours and company submissions for 15 minutes, and limits authenticated lookups to six per minute per IP. Set `SEC_USER_AGENT` in the server environment to an AETHER product identifier and a monitored contact email before using the connector. The SEC's fair-access rules apply; the connector only retrieves a company's recent filing history and does not scrape arbitrary SEC pages or provide real-time prices.

## Data, privacy and execution boundaries

- Finance records are stored in account-keyed browser local storage on the current device. They are not yet synchronized to the account database or other devices. JSON and paper-trade CSV exports are available; backups can contain sensitive notes and should be protected.
- The CSV file is processed in the browser; the backtest does not upload the file.
- No market-data feed, broker, exchange, wallet, sportsbook, order API, or payment integration is connected.
- No real orders, trades, deposits, withdrawals, or wagers can be placed.
- Never paste exchange API secrets, wallet seed phrases, private keys, passwords, or account recovery codes into AETHER chat or source files.
- A future live integration must be a separately reviewed plugin with least-privilege scopes, server-side secret storage, user consent, audit logs, rate/risk limits, explicit per-action confirmation, kill switch and jurisdictional compliance review. Withdrawal permissions and seed phrases must never be requested.

## Validation

The calculation primitives live in `public/finance-math.js`. Unit tests live in `test/finance-math.test.js` and run with `npm test`; CI also runs them through `npm run check`.
