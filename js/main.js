import { getCandles } from "./binance.js";
import { drawCandles } from "./chart.js";
import { renderAnalysis } from "./analysis.js";

const elements = {
  symbol: document.getElementById("sym"),
  timeframe: document.getElementById("tf"),
  price: document.getElementById("price"),
  connection: document.getElementById("connection"),
  chart: document.getElementById("cv"),
  strength: document.getElementById("str"),
  similarity: document.getElementById("sim")
};

let candles = [];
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

function render() {
  if (candles.length === 0) return;

  renderAnalysis(candles, {
    price: elements.price,
    strength: elements.strength,
    similarity: elements.similarity
  });
  drawCandles(elements.chart, candles.slice(-60));
}

function showLivePrice(value) {
  elements.price.textContent =
    "Цена сейчас: " + Number(value).toLocaleString("ru-RU", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 12,
      useGrouping: true
    }) + " USDT";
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
  const streams = normalizedSymbol + "@trade/" +
    normalizedSymbol + "@kline_" + timeframe;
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
        showLivePrice(payload.p);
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

async function loadCandles() {
  const currentRequest = ++requestId;
  const symbol = elements.symbol.value;
  const timeframe = elements.timeframe.value;

  closeStream();
  elements.price.textContent = "Загружаю историю…";
  elements.connection.textContent = "Загрузка исторических данных…";
  elements.strength.textContent = "";
  elements.similarity.textContent = "";

  try {
    let history = await getCandles(symbol, timeframe);

    for (let page = 0; page < 4 && history.length > 0; page += 1) {
      const older = await getCandles(symbol, timeframe, history[0].time - 1);
      if (older.length === 0) break;
      history = older.concat(history);
    }

    if (currentRequest !== requestId) return;

    candles = history;
    const latest = candles[candles.length - 1];
    if (latest) showLivePrice(latest.close);
    render();
    connectStream(symbol, timeframe);
  } catch (error) {
    if (currentRequest !== requestId) return;

    candles = [];
    elements.price.textContent =
      "Не удалось получить данные. Проверьте интернет или доступность Binance в вашей стране.";
    elements.connection.textContent = "Нет данных";
    console.error("Не удалось загрузить свечи Binance:", error);
  }
}

elements.symbol.addEventListener("change", loadCandles);
elements.timeframe.addEventListener("change", loadCandles);
window.addEventListener("beforeunload", closeStream);
loadCandles();
