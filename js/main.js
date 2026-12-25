import { getCandles } from "./binance.js";
import { drawCandles } from "./chart.js";
import { renderAnalysis } from "./analysis.js";

const elements = {
  symbol: document.getElementById("sym"),
  timeframe: document.getElementById("tf"),
  price: document.getElementById("price"),
  chart: document.getElementById("cv"),
  strength: document.getElementById("str"),
  similarity: document.getElementById("sim")
};

let candles = [];
let requestId = 0;

function render() {
  if (candles.length === 0) return;

  renderAnalysis(candles, {
    price: elements.price,
    strength: elements.strength,
    similarity: elements.similarity
  });
  drawCandles(elements.chart, candles.slice(-60));
}

async function loadCandles() {
  const currentRequest = ++requestId;
  const symbol = elements.symbol.value;
  const timeframe = elements.timeframe.value;

  elements.price.textContent = "Загружаю…";
  elements.strength.textContent = "";
  elements.similarity.textContent = "";

  try {
    let history = await getCandles(symbol, timeframe);

    for (let page = 0; page < 4 && history.length > 0; page += 1) {
      const older = await getCandles(symbol, timeframe, history[0].time - 1);
      history = older.concat(history);
    }

    if (currentRequest !== requestId) return;
    candles = history;
    render();
  } catch (error) {
    if (currentRequest !== requestId) return;
    candles = [];
    elements.price.textContent =
      "Не удалось получить данные. Проверьте интернет или доступность Binance в вашей стране.";
    console.error("Не удалось загрузить свечи Binance:", error);
  }
}

async function refreshCandles() {
  const currentRequest = requestId;
  if (candles.length === 0) return;

  try {
    const fresh = await getCandles(elements.symbol.value, elements.timeframe.value);
    if (currentRequest !== requestId) return;

    candles = candles
      .filter((candle) => candle.time < fresh[0].time)
      .concat(fresh);
    render();
  } catch (error) {
    if (currentRequest === requestId) {
      elements.price.textContent = "Связь прервалась, цена может быть устаревшей.";
    }
    console.error("Не удалось обновить свечи Binance:", error);
  }
}

elements.symbol.addEventListener("change", loadCandles);
elements.timeframe.addEventListener("change", loadCandles);
window.setInterval(refreshCandles, 15000);
loadCandles();
