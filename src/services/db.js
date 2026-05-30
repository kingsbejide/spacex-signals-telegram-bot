import { MongoClient } from "mongodb";
import { log, safeErr } from "../lib/log.js";

let client = null;
let db = null;

const memoryStore = {
  users: new Map(),
  watchlists: new Map(),
  signals: [],
  memory: [],
};

export async function initDb(cfg) {
  if (!cfg.MONGODB_URI) {
    log.warn("db.connect.skipped", { reason: "MONGODB_URI missing, using in-memory fallback" });
    return null;
  }

  try {
    client = new MongoClient(cfg.MONGODB_URI, { ignoreUndefined: true });
    await client.connect();
    db = client.db();
    await ensureIndexes();
    log.info("db.connect.success", { mongodbUriSet: true });
    return db;
  } catch (err) {
    log.error("db.connect.failure", { error: safeErr(err) });
    db = null;
    return null;
  }
}

export async function closeDb() {
  if (client) await client.close();
}

async function ensureIndexes() {
  if (!db) return;
  await db.collection("users").createIndex({ userId: 1 }, { unique: true });
  await db.collection("watchlists").createIndex({ userId: 1 }, { unique: true });
  await db.collection("signal_history").createIndex({ userId: 1, createdAt: -1 });
  await db.collection("signal_history").createIndex({ symbol: 1, createdAt: -1 });
  await db.collection("memory_messages").createIndex({ userId: 1, ts: -1 });
}

function cleanMutable(obj) {
  const copy = { ...(obj || {}) };
  delete copy._id;
  delete copy.createdAt;
  return copy;
}

export async function upsertTelegramUser(user = {}) {
  const now = new Date();
  const userId = String(user.id || user.userId || "anonymous");
  const mutable = cleanMutable({
    userId,
    username: user.username || "",
    firstName: user.first_name || user.firstName || "",
    lastName: user.last_name || user.lastName || "",
    platform: "telegram",
    lastActiveAt: now,
  });

  if (!db) {
    memoryStore.users.set(userId, { ...(memoryStore.users.get(userId) || {}), ...mutable, createdAt: memoryStore.users.get(userId)?.createdAt || now, updatedAt: now });
    return;
  }

  try {
    await db.collection("users").updateOne(
      { userId },
      {
        $setOnInsert: { createdAt: now },
        $set: { ...mutable, updatedAt: now },
      },
      { upsert: true },
    );
  } catch (err) {
    log.error("db.write.failure", { collection: "users", operation: "upsertTelegramUser", error: safeErr(err) });
  }
}

export async function getWatchlist(userId) {
  const key = String(userId || "demo");
  if (!db) return memoryStore.watchlists.get(key)?.symbols || [];

  try {
    const doc = await db.collection("watchlists").findOne({ userId: key });
    return Array.isArray(doc?.symbols) ? doc.symbols : [];
  } catch (err) {
    log.error("db.read.failure", { collection: "watchlists", operation: "getWatchlist", error: safeErr(err) });
    return [];
  }
}

export async function addWatchlistSymbol(userId, symbol) {
  const key = String(userId || "demo");
  const now = new Date();
  if (!db) {
    const current = memoryStore.watchlists.get(key) || { userId: key, symbols: [], };
    current.symbols = Array.from(new Set([...(current.symbols || []), symbol]));
    current.updatedAt = now;
    memoryStore.watchlists.set(key, current);
    return current.symbols;
  }

  try {
    await db.collection("watchlists").updateOne(
      { userId: key },
      {
        $setOnInsert: { createdAt: now },
        $set: { updatedAt: now },
        $addToSet: { symbols: symbol },
      },
      { upsert: true },
    );
  } catch (err) {
    log.error("db.write.failure", { collection: "watchlists", operation: "addWatchlistSymbol", error: safeErr(err) });
  }

  return getWatchlist(key);
}

export async function removeWatchlistSymbol(userId, symbol) {
  const key = String(userId || "demo");
  const now = new Date();
  if (!db) {
    const current = memoryStore.watchlists.get(key) || { userId: key, symbols: [] };
    current.symbols = (current.symbols || []).filter((s) => s !== symbol);
    current.updatedAt = now;
    memoryStore.watchlists.set(key, current);
    return current.symbols;
  }

  try {
    await db.collection("watchlists").updateOne(
      { userId: key },
      {
        $set: { updatedAt: now },
        $pull: { symbols: symbol },
      },
    );
  } catch (err) {
    log.error("db.write.failure", { collection: "watchlists", operation: "removeWatchlistSymbol", error: safeErr(err) });
  }

  return getWatchlist(key);
}

export async function saveSignalHistory(userId, signal) {
  const doc = cleanMutable({
    ...signal,
    userId: String(userId || "demo"),
    platform: "telegram",
    });

  if (!db) {
    memoryStore.signals.unshift(doc);
    memoryStore.signals = memoryStore.signals.slice(0, 200);
    return doc;
  }

  try {
    await db.collection("signal_history").insertOne(doc);
  } catch (err) {
    log.error("db.write.failure", { collection: "signal_history", operation: "saveSignalHistory", error: safeErr(err) });
  }

  return doc;
}

export async function listSignalHistory(userId, limit = 20) {
  const key = String(userId || "demo");
  const safeLimit = Math.max(1, Math.min(Number(limit || 20), 50));

  if (!db) return memoryStore.signals.filter((s) => s.userId === key).slice(0, safeLimit);

  try {
    return await db.collection("signal_history").find({ userId: key }).sort({ createdAt: -1 }).limit(safeLimit).toArray();
  } catch (err) {
    log.error("db.read.failure", { collection: "signal_history", operation: "listSignalHistory", error: safeErr(err) });
    return [];
  }
}

export async function addMemoryTurn({ userId, chatId, role, text }) {
  const doc = {
    userId: String(userId || "anonymous"),
    platform: "telegram",
    chatId: String(chatId || ""),
    role: role === "assistant" ? "assistant" : "user",
    text: String(text || "").slice(0, 2000),
    ts: new Date(),
  };

  if (!doc.text) return;

  if (!db) {
    memoryStore.memory.push(doc);
    memoryStore.memory = memoryStore.memory.slice(-500);
    return;
  }

  try {
    await db.collection("memory_messages").insertOne(doc);
  } catch (err) {
    log.error("db.write.failure", { collection: "memory_messages", operation: "addMemoryTurn", error: safeErr(err) });
  }
}

export async function getRecentMemory(userId, limit = 12) {
  const key = String(userId || "anonymous");
  const safeLimit = Math.max(1, Math.min(Number(limit || 12), 20));

  if (!db) return memoryStore.memory.filter((m) => m.userId === key).slice(-safeLimit);

  try {
    const rows = await db.collection("memory_messages").find({ userId: key }).sort({ ts: -1 }).limit(safeLimit).toArray();
    return rows.reverse();
  } catch (err) {
    log.error("db.read.failure", { collection: "memory_messages", operation: "getRecentMemory", error: safeErr(err) });
    return [];
  }
}

export async function clearMemory(userId) {
  const key = String(userId || "anonymous");

  if (!db) {
    memoryStore.memory = memoryStore.memory.filter((m) => m.userId !== key);
    return;
  }

  try {
    await db.collection("memory_messages").deleteMany({ userId: key });
  } catch (err) {
    log.error("db.write.failure", { collection: "memory_messages", operation: "clearMemory", error: safeErr(err) });
  }
}
