import { log, safeErr } from "./log.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

function retryable(status) {
  return status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function readJson(response) {
  const text = await response.text();
  try {
    return { text, json: JSON.parse(text) };
  } catch {
    return { text, json: null };
  }
}

function parseChatContent(json) {
  const content = json?.output?.content;
  return typeof content === "string" ? content.trim() : "";
}

async function postGateway(cfg, route, body, meta = {}) {
  const base = String(cfg.COOKMYBOTS_AI_ENDPOINT || "https://api.cookmybots.com/api/ai").replace(/\/+$/, "");
  const key = String(cfg.COOKMYBOTS_AI_KEY || "");
  const timeoutMs = Number(cfg.AI_TIMEOUT_MS || 600000);
  const maxRetries = Number(cfg.AI_MAX_RETRIES || 2);

  if (!key) {
    log.warn("ai.gateway.skipped", { feature: meta.feature || "chat", reason: "COOKMYBOTS_AI_KEY missing" });
    return { ok: false, status: 412, content: "", error: "AI is not configured." };
  }

  const url = `${base}${route}`;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    const timeout = withTimeout(timeoutMs);
    const started = Date.now();
    log.info("ai.gateway.start", { platform: "telegram", route, feature: meta.feature || "chat", attempt });

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: timeout.signal,
      });

      const { json, text } = await readJson(response);
      const elapsedMs = Date.now() - started;

      if (!response.ok) {
        const message = json?.error?.message || json?.message || json?.error || text || "AI Gateway error";
        log.warn("ai.gateway.failure", { platform: "telegram", route, feature: meta.feature || "chat", status: response.status, elapsedMs, error: message });
        if (attempt <= maxRetries && retryable(response.status)) {
          await sleep(750 * attempt);
          continue;
        }
        return { ok: false, status: response.status, content: "", error: String(message) };
      }

      const content = parseChatContent(json);
      log.info("ai.gateway.success", { platform: "telegram", route, feature: meta.feature || "chat", status: response.status, elapsedMs, hasContent: Boolean(content) });
      return { ok: true, status: response.status, content, json, error: "" };
    } catch (err) {
      const elapsedMs = Date.now() - started;
      const message = safeErr(err);
      log.error("ai.gateway.failure", { platform: "telegram", route, feature: meta.feature || "chat", elapsedMs, error: message });
      if (attempt <= maxRetries) {
        await sleep(750 * attempt);
        continue;
      }
      return { ok: false, status: err?.name === "AbortError" ? 408 : 0, content: "", error: message };
    } finally {
      timeout.clear();
    }
  }

  return { ok: false, status: 0, content: "", error: "AI Gateway failed." };
}

export async function aiChat(cfg, messages, meta = {}) {
  return postGateway(cfg, "/chat", {
    messages,
    meta: {
      platform: "telegram",
      feature: meta.feature || "chat",
      project: "spacex-signals",
    },
  }, meta);
}

export async function aiWeb3Chat(cfg, question, meta = {}) {
  return postGateway(cfg, "/chaingpt/chat", {
    mode: meta.mode || "web3",
    question,
    meta: {
      platform: "telegram",
      feature: meta.feature || "web3_market_signal",
      project: "spacex-signals",
    },
  }, meta);
}

export async function aiSignalAnalysis(cfg, { botProfile, market, deterministicSignal }) {
  const prompt = [
    botProfile,
    "Analyze this crypto market snapshot for educational market intelligence only.",
    "Do not provide financial advice, guarantees, leverage recommendations, or certainty.",
    "Return a concise plain-text explanation with uncertainty if data is incomplete.",
    `Market data: ${JSON.stringify(market).slice(0, 5000)}`,
    `Deterministic signal draft: ${JSON.stringify(deterministicSignal).slice(0, 3000)}`,
  ].join("\n\n");

  if (String(cfg.WEB3_CHAT_MODE || "on").toLowerCase() !== "off") {
    return aiWeb3Chat(cfg, prompt, { feature: "signal_analysis", mode: "web3" });
  }

  return aiChat(cfg, [
    { role: "system", content: botProfile },
    { role: "user", content: prompt },
  ], { feature: "signal_analysis" });
}
