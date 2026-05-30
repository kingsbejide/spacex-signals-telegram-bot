import { Bot } from "grammy";
import { run } from "@grammyjs/runner";
import { registerCommands } from "./commands/loader.js";
import { registerAgent } from "./features/agent.js";
import { log, safeErr } from "./lib/log.js";

let pollingStarted = false;
let runnerHandle = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createBot(cfg) {
  const bot = new Bot(cfg.TELEGRAM_BOT_TOKEN);

  registerCommands(bot, { cfg });
  registerAgent(bot, { cfg });

  bot.catch((err) => {
    log.error("telegram.bot.catch", { error: safeErr(err?.error || err) });
  });

  return bot;
}

export async function startBot(bot) {
  if (pollingStarted) {
    log.warn("telegram.polling.skip", { reason: "already_started" });
    return;
  }

  pollingStarted = true;
  const backoffs = [2000, 5000, 10000, 20000];
  let attempt = 0;

  while (true) {
    try {
      log.info("telegram.polling.prepare", { dropPendingUpdates: true });
      await bot.api.deleteWebhook({ drop_pending_updates: true });

      await bot.api.setMyCommands([
        { command: "start", description: "Welcome and open the Mini App" },
        { command: "help", description: "How to use SpaceX Signals" },
        { command: "reset", description: "Clear saved chat memory" },
      ]);

      log.info("telegram.polling.start", { concurrency: 1 });
      runnerHandle = run(bot, {
        sink: { concurrency: 1 },
        runner: {
          fetch: {
            allowed_updates: ["message", "callback_query"],
          },
        },
      });

      attempt = 0;
      await runnerHandle.task();
      log.warn("telegram.polling.stopped", {});
    } catch (err) {
      const message = safeErr(err);
      const isConflict = message.includes("409") || message.toLowerCase().includes("conflict");
      const delay = backoffs[Math.min(attempt, backoffs.length - 1)];
      attempt += 1;
      log.warn("telegram.polling.failure", { error: message, conflict: isConflict, retryInMs: delay });
      try {
        await runnerHandle?.stop?.();
      } catch (stopErr) {
        log.warn("telegram.polling.stop.failure", { error: safeErr(stopErr) });
      }
      await sleep(delay);
    }
  }
}
