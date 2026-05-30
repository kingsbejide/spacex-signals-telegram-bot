SpaceX Signals is a Telegram-only AI-assisted crypto market signal utility with a Telegram Mini App dashboard.

It combines public market data, deterministic analytics, and CookMyBots AI Gateway analysis to help users review market trends, momentum, volume surges, volatility, sentiment, risk indicators, and suggested entry or exit zones.

All output is educational market intelligence only. It is not financial advice, does not guarantee outcomes, and should not be used as the only basis for trading decisions.

Commands

1) /start
Usage: /start
Welcomes the user, explains SpaceX Signals, shows the risk disclaimer, and provides a Telegram Mini App button when the public app URL is available.

2) /help
Usage: /help
Lists available bot features and explains how to use the Mini App dashboard.

3) /reset
Usage: /reset
Clears the user’s saved conversation memory for this bot.

Plain text requests

Users can ask for a simple signal in private chat, such as:
BTC signal
Signal for ETH
Analyze SOL

The bot returns a concise AI-assisted market summary when data and AI configuration are available. For the full dashboard, users should open the Mini App from /start.

Mini App dashboard

The Mini App is hosted at /app by the same Node.js service that runs the Telegram bot.

Dashboard sections:

1) Home and Market Overview
Search a symbol, view selected asset price, 24h change, volume, and trend badge.

2) Signal Detail
Generate an AI-assisted buy, sell, hold, or watch assessment with confidence, trend, volume surge, momentum, volatility, risk score, entry zone, exit zone, and stop-loss guidance.

3) Watchlist
Save and remove symbols, and view the latest saved signal state.

4) History
Review recent generated signals.

5) Help and Risk
Read data-source limitations, degraded-data warnings, and the not-financial-advice disclaimer.

Backend API

The service exposes these Mini App endpoints:

1) GET /api/market/overview?symbol=BTC
Returns normalized market overview data.

2) POST /api/signals/generate
Body: { "symbol": "BTC" }
Generates and stores a signal record.

3) GET /api/watchlist
Lists saved symbols for the Telegram user, or a demo user outside Telegram.

4) POST /api/watchlist
Body: { "symbol": "BTC" }
Saves a symbol.

5) DELETE /api/watchlist/:symbol
Removes a symbol.

6) GET /api/signals/history
Lists recent generated signals.

Environment variables

1) TELEGRAM_BOT_TOKEN
Required. Telegram bot token from BotFather. The service exits with a clear message if missing.

2) COOKMYBOTS_AI_ENDPOINT
CookMyBots AI Gateway base URL. Example: https://api.cookmybots.com/api/ai
The code appends routes such as /chat and /chaingpt/chat.

3) COOKMYBOTS_AI_KEY
CookMyBots AI Gateway key. Never printed in logs.

4) MONGODB_URI
MongoDB connection string for users, watchlists, signal history, and memory. If missing, the bot runs with in-memory fallback and logs a warning.

5) PORT
Optional web server port. Defaults to 4000 when missing.

6) PUBLIC_BASE_URL
Optional public base URL fallback if RENDER_EXTERNAL_URL is unavailable. The Mini App URL is built as /app.

7) AI_TIMEOUT_MS
Optional AI timeout. Defaults to 600000 milliseconds.

8) AI_MAX_RETRIES
Optional AI retry count. Defaults to 2.

9) CONCURRENCY
Optional runtime concurrency hint. Defaults to 20. Telegram AI processing still uses conservative in-process backpressure.

10) WEB3_CHAT_MODE
Optional. Defaults to on so crypto/Web3 market analysis uses the CookMyBots ChainGPT route through the AI Gateway.

Data sources and limitations

SpaceX Signals uses public sources such as CoinGecko, DexScreener, and the Crypto Fear and Greed Index where available.

Public APIs may be unavailable, stale, incomplete, or rate-limited. When that happens, the backend returns partial data with warnings instead of crashing. The UI shows limited-data or stale-data messages.

MongoDB collections

1) users
Telegram user records and profile metadata.

2) watchlists
Saved symbols per user.

3) signal_history
Generated market signal records.

4) memory_messages
Long-term conversation memory for AI context.

Indexes are created only for application fields such as userId, symbol, and createdAt. The code never attempts to recreate the MongoDB _id index.

Run locally

1) Install root dependencies:
npm install

2) Install and build the Mini App:
npm run build:webapp

3) Copy .env.sample to .env and set TELEGRAM_BOT_TOKEN plus AI and MongoDB values.

4) Start the single service:
npm start

Render deployment

Use a single Web Service.

Build command:
npm run build

Start command:
npm start

Set TELEGRAM_BOT_TOKEN, COOKMYBOTS_AI_ENDPOINT, COOKMYBOTS_AI_KEY, and MONGODB_URI in the service environment. Render provides PORT automatically.

Telegram Mini App configuration

After deployment, open BotFather and configure the Mini App Web App URL to your deployed service URL plus /app.

Example:
https://your-service.onrender.com/app

If RENDER_EXTERNAL_URL or PUBLIC_BASE_URL is missing, the bot still boots, but /start warns that the Mini App URL is not configured yet.

Logging and troubleshooting

Logs include safe startup checks, Telegram polling startup, web server startup, AI Gateway start/success/failure, market data fetch start/success/failure, MongoDB connection/read/write failures, media fallback paths when relevant, and memory usage once per minute.

Secrets are never logged. Logs only print presence booleans such as TELEGRAM_BOT_TOKEN set: true.

Common issues:

1) Missing TELEGRAM_BOT_TOKEN
The service exits with guidance. Add the token and redeploy.

2) Mini App button missing
Set RENDER_EXTERNAL_URL or PUBLIC_BASE_URL, then redeploy.

3) AI summaries unavailable
Check COOKMYBOTS_AI_ENDPOINT and COOKMYBOTS_AI_KEY. Deterministic signal fields still work with limited AI output.

4) MongoDB unavailable
The bot logs the DB failure and uses in-memory fallback. Data will not persist across restarts.

5) Telegram 409 conflict
The polling loop backs off and retries. This can happen during overlapping deploys.

Risk disclaimer

SpaceX Signals provides educational market intelligence only. It is not financial advice, investment advice, or a guarantee. Crypto markets are volatile and risky. Users are responsible for their own decisions.
