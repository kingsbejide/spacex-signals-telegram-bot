import { clearMemory } from "../services/db.js";

export function register(bot) {
  bot.command("reset", async (ctx) => {
    await clearMemory(ctx.from?.id || "anonymous");
    return ctx.reply("Your saved SpaceX Signals chat memory has been cleared.");
  });
}
