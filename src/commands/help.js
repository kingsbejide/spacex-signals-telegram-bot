export function register(bot) {
  bot.command("help", async (ctx) => {
    const message = [
      "SpaceX Signals help",
      "Commands:",
      "/start opens the welcome message and Mini App button.",
      "/help shows this guide.",
      "/reset clears your saved conversation memory.",
      "",
      "You can also send a simple text request like BTC signal or analyze ETH.",
      "For the full experience, open the Mini App dashboard from /start.",
      "Dashboard features include market overview, AI signal detail, watchlist, history, and risk guidance.",
      "Signals are educational market intelligence only and are not financial advice.",
    ].join("\n");

    return ctx.reply(message);
  });
}
