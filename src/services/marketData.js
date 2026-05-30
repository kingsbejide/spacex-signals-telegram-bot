import { log, safeErr } from "../lib/log.js";

const COINGECKO_IDS = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  AVAX: "avalanche-2",
  LINK: "chainlink",
  MATIC: "matic-network",
  POL: "polygon-ecosystem-token",
  TON: "the-open-network",
  SUI: "sui",
};

export function normalizeSymbol(value) {
  const symbol = String(value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return symbol.slice(0, 20);
}

function withTimeout(ms = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

async function fetchJson(url, source) {
  const timeout = withTimeout();
  const started = Date.now();
  log.info("market.fetch.start", { source });
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "SpaceXSignalsBot/1.0" },
      signal: timeout.signal,
    });
    const json = await response.json().catch(() => null);
    const elapsedMs = Date.now() - started;
    if (!response.ok) {
      log.warn("market.fetch.failure", { source, status: response.status, elapsedMs });
      return { ok: false, status: response.status, json: null, warning: `${source} unavailable` };
    }
    log.info("market.fetch.success", { source, status: response.status, elapsedMs });
    return { ok: true, status: response.status, json, warning: "" };
  } catch (err) {
    log.warn("market.fetch.failure", { source, error: safeErr(err) });
    return { ok: false, status: 0, json: null, warning: `${source} unavailable` };
  } finally {
    timeout.clear();
  }
}

async function fetchCoinGecko(symbol) {
  const id = COINGECKO_IDS[symbol];
  if (!id) return { ok: false, warning: "CoinGecko id not mapped" };
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true&precision=full`;
  const result = await fetchJson(url, "coingecko");
  const row = result.json?.[id];
  if (!result.ok || !row) return { ok: false, warning: result.warning || "CoinGecko returned no data" };
  return {
    ok: true,
    data: {
      priceUsd: Number(row.usd || 0),
      change24h: Number(row.usd_24h_change || 0),
      volume24h: Number(row.usd_24h_vol || 0),
      marketCap: Number(row.usd_market_cap || 0),
      source: "CoinGecko",
    },
  };
}

async function fetchDexScreener(symbol) {
  const url = `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(symbol)}`;
  const result = await fetchJson(url, "dexscreener");
  const pair = Array.isArray(result.json?.pairs) ? result.json.pairs[0] : null;
  if (!result.ok || !pair) return { ok: false, warning: result.warning || "DexScreener returned no pair" };
  return {
    ok: true,
    data: {
      priceUsd: Number(pair.priceUsd || 0),
      change24h: Number(pair.priceChange?.h24 || 0),
      volume24h: Number(pair.volume?.h24 || 0),
      liquidityUsd: Number(pair.liquidity?.usd || 0),
      pairUrl: pair.url || "",
      chainId: pair.chainId || "",
      source: "DexScreener",
    },
  };
}

async function fetchFearGreed() {
  const result = await fetchJson("https://api.alternative.me/fng/?limit=1&format=json", "fear_greed");
  const row = Array.isArray(result.json?.data) ? result.json.data[0] : null;
  if (!result.ok || !row) return { ok: false, warning: result.warning || "Fear and Greed data unavailable" };
  return {
    ok: true,
    data: {
      value: Number(row.value || 0),
      label: row.value_classification || "Unknown",
      source: "Alternative.me",
    },
  };
}

function trendFromChange(change24h) {
  if (change24h >= 3) return "bullish";
  if (change24h <= -3) return "bearish";
  return "neutral";
}

export async function getMarketOverview(symbolInput) {
  const symbol = normalizeSymbol(symbolInput || "BTC") || "BTC";
  const warnings = [];

  const [cg, dex, sentiment] = await Promise.all([
    fetchCoinGecko(symbol),
    fetchDexScreener(symbol),
    fetchFearGreed(),
  ]);

  if (!cg.ok && cg.warning) warnings.push(cg.warning);
  if (!dex.ok && dex.warning) warnings.push(dex.warning);
  if (!sentiment.ok && sentiment.warning) warnings.push(sentiment.warning);

  const primary = cg.data || dex.data || {};
  const secondary = dex.data || cg.data || {};
  const priceUsd = Number(primary.priceUsd || secondary.priceUsd || 0);
  const change24h = Number(primary.change24h || secondary.change24h || 0);
  const volume24h = Number(primary.volume24h || secondary.volume24h || 0);
  const trend = trendFromChange(change24h);

  return {
    ok: Boolean(priceUsd),
    symbol,
    timestamp: new Date().toISOString(),
    priceUsd,
    change24h,
    volume24h,
    marketCap: Number(primary.marketCap || 0),
    liquidityUsd: Number(secondary.liquidityUsd || 0),
    chainId: secondary.chainId || "",
    pairUrl: secondary.pairUrl || "",
    trend,
    sentiment: sentiment.data || { value: 0, label: "Limited data", source: "unavailable" },
    sources: [cg.data?.source, dex.data?.source, sentiment.data?.source].filter(Boolean),
    warnings,
    partial: warnings.length > 0,
  };
}
