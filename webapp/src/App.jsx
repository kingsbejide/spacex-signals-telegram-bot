import React, { useEffect, useMemo, useState } from "react";

const tabs = ["Home", "Signal", "Watchlist", "History", "Risk"];

function getTg() {
  return window?.Telegram?.WebApp || null;
}

function applyTheme(tg) {
  const p = tg?.themeParams || {};
  document.documentElement.style.setProperty("--tg-bg", p.bg_color || "#060816");
  document.documentElement.style.setProperty("--tg-text", p.text_color || "#f8fbff");
  document.documentElement.style.setProperty("--tg-muted", p.hint_color || "#9aa7c7");
  document.documentElement.style.setProperty("--tg-button", p.button_color || "#7dd3fc");
  document.documentElement.style.setProperty("--tg-button-text", p.button_text_color || "#06111f");
}

function apiHeaders(tg) {
  return {
    "Content-Type": "application/json",
    "x-telegram-init-data": tg?.initData || "",
  };
}

function formatUsd(value) {
  const n = Number(value || 0);
  if (!n) return "Limited data";
  if (n >= 1) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return `$${n.toPrecision(4)}`;
}

function Skeleton() {
  return <div className="animate-pulse rounded-3xl h-28 bg-white/10 border border-white/10" />;
}

function Card({ children, className = "" }) {
  return <section className={`glass rounded-3xl p-4 ${className}`}>{children}</section>;
}

