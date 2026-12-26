import { getCandles, getLatestTrade } from "./binance.js?v=20261226-4";
import { drawCandles } from "./chart.js?v=20261226-4";
import { renderAnalysis } from "./analysis.js?v=20261226-4";

const elements = {
  symbol: document.getElementById("sym"),
  timeframe: document.getElementById("tf"),
  price: document.getElementById("price"),
  chartPrice: document.getElementById("chart-price"),
  connection: document.getElementById("connection"),
  chart: document.getElementById("cv"),
  strength: document.getElementById("str"),
  similarity: document.getElementById("sim")
};

const supportedSymbols = new Set([
  "BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT",
  "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT"
]);
const supportedTimeframes = new Set(["15s", "30s", "1m", "5m", "15m", "1h"]);
const pageParams = new URLSearchParams(window.location.search);
const requestedSymbol = pageParams.get("symbol");
const activeSymbol = supportedSymbols.has(requestedSymbol) ? requestedSymbol : "BTCUSDT";
const requestedTimeframe = pageParams.get("tf");
const activeTimeframe = supportedTimeframes.has(requestedTimeframe) ? requestedTimeframe : "1m";

elements.symbol.value = activeSymbol;
elements.timeframe.value = activeTimeframe;
const activeSymbolName = elements.symbol.selectedOptions[0]?.textContent || activeSymbol;
document.title = activeSymbolName + " · Анализ свечей";
document.querySelector("h1").textContent = activeSymbolName + " · Анализ свечей";

let candles = [];
let livePrice = 0;
let lastTradeTime = 0;
let lastAnalysisUpdate = 0;
let requestId = 0;
let socket = null;
let reconnectTimer = null;
let connectionTimer = null;
let reconnectDelay = 1000;
let streamGeneration = 0;
let endpointIndex = 0;
const websocketEndpoints = [
  "wss://stream.binance.com:443",
  "wss://data-stream.binance.vision:443",
  "wss://stream.binance.com:9443"
];

function intervalMs(timeframe) {
  if (timeframe === "15s") return 15000;
  if (timeframe === "30s") return 30000;
  if (timeframe === "1m") return 60000;
  if (timeframe === "5m") return 300000;
  if (timeframe === "15m") return 900000;
  return 3600000;
}

function formatPrice(value) {
  return Number(value).toLocaleString("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 12,
    useGrouping: true
  });
}

function mergeHistoryPages(older, newer) {
  const merged = new Map();
  for (const candle of [...older, ...newer]) {
    const existing = merged.get(candle.time);
    if (!existing) {
      merged.set(candle.time, { ...candle });
    } else {
      existing.high = Math.max(existing.high, candle.high);
      existing.low = Math.min(existing.low, candle.low);
      existing.volume += candle.volume;
      if (candle.time >= existing.time) existing.close = candle.close;
      if (candle.time < existing.time) existing.open = candle.open;
    }
  }
  return [...merged.values()].sort((a, b) => a.time - b.time);
}

function updateChartPrice(value) {
  elements.chartPrice.textContent = formatPrice(value) + " USDT";
}

function updateTradeCandle(trade) {
  const timeframe = elements.timeframe.value;
  const duration = intervalMs(timeframe);
  const time = Math.floor(Number(trade.T) / duration) * duration;
  const price = Number(trade.p);
  const quantity = Number(trade.q);
  const last = candles[candles.length - 1];

  if (!last || last.time !== time) {
    candles.push({
      time, open: price, high: price, low: price, close: price,
      volume: quantity, closeTime: time + duration - 1
    });
  } else {
    last.high = Math.max(last.high, price);
    last.low = Math.min(last.low, price);
    last.close = price;
    last.volume += quantity;
  }
  if (candles.length > 5000) candles = candles.slice(-5000);
  updateChartPrice(candles[candles.length - 1].close);
}

function render() {
  if (candles.length === 0) return;

  renderAnalysis(candles, {
    strength: elements.strength,
    similarity: elements.similarity
  }, livePrice || candles[candles.length - 1].close);
  drawCandles(elements.chart, candles.slice(-60));
}

function showLivePrice(value) {
  livePrice = Number(value);
  elements.price.textContent = formatPrice(livePrice) + " USDT";
}

function closeStream() {
  streamGeneration += 1;
  window.clearTimeout(reconnectTimer);
  window.clearTimeout(connectionTimer);
  reconnectTimer = null;
  connectionTimer = null;

  if (socket) {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    socket.close();
    socket = null;
  }
}

