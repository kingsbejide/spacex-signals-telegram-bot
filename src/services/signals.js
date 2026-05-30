import { aiSignalAnalysis } from "../lib/ai.js";
import { createBotProfile } from "../lib/botProfile.js";
import { getMarketOverview, normalizeSymbol } from "./marketData.js";
import { saveSignalHistory } from "./db.js";

function money(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n <= 0) return "unavailable";
  if (n >= 1) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `$${n.toPrecision(4)}`;
}

function classifyVolume(volume24h) {
  if (volume24h >= 1_000_000_000) return "elevated";
  if (volume24h >= 100_000_000) return "active";
  if (volume24h > 0) return "moderate";
  return "limited data";
}

function deterministicSignal(market) {
  const change = Number(market.change24h || 0);
  const price = Number(market.priceUsd || 0);
  const sentiment = Number(market.sentiment?.value || 0);
  const volumeState = classifyVolume(market.volume24h);
  const absChange = Math.abs(change);

  let signalType = "hold";
  if (change > 4 && sentiment >= 45) signalType = "watch";
  if (change > 7 && sentiment >= 55) signalType = "buy";
  if (change < -5 || sentiment <= 25) signalType = "sell";
  if (market.partial || !price) signalType = "watch";

  const confidenceScore = Math.max(35, Math.min(82, Math.round(50 + Math.min(absChange * 3, 20) + (sentiment - 50) / 4 - (market.partial ? 12 : 0))));
  const confidence = confidenceScore >= 70 ? "medium-high" : confidenceScore >= 55 ? "medium" : "low";
  const volatility = absChange >= 8 ? "high" : absChange >= 4 ? "moderate" : "low";
  const riskScore = Math.max(1, Math.min(10, Math.round(3 + absChange / 2 + (market.partial ? 2 : 0))));
  const entryLow = price ? price * 0.985 : 0;
  const entryHigh = price ? price * 1.01 : 0;
  const exitLow = price ? price * 1.035 : 0;
  const exitHigh = price ? price * 1.08 : 0;
  const stop = price ? price * (volatility === "high" ? 0.92 : 0.955) : 0;

  return {
    symbol: market.symbol,
    timestamp: new Date().toISOString(),
    marketDirection: market.trend,
    signalType,
    confidence,
    confidenceScore,
    trendSummary: `${market.trend} 24h structure with ${change.toFixed(2)}% change`,
    volumeSurgeStatus: volumeState,
    momentumStatus: change > 3 ? "positive" : change < -3 ? "negative" : "neutral",
    sentimentSummary: `${market.sentiment?.label || "Limited data"} (${market.sentiment?.value || 0})`,
    volatilityAlertLevel: volatility,
    riskScore,
    suggestedEntryZone: price ? `${money(entryLow)} to ${money(entryHigh)}` : "unavailable",
    suggestedExitZone: price ? `${money(exitLow)} to ${money(exitHigh)}` : "unavailable",
    stopLossGuidance: price ? `Educational invalidation area near ${money(stop)}; adjust for personal risk and volatility.` : "Unavailable because price data is incomplete.",
    explanation: market.partial ? "Data is incomplete, so this should be treated as a watch-only educational snapshot." : "Signal is based on trend, 24h change, volume state, sentiment, and volatility context.",
    warnings: market.warnings || [],
  };
}

export async function generateSignal({ cfg, symbol, userId = "demo" }) {
  const normalized = normalizeSymbol(symbol || "BTC") || "BTC";
  const market = await getMarketOverview(normalized);
  const draft = deterministicSignal(market);
  const botProfile = createBotProfile();

  const ai = await aiSignalAnalysis(cfg, {
    botProfile,
    market,
    deterministicSignal: draft,
  });

  const signal = {
    ...draft,
    aiSummary: ai.ok && ai.content ? ai.content.slice(0, 1400) : "AI summary is unavailable. Deterministic analytics are shown with limited confidence.",
    aiAvailable: Boolean(ai.ok && ai.content),
    market,
  };

  await saveSignalHistory(userId, signal);
  return signal;
}

export function formatSignalForTelegram(signal) {
  return [
    `${signal.symbol} educational market signal`,
    `Assessment: ${signal.signalType.toUpperCase()} (${signal.confidence}, ${signal.confidenceScore}/100)`,
    `Direction: ${signal.marketDirection}`,
    `Momentum: ${signal.momentumStatus}`,
    `Volume: ${signal.volumeSurgeStatus}`,
    `Volatility: ${signal.volatilityAlertLevel}`,
    `Risk score: ${signal.riskScore}/10`,
    `Entry zone: ${signal.suggestedEntryZone}`,
    `Exit zone: ${signal.suggestedExitZone}`,
    `Stop-loss guidance: ${signal.stopLossGuidance}`,
    `Summary: ${signal.aiSummary || signal.explanation}`,
    "Educational only. Not financial advice.",
  ].join("\n");
}
