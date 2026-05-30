const log = {
  info:  (...a) => console.log(...a),
  warn:  (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
};

import express from "express";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { getMarketOverview, normalizeSymbol } from "../services/marketData.js";
import { generateSignal } from "../services/signals.js";
import { addWatchlistSymbol, getWatchlist, listSignalHistory, removeWatchlistSymbol, upsertTelegramUser } from "../services/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function verifyInitData(initData, botToken) {
  if (!initData || !botToken) return { ok: false, user: null, error: "missing_init_data" };
  const params = new URLSearchParams(initData);
  const hash = params.get("hash") || "";
  params.delete("hash");

  const pairs = [];
  for (const [key, value] of params.entries()) pairs.push(`${key}=${value}`);
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const calculated = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  try {
    const a = Buffer.from(calculated, "hex");
    const b = Buffer.from(hash, "hex");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, user: null, error: "bad_hash" };
  } catch {
    return { ok: false, user: null, error: "bad_hash" };
  }

  const rawUser = params.get("user");
  try {
    return { ok: true, user: rawUser ? JSON.parse(rawUser) : null, error: "" };
  } catch {
    return { ok: true, user: null, error: "" };
  }
}

function attachUser(cfg) {
  return async (req, _res, next) => {
    const initData = String(req.headers["x-telegram-init-data"] || req.body?.initData || "");
    const verified = verifyInitData(initData, cfg.TELEGRAM_BOT_TOKEN);
    req.telegramUser = verified.user || { id: "demo", username: "demo" };
    req.telegramVerified = verified.ok;
    if (req.telegramUser?.id) await upsertTelegramUser(req.telegramUser);
    next();
  };
}

function userId(req) {
  return String(req.telegramUser?.id || "demo");
}

export function registerWebappRoutes(app, { cfg }) {
  const api = express.Router();
  api.use(attachUser(cfg));

  api.post("/miniapp/auth", async (req, res) => {
    const initData = String(req.body?.initData || "");
    const verified = verifyInitData(initData, cfg.TELEGRAM_BOT_TOKEN);
    if (!verified.ok) return res.status(401).json({ ok: false, error: verified.error });
    if (verified.user) await upsertTelegramUser(verified.user);
    return res.json({ ok: true, user: verified.user });
  });

  api.get("/market/overview", async (req, res) => {
    const symbol = normalizeSymbol(req.query.symbol || "BTC") || "BTC";
    const data = await getMarketOverview(symbol);
    return res.json({ ok: true, data });
  });

  api.post("/signals/generate", async (req, res) => {
    const symbol = normalizeSymbol(req.body?.symbol || "BTC") || "BTC";
    const signal = await generateSignal({ cfg, symbol, userId: userId(req) });
    return res.json({ ok: true, data: signal });
  });

  api.get("/watchlist", async (req, res) => {
    const symbols = await getWatchlist(userId(req));
    return res.json({ ok: true, data: symbols, verified: Boolean(req.telegramVerified) });
  });

  api.post("/watchlist", async (req, res) => {
    const symbol = normalizeSymbol(req.body?.symbol || "");
    if (!symbol) return res.status(400).json({ ok: false, error: "Invalid symbol" });
    const symbols = await addWatchlistSymbol(userId(req), symbol);
    return res.json({ ok: true, data: symbols });
  });

  api.delete("/watchlist/:symbol", async (req, res) => {
    const symbol = normalizeSymbol(req.params.symbol || "");
    const symbols = await removeWatchlistSymbol(userId(req), symbol);
    return res.json({ ok: true, data: symbols });
  });

  api.get("/signals/history", async (req, res) => {
    const rows = await listSignalHistory(userId(req), 25);
    return res.json({ ok: true, data: rows });
  });

  app.use("/api", api);

  const distDir = path.join(__dirname, "..", "..", "webapp", "dist");
  const indexHtml = path.join(distDir, "index.html");

  function sendIndex(_req, res) {
    if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
    return res.status(200).send("SpaceX Signals Mini App is not built yet. Run npm run build:webapp.");
  }

  if (fs.existsSync(distDir)) app.use("/app", express.static(distDir));
  app.get("/app", sendIndex);
  app.get("/app/*splat", sendIndex);
  app.get("/health", (_req, res) => res.json({ ok: true, service: "spacex-signals" }));
  app.get("/", (_req, res) => res.redirect("/app"));

  log.info("web.routes.registered", { appPath: "/app" });
}
