import "dotenv/config";
import express from "express";

process.on("unhandledRejection", (err) => {
  console.error("UnhandledRejection:", err?.message || String(err));
  process.exit(1);
});

process.on("uncaughtException", (err) => {
  console.error("UncaughtException:", err?.message || String(err));
  process.exit(1);
});

async function boot() {
  try {
    const { cfg } = await import("./lib/config.js");
    const { log } = await import("./lib/log.js");
    const { initDb, closeDb } = await import("./services/db.js");
    const { createBot, startBot } = await import("./bot.js");
    const { registerWebappRoutes } = await import("./routes/webapp.js");

    log.info("boot.start", { service: "spacex-signals" });
    log.info("config.sanity", {
      telegramBotTokenSet: Boolean(cfg.TELEGRAM_BOT_TOKEN),
      cookmybotsAiEndpointSet: Boolean(cfg.COOKMYBOTS_AI_ENDPOINT),
      cookmybotsAiKeySet: Boolean(cfg.COOKMYBOTS_AI_KEY),
      mongodbUriSet: Boolean(cfg.MONGODB_URI),
      portSet: Boolean(process.env.PORT),
      miniAppUrlSet: Boolean(cfg.MINI_APP_URL),
    });

    if (!cfg.TELEGRAM_BOT_TOKEN) {
      console.error("TELEGRAM_BOT_TOKEN is required. Add it in the environment and redeploy.");
      process.exit(1);
    }

    await initDb(cfg);

    const app = express();
    app.use(express.json({ limit: "1mb" }));
    registerWebappRoutes(app, { cfg });

    await new Promise((resolve) => {
      app.listen(cfg.PORT || 4000, () => resolve());
    });
    log.info("web.server.started", { port: cfg.PORT || 4000, appPath: "/app" });

    const bot = await createBot(cfg);
    startBot(bot).catch((err) => {
      log.error("telegram.polling.loop.crashed", { error: err?.message || String(err) });
    });

    const memTimer = setInterval(() => {
      const m = process.memoryUsage();
      log.info("mem", { rssMB: Math.round(m.rss / 1e6), heapUsedMB: Math.round(m.heapUsed / 1e6) });
    }, 60000);
    memTimer.unref?.();

    const shutdown = async () => {
      log.info("shutdown.start", {});
      await closeDb();
      process.exit(0);
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (err) {
    console.error("Boot error:", err?.code || "BOOT_ERROR", err?.message || String(err));
    process.exit(1);
  }
}

boot();