function connectStream(symbol, timeframe) {
  closeStream();
  const generation = streamGeneration;
  const normalizedSymbol = symbol.toLowerCase();
  const isCustomInterval = timeframe === "15s" || timeframe === "30s";
  const streams = normalizedSymbol + "@trade" + (isCustomInterval ? "" : "/" + normalizedSymbol + "@kline_" + timeframe);
  const endpoint = websocketEndpoints[endpointIndex];
  const url = endpoint + "/stream?streams=" + streams;

  elements.connection.textContent = "Подключение к Binance (" + (endpointIndex + 1) + "/" + websocketEndpoints.length + ")…";
  try {
    socket = new WebSocket(url);
  } catch (error) {
    scheduleReconnect(symbol, timeframe, generation, error);
    return;
  }

  connectionTimer = window.setTimeout(() => {
    if (generation !== streamGeneration || !socket || socket.readyState !== WebSocket.CONNECTING) return;
    elements.connection.textContent = "Сервер не ответил за 8 секунд. Переключаю адрес…";
    socket.close();
  }, 8000);

  socket.onopen = () => {
    if (generation !== streamGeneration) return;
    window.clearTimeout(connectionTimer);
    connectionTimer = null;
    reconnectDelay = 1000;
    elements.connection.textContent = "Онлайн · Binance · " + endpoint.replace("wss://", "");
  };

  socket.onmessage = (event) => {
    if (generation !== streamGeneration) return;

    try {
      const message = JSON.parse(event.data);
      const payload = message.data;
      if (!payload) return;

      if (payload.e === "trade" || payload.e === "aggTrade") {
        const tradeTime = Number(payload.T || payload.E || 0);
        if (tradeTime >= lastTradeTime) {
          lastTradeTime = tradeTime;
          showLivePrice(payload.p);
        }
        updateTradeCandle(payload);
        const analysisNow = Date.now();
        if (analysisNow - lastAnalysisUpdate >= 1000) {
          lastAnalysisUpdate = analysisNow;
          render();
        }
        elements.connection.textContent = "Онлайн · последняя сделка " + new Date(payload.T || payload.E).toLocaleTimeString("ru-RU");
        return;
      }

      if (payload.e === "kline" && payload.k) {
        const kline = payload.k;
        const candle = {
          time: kline.t,
          open: Number(kline.o),
          high: Number(kline.h),
          low: Number(kline.l),
          close: Number(kline.c),
          volume: Number(kline.v),
          closeTime: kline.T
        };

        const lastIndex = candles.length - 1;
        if (lastIndex >= 0 && candles[lastIndex].time === candle.time) {
          candles[lastIndex] = candle;
        } else {
          candles.push(candle);
        }

        if (candles.length > 5000) candles = candles.slice(-5000);
        updateChartPrice(candle.close);
        if (!livePrice) showLivePrice(candle.close);
        render();
      }
    } catch (error) {
      console.error("Ошибка обработки потока Binance:", error);
    }
  };

  socket.onerror = () => {
    if (generation === streamGeneration) {
      elements.connection.textContent = "Проблема соединения. Переподключение…";
    }
  };

  socket.onclose = () => {
    if (generation !== streamGeneration) return;
    window.clearTimeout(connectionTimer);
    connectionTimer = null;
    scheduleReconnect(symbol, timeframe, generation);
  };
}

function scheduleReconnect(symbol, timeframe, generation, error) {
  if (generation !== streamGeneration) return;
  if (error) console.error("Ошибка создания WebSocket Binance:", error);
  endpointIndex = (endpointIndex + 1) % websocketEndpoints.length;
  elements.connection.textContent = "Нет соединения. Пробую другой адрес Binance…";
  reconnectTimer = window.setTimeout(() => {
    if (generation === streamGeneration) connectStream(symbol, timeframe);
  }, reconnectDelay);
  reconnectDelay = Math.min(reconnectDelay * 2, 30000);
}

function openSelectedSymbol() {
  const symbol = elements.symbol.value;
  if (!supportedSymbols.has(symbol)) return;

  const url = new URL(window.location.href);
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("tf", elements.timeframe.value);
  const opened = window.open(url.toString(), "_blank");
  if (opened) {
    opened.opener = null;
  } else {
    window.location.assign(url.toString());
  }
}

async function loadCandles() {
  const currentRequest = ++requestId;
  const symbol = activeSymbol;
  const timeframe = elements.timeframe.value;

  closeStream();
  livePrice = 0;
  lastTradeTime = 0;
  lastAnalysisUpdate = 0;
  elements.price.textContent = "Ожидание сделки…";
  elements.chartPrice.textContent = "Загружаю…";
  elements.connection.textContent = "Загрузка исторических данных…";
  elements.strength.textContent = "";
  elements.similarity.textContent = "";

  try {
    let history = await getCandles(symbol, timeframe);

    for (let page = 0; page < 4 && history.length > 0; page += 1) {
      const older = await getCandles(symbol, timeframe, history[0].time - 1);
      if (older.length === 0) break;
      history = mergeHistoryPages(older, history);
    }

    if (currentRequest !== requestId) return;

    const latestTrade = await getLatestTrade(symbol).catch((error) => {
      console.warn("Не удалось получить последнюю сделку через REST Binance:", error);
      return null;
    });
    if (currentRequest !== requestId) return;

    candles = history;
    if (latestTrade && Number.isFinite(latestTrade.price)) {
      lastTradeTime = latestTrade.time || 0;
      showLivePrice(latestTrade.price);
    }
    const latest = candles[candles.length - 1];
    if (latest) updateChartPrice(latest.close);
    render();
    connectStream(symbol, timeframe);
  } catch (error) {
    if (currentRequest !== requestId) return;

    candles = [];
    elements.price.textContent = "Нет данных о последней сделке";
    elements.chartPrice.textContent = "Нет данных";
    elements.connection.textContent = "Нет данных";
    console.error("Не удалось загрузить свечи Binance:", error);
  }
}

elements.symbol.addEventListener("change", openSelectedSymbol);
elements.timeframe.addEventListener("change", loadCandles);
window.addEventListener("beforeunload", closeStream);
loadCandles();
