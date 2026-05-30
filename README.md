SpaceX Signals

Telegram-only Node.js ES modules bot with grammY, a Telegram Mini App dashboard, MongoDB-backed watchlists/history/memory, public crypto market data, and CookMyBots AI Gateway analysis.

Run locally:

1) npm install
2) npm run build:webapp
3) cp .env.sample .env
4) Set TELEGRAM_BOT_TOKEN, COOKMYBOTS_AI_ENDPOINT, COOKMYBOTS_AI_KEY, and MONGODB_URI.
5) npm start

The same Node.js process runs the Telegram bot and serves the Mini App at /app.

See DOCS.md for commands, API endpoints, deployment notes, data-source limitations, and the educational-only risk disclaimer.
