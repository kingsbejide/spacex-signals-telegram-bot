import { InlineKeyboard } from "grammy";
import { upsertTelegramUser } from "../services/db.js";

export function register(bot, { cfg }) {
  bot.command("start", async (ctx) => {
    await upsertTelegramUser(ctx.from || {});

    const message = [
      "Welcome to SpaceX Signals.",
      "I help you review crypto market trends, momentum, volume surges, volatility, sentiment, risk indicators, and suggested entry or exit zones.",
      "All signals are educational market intelligence only, not financial advice.",
      "Use the Mini App dashboard for the full market overview, watchlist, signal detail, and history.",
    ].join("\n\n");

    if (!cfg.MINI_APP_URL) {
      return ctx.reply(`${message}\n\nMini App URL is not configured yet. Set RENDER_EXTERNAL_URL or PUBLIC_BASE_URL after deployment.`);
    }

    const keyboard = new InlineKeyboard().webApp("Open SpaceX Signals", cfg.MINI_APP_URL);
    return ctx.reply(message, { reply_markup: keyboard });
  });
}
