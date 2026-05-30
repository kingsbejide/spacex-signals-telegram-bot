const log = {
  info:  (...a) => console.log(...a),
  warn:  (...a) => console.warn(...a),
  error: (...a) => console.error(...a),
};

import { createBotProfile } from "../lib/botProfile.js";
import { aiChat } from "../lib/ai.js";
import { addMemoryTurn, getRecentMemory, upsertTelegramUser } from "../services/db.js";
import { generateSignal, formatSignalForTelegram } from "../services/signals.js";
import { normalizeSymbol } from "../services/marketData.js";

const inFlightByChat = new Set();
let globalInFlight = 0;
const GLOBAL_AI_CAP = 2;

function extractSymbol(text) {
  const upper = String(text || "").toUpperCase();
  const known = upper.match(/\b(BTC|ETH|SOL|BNB|XRP|ADA|DOGE|AVAX|LINK|MATIC|POL|TON|SUI)\b/);
  if (known) return known[1];
  const generic = upper.match(/\b[A-Z0-9]{2,10}\b/);
  return normalizeSymbol(generic?.[0] || "BTC") || "BTC";
}

function isSignalRequest(text) {
  return /\b(signal|analy[sz]e|market|trend|price|entry|exit|risk|momentum)\b/i.test(String(text || ""));
}

function shouldReplyInGroup(ctx, botUsername) {
  if (ctx.chat?.type === "private") return true;
  const text = ctx.message?.text || "";
  const replyToBot = Boolean(ctx.message?.reply_to_message?.from?.is_bot);
  const mentioned = botUsername ? text.toLowerCase().includes(`@${botUsername.toLowerCase()}`) : false;
  return replyToBot || mentioned;
}

function stripMention(text, botUsername) {
  if (!botUsername) return text;
  return String(text || "").replace(new RegExp(`@${botUsername}\\b`, "ig"), "").trim();
}

export function registerAgent(bot, { cfg }) {
  bot.on("message:text", async (ctx, next) => {
    const raw = ctx.message?.text || "";
    if (raw.startsWith("/")) return next();

    const botUsername = ctx.me?.username || ctx.botInfo?.username || "";
    if (!shouldReplyInGroup(ctx, botUsername)) return next();

    const chatKey = String(ctx.chat?.id || ctx.from?.id || "unknown");
    if (inFlightByChat.has(chatKey)) {
      return ctx.reply("I’m working on your last request. Please wait a moment.");
    }
    if (globalInFlight >= GLOBAL_AI_CAP) {
      return ctx.reply("I’m busy right now. Try again in a moment.");
    }

    inFlightByChat.add(chatKey);
    globalInFlight += 1;

    try {
      await upsertTelegramUser(ctx.from || {});
      const prompt = stripMention(raw, botUsername).slice(0, 1000);
      await addMemoryTurn({ userId: ctx.from?.id, chatId: ctx.chat?.id, role: "user", text: prompt });

      if (isSignalRequest(prompt)) {
        const symbol = extractSymbol(prompt);
        await ctx.reply(`Generating an educational ${symbol} market signal...`);
        const signal = await generateSignal({ cfg, symbol, userId: ctx.from?.id || "anonymous" });
        const reply = formatSignalForTelegram(signal).slice(0, 3900);
        await addMemoryTurn({ userId: ctx.from?.id, chatId: ctx.chat?.id, role: "assistant", text: reply });
        return ctx.reply(reply);
      }

      const memory = await getRecentMemory(ctx.from?.id || "anonymous", 12);
      const botProfile = createBotProfile();
      const memoryText = memory.map((m) => `${m.role}: ${m.text}`).join("\n").slice(0, 5000);
      const ai = await aiChat(cfg, [
        { role: "system", content: botProfile },
        { role: "system", content: `Recent user memory, may be empty:\n${memoryText}` },
        { role: "user", content: prompt },
      ], { feature: "telegram_text_request" });

      const text = ai.ok && ai.content
        ? ai.content
        : "Ask me for a market signal like BTC signal, or open the Mini App dashboard from /start.";

      const safeText = `${text}\n\nEducational only. Not financial advice.`.slice(0, 3900);
      await addMemoryTurn({ userId: ctx.from?.id, chatId: ctx.chat?.id, role: "assistant", text: safeText });
      return ctx.reply(safeText);
    } catch (err) {
      log.error("agent.failure", { error: err?.message || String(err) });
      return ctx.reply("I couldn’t complete that request. Please try again in a moment.");
    } finally {
      inFlightByChat.delete(chatKey);
      globalInFlight = Math.max(0, globalInFlight - 1);
    }
  });
}
