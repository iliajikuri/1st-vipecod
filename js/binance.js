const API_URL = "https://data-api.binance.vision/api/v3/klines";

function aggregateCandles(rows, intervalMs) {
  const buckets = new Map();
  for (const row of rows) {
    const time = Math.floor(Number(row[0]) / intervalMs) * intervalMs;
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    const volume = Number(row[5]);
    const current = buckets.get(time);
    if (!current) {
      buckets.set(time, { time, open, high, low, close, volume, closeTime: time + intervalMs - 1 });
    } else {
      current.high = Math.max(current.high, high);
      current.low = Math.min(current.low, low);
      current.close = close;
      current.volume += volume;
    }
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

/** Load Binance candles. 15s and 30s are built from the exchange's 1s candles. */
export async function getCandles(symbol, interval, endTime) {
  const customInterval = interval === "15s" || interval === "30s";
  const sourceInterval = customInterval ? "1s" : interval;
  const params = new URLSearchParams({ symbol, interval: sourceInterval, limit: "1000" });
  if (endTime !== undefined) params.set("endTime", String(endTime));

  const response = await fetch(API_URL + "?" + params.toString());
  if (!response.ok) throw new Error("Binance API error: " + response.status);

  const rows = await response.json();
  if (customInterval) {
    return aggregateCandles(rows, interval === "15s" ? 15000 : 30000);
  }
  return rows.map((row) => ({
    time: row[0],
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
    closeTime: row[6]
  }));
}


/** Load the most recent executed spot trade for an immediate initial price. */
export async function getLatestTrade(symbol) {
  const params = new URLSearchParams({ symbol, limit: "1" });
  const response = await fetch("https://data-api.binance.vision/api/v3/trades?" + params.toString());
  if (!response.ok) throw new Error("Binance trades API error: " + response.status);

  const trades = await response.json();
  if (!Array.isArray(trades) || trades.length === 0) return null;

  const trade = trades[trades.length - 1];
  return { price: Number(trade.price), time: Number(trade.time) };
}
