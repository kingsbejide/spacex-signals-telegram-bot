export function safeErr(err) {
  return err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    String(err);
}

function cleanMeta(meta = {}) {
  const out = {};
  for (const [key, value] of Object.entries(meta || {})) {
    const k = String(key).toLowerCase();
    if (k.includes("token") || k.includes("key") || k.includes("authorization") || k.includes("secret")) {
      out[key] = "[redacted]";
    } else {
      out[key] = value;
    }
  }
  return out;
}

export const log = {
  info(event, meta = {}) {
    console.log(JSON.stringify({ level: "info", event, ...cleanMeta(meta) }));
  },
  warn(event, meta = {}) {
    console.warn(JSON.stringify({ level: "warn", event, ...cleanMeta(meta) }));
  },
  error(event, meta = {}) {
    console.error(JSON.stringify({ level: "error", event, ...cleanMeta(meta) }));
  },
};
