const API_URL = "https://data-api.binance.vision/api/v3/klines";

/** Load up to 1,000 candles from Binance. */
export async function getCandles(symbol, interval, endTime) {
  const params = new URLSearchParams({ symbol, interval, limit: "1000" });
  if (endTime !== undefined) params.set("endTime", String(endTime));

  const response = await fetch(API_URL + "?" + params.toString());
  if (!response.ok) throw new Error("Binance API error: " + response.status);

  const rows = await response.json();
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