function Badge({ children, tone = "blue" }) {
  const tones = {
    blue: "bg-sky-300/15 text-sky-100 border-sky-200/20",
    green: "bg-emerald-300/15 text-emerald-100 border-emerald-200/20",
    red: "bg-rose-300/15 text-rose-100 border-rose-200/20",
    amber: "bg-amber-300/15 text-amber-100 border-amber-200/20",
  };
  return <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${tones[tone] || tones.blue}`}>{children}</span>;
}

function EmptyState({ title, text }) {
  return (
    <div className="rounded-3xl border border-dashed border-white/15 p-6 text-center text-sm text-slate-300">
      <div className="text-base font-semibold text-white">{title}</div>
      <p className="mt-2">{text}</p>
    </div>
  );
}

export default function App() {
  const tg = useMemo(() => getTg(), []);
  const [active, setActive] = useState("Home");
  const [symbol, setSymbol] = useState("BTC");
  const [overview, setOverview] = useState(null);
  const [signal, setSignal] = useState(null);
  const [watchlist, setWatchlist] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      tg?.ready?.();
      tg?.expand?.();
      tg?.disableVerticalSwipes?.();
      tg?.setHeaderColor?.(tg.themeParams?.bg_color || "#060816");
      tg?.setBackgroundColor?.(tg.themeParams?.bg_color || "#060816");
      applyTheme(tg);
      tg?.onEvent?.("themeChanged", () => applyTheme(tg));
    } catch {}
  }, [tg]);

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { ...apiHeaders(tg), ...(options.headers || {}) },
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.ok) throw new Error(json?.error || "Request failed");
    return json.data;
  }

  async function loadOverview(nextSymbol = symbol) {
    setLoading(true);
    setError("");
    try {
      const data = await fetchJson(`/api/market/overview?symbol=${encodeURIComponent(nextSymbol)}`);
      setOverview(data);
    } catch (err) {
      setError(err.message || "Unable to load market data.");
    } finally {
      setLoading(false);
    }
  }

  async function generate() {
    setLoading(true);
    setError("");
    try {
      const data = await fetchJson("/api/signals/generate", {
        method: "POST",
        body: JSON.stringify({ symbol }),
      });
      setSignal(data);
      setOverview(data.market);
      setActive("Signal");
      await loadHistory();
    } catch (err) {
      setError(err.message || "Unable to generate signal.");
    } finally {
      setLoading(false);
    }
  }

  async function loadWatchlist() {
    try {
      setWatchlist(await fetchJson("/api/watchlist"));
    } catch {}
  }

  async function addWatch() {
    setLoading(true);
    try {
      const data = await fetchJson("/api/watchlist", { method: "POST", body: JSON.stringify({ symbol }) });
      setWatchlist(data);
      setActive("Watchlist");
    } catch (err) {
      setError(err.message || "Unable to save symbol.");
    } finally {
      setLoading(false);
    }
  }

  async function removeWatch(item) {
    const data = await fetchJson(`/api/watchlist/${encodeURIComponent(item)}`, { method: "DELETE" });
    setWatchlist(data);
  }

  async function loadHistory() {
    try {
      setHistory(await fetchJson("/api/signals/history"));
    } catch {}
  }

  useEffect(() => {
    loadOverview("BTC");
    loadWatchlist();
    loadHistory();
  }, []);

  const changeTone = Number(overview?.change24h || 0) >= 0 ? "green" : "red";

  return (
    <div className="min-h-screen overflow-x-hidden px-4 pb-28 pt-safe text-white">
      <div className="mx-auto max-w-3xl">
        <header className="pt-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.32em] text-sky-200/80">SpaceX Signals</p>
              <h1 className="mt-2 text-3xl font-black leading-tight">Market signal cockpit</h1>
              <p className="mt-2 text-sm text-slate-300">Educational crypto market intelligence. Not financial advice.</p>
            </div>
            <div className="rounded-2xl border border-sky-200/20 bg-sky-300/10 px-3 py-2 text-xs font-bold text-sky-100">AI</div>
          </div>
        </header>

        <main className="mt-5 space-y-4">
          <Card>
            <label className="text-sm font-semibold text-slate-200">Search symbol</label>
            <div className="mt-3 flex gap-2">
              <input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
                className="min-h-12 flex-1 rounded-2xl border border-white/10 bg-white/10 px-4 text-lg font-bold outline-none placeholder:text-slate-500"
                placeholder="BTC"
              />
              <button onClick={() => loadOverview(symbol)} className="min-h-12 rounded-2xl bg-white/10 px-4 font-bold active:scale-95">Load</button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={generate} className="min-h-12 rounded-2xl bg-sky-300 px-4 font-black text-slate-950 active:scale-95">Generate Signal</button>
              <button onClick={addWatch} className="min-h-12 rounded-2xl border border-white/15 bg-white/10 px-4 font-bold active:scale-95">Save Watch</button>
            </div>
          </Card>

          {error ? (
            <Card>
              <div className="font-bold text-rose-100">Data link interrupted</div>
              <p className="mt-2 text-sm text-slate-300">{error}</p>
              <button onClick={() => loadOverview(symbol)} className="mt-3 min-h-11 rounded-2xl bg-white/10 px-4 font-bold">Retry</button>
            </Card>
          ) : null}

          {loading ? <Skeleton /> : null}

          {active === "Home" && overview ? (
            <div className="space-y-4">
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm text-slate-400">Selected asset</div>
                    <div className="mt-1 text-4xl font-black">{overview.symbol}</div>
                  </div>
                  <Badge tone={overview.trend === "bullish" ? "green" : overview.trend === "bearish" ? "red" : "amber"}>{overview.trend}</Badge>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="metric"><span>Price</span><strong>{formatUsd(overview.priceUsd)}</strong></div>
                  <div className="metric"><span>24h</span><strong className={Number(overview.change24h) >= 0 ? "text-emerald-200" : "text-rose-200"}>{Number(overview.change24h || 0).toFixed(2)}%</strong></div>
                  <div className="metric"><span>Volume</span><strong>{formatUsd(overview.volume24h)}</strong></div>
                  <div className="metric"><span>Sentiment</span><strong>{overview.sentiment?.label || "Limited"}</strong></div>
                </div>
                {overview.partial ? <p className="mt-4 rounded-2xl bg-amber-300/10 p-3 text-sm text-amber-100">Limited data: {overview.warnings?.join(", ")}</p> : null}
              </Card>
            </div>
          ) : null}

          {active === "Signal" && (
            signal ? (
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm text-slate-400">AI assessment</div>
                    <div className="mt-1 text-3xl font-black">{signal.symbol} {signal.signalType?.toUpperCase()}</div>
                  </div>
                  <Badge tone={signal.signalType === "buy" ? "green" : signal.signalType === "sell" ? "red" : "amber"}>{signal.confidence}</Badge>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="metric"><span>Trend</span><strong>{signal.marketDirection}</strong></div>
                  <div className="metric"><span>Momentum</span><strong>{signal.momentumStatus}</strong></div>
                  <div className="metric"><span>Volume</span><strong>{signal.volumeSurgeStatus}</strong></div>
                  <div className="metric"><span>Volatility</span><strong>{signal.volatilityAlertLevel}</strong></div>
                  <div className="metric"><span>Risk</span><strong>{signal.riskScore}/10</strong></div>
                  <div className="metric"><span>Confidence</span><strong>{signal.confidenceScore}/100</strong></div>
                </div>
                <div className="mt-4 space-y-3 text-sm text-slate-200">
                  <p><span className="text-slate-400">Entry zone:</span> {signal.suggestedEntryZone}</p>
                  <p><span className="text-slate-400">Exit zone:</span> {signal.suggestedExitZone}</p>
                  <p><span className="text-slate-400">Stop-loss guidance:</span> {signal.stopLossGuidance}</p>
                  <p className="rounded-2xl bg-white/10 p-3">{signal.aiSummary}</p>
                </div>
              </Card>
            ) : <EmptyState title="No signal yet" text="Generate a signal from the Home search panel." />
          )}

          {active === "Watchlist" && (
            watchlist.length ? (
              <div className="space-y-3">
                {watchlist.map((item) => (
                  <Card key={item}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xl font-black">{item}</div>
                        <div className="text-sm text-slate-400">Saved for quick signal review</div>
                      </div>
                      <button onClick={() => removeWatch(item)} className="min-h-11 rounded-2xl bg-white/10 px-4 text-sm font-bold">Remove</button>
                    </div>
                  </Card>
                ))}
              </div>
            ) : <EmptyState title="No watchlist yet" text="Save a symbol from Home to track it here." />
          )}

          {active === "History" && (
            history.length ? (
              <div className="space-y-3">
                {history.map((item, index) => (
                  <Card key={`${item.symbol}-${item.createdAt}-${index}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-lg font-black">{item.symbol} {item.signalType?.toUpperCase()}</div>
                        <div className="text-sm text-slate-400">{new Date(item.createdAt || item.timestamp).toLocaleString()}</div>
                      </div>
                      <Badge tone={Number(item.confidenceScore) > 65 ? "green" : "amber"}>{item.confidenceScore}/100</Badge>
                    </div>
                    <p className="mt-3 line-clamp-3 text-sm text-slate-300">{item.aiSummary || item.explanation}</p>
                  </Card>
                ))}
              </div>
            ) : <EmptyState title="No signal history" text="Generated signals will appear here." />
          )}

          {active === "Risk" && (
            <Card>
              <h2 className="text-2xl font-black">Risk and limitations</h2>
              <div className="mt-4 space-y-3 text-sm leading-6 text-slate-300">
                <p>SpaceX Signals uses public market data from sources such as CoinGecko, DexScreener, and the Crypto Fear and Greed Index when available.</p>
                <p>Sources can be stale, rate-limited, unavailable, or incomplete. Limited-data warnings are shown when a response is partial.</p>
                <p>Signals are educational market intelligence only. They are not financial advice, investment advice, or guaranteed outcomes.</p>
                <p>Always review risk, volatility, liquidity, and your own plan before making decisions.</p>
              </div>
            </Card>
          )}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-slate-950/85 px-2 pb-safe backdrop-blur-xl">
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1 py-2">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActive(tab)}
              className={`min-h-12 rounded-2xl text-[11px] font-bold ${active === tab ? "bg-sky-300 text-slate-950" : "text-slate-300"}`}
            >
              {tab}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
