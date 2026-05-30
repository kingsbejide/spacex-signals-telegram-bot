function cleanUrl(value) {
  return String(value || "").replace(/\/+$/, "");
}

const base = (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
const MINI_APP_URL = base ? `${base}/app` : "";

export const cfg = {
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || "",
  MONGODB_URI: process.env.MONGODB_URI || "",
  PORT: Number(process.env.PORT || 4000),
  PUBLIC_BASE_URL: cleanUrl(process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_BASE_URL || ""),
  MINI_APP_URL,

  COOKMYBOTS_AI_ENDPOINT: cleanUrl(process.env.COOKMYBOTS_AI_ENDPOINT || "https://api.cookmybots.com/api/ai"),
  COOKMYBOTS_AI_KEY: process.env.COOKMYBOTS_AI_KEY || "",
  AI_TIMEOUT_MS: Number(process.env.AI_TIMEOUT_MS || 600000),
  AI_MAX_RETRIES: Number(process.env.AI_MAX_RETRIES || 2),
  CONCURRENCY: Number(process.env.CONCURRENCY || 20),
  WEB3_CHAT_MODE: process.env.WEB3_CHAT_MODE || "on",
};
