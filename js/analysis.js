const LOOKBACK = 6;
const MATCH_COUNT = 35;
const MIN_DISPLAY_CHANGE_PERCENT = 1.5;
const SUMMARY_HORIZONS = [
  { label: "15 секунд", ms: 15_000 },
  { label: "1 минута", ms: 60_000 },
  { label: "5 минут", ms: 300_000 }
];
const DETAIL_HORIZONS = [
  { label: "5 секунд", ms: 5_000 },
  { label: "10 секунд", ms: 10_000 },
  { label: "15 секунд", ms: 15_000 },
  { label: "30 секунд", ms: 30_000 },
  { label: "1 минута", ms: 60_000 },
  { label: "5 минут", ms: 300_000 },
  { label: "15 минут", ms: 900_000 },
  { label: "1 час", ms: 3_600_000 },
  { label: "4 часа", ms: 14_400_000 },
  { label: "24 часа", ms: 86_400_000 }
];

const average = (values) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function formatPercent(value) {
  return (value > 0 ? "+" : "") + value.toFixed(2) + "%";
}

function formatPrice(value) {
  return Number(value).toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8
  });
}

function intervalDuration(candles) {
  const differences = [];
  for (let i = 1; i < Math.min(candles.length, 30); i += 1) {
    const difference = candles[i].time - candles[i - 1].time;
    if (difference > 0) differences.push(difference);
  }
  return differences.length ? average(differences) : 0;
}

function calculateFeatures(candles) {
  const features = [];
  for (let index = 20; index < candles.length; index += 1) {
    const window = candles.slice(index - 20, index);
    const averageRange = average(window.map((c) => c.high - c.low)) || 1e-9;
    const averageVolume = average(window.map((c) => c.volume)) || 1e-9;
    const candle = candles[index];
    features[index] = [
      (candle.close - candle.open) / averageRange,
      (candle.high - candle.low) / averageRange,
      Math.min(candle.volume / averageVolume, 4) / 2
    ];
  }
  return features;
}

function buildMatches(candles, features, currentIndex, horizonMs, candleMs, now) {
  const steps = Math.max(1, Math.ceil(horizonMs / candleMs));
  const matches = [];

  for (let index = 20 + LOOKBACK - 1; index + steps < currentIndex; index += 1) {
    const target = candles[index + steps];
    if (!target || target.closeTime >= now) continue;

    let distance = 0;
    let valid = true;
    for (let offset = 0; offset < LOOKBACK; offset += 1) {
      const historical = features[index - offset];
      const current = features[currentIndex - offset];
      if (!historical || !current) {
        valid = false;
        break;
      }
      for (let feature = 0; feature < 3; feature += 1) {
        distance += (historical[feature] - current[feature]) ** 2;
      }
    }
    if (!valid) continue;

    const change = (target.close / candles[index].close - 1) * 100;
    matches.push({ index, distance, change });
  }

  matches.sort((a, b) => a.distance - b.distance);
  const selected = [];
  for (const match of matches) {
    if (selected.every((item) => Math.abs(item.index - match.index) >= LOOKBACK + 2)) {
      selected.push(match);
    }
    if (selected.length >= MATCH_COUNT) break;
  }
  return selected;
}

function getStats(matches) {
  const changes = matches.map((item) => item.change);
  const sorted = [...changes].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    count: changes.length,
    mean: average(changes),
    median: sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2,
    best: sorted[sorted.length - 1],
    worst: sorted[0]
  };
}

function priceAt(currentPrice, percent) {
  return currentPrice * (1 + percent / 100);
}

function renderHorizonSummary(horizon, candles, features, currentIndex, candleMs, now, currentPrice) {
  if (horizon.ms < candleMs) {
    return `<div class="similarity-row is-unavailable">
      <span class="similarity-horizon">Через ${horizon.label}</span>
      <span>Недоступно: выбранный таймфрейм крупнее этого горизонта</span>
    </div>`;
  }

  const matches = buildMatches(candles, features, currentIndex, horizon.ms, candleMs, now);
  if (!matches.length) {
    return `<div class="similarity-row is-unavailable">
      <span class="similarity-horizon">Через ${horizon.label}</span>
      <span>Недостаточно завершённых исторических примеров</span>
    </div>`;
  }

  const stats = getStats(matches);
  const value = stats.mean;
  if (Math.abs(value) < MIN_DISPLAY_CHANGE_PERCENT) {
    return `<div class="similarity-row is-unavailable">
      <span class="similarity-horizon">Через ${horizon.label}</span>
      <span>Среднее изменение меньше установленного порога ±${MIN_DISPLAY_CHANGE_PERCENT}%</span>
    </div>`;
  }
  const direction = value >= 0 ? "Повышение" : "Понижение";
  const price = priceAt(currentPrice, value);
  const className = value >= 0 ? "is-up" : "is-down";

  return `<div class="similarity-row">
    <div class="similarity-row-top">
      <span class="similarity-horizon">Через ${horizon.label}</span>
      <span class="similarity-count">${stats.count} аналогов</span>
    </div>
    <div class="similarity-direction ${className}">${direction} ${formatPercent(value)}</div>
    <div class="similarity-price">${formatPrice(price)} USDT</div>
  </div>`;
}

function renderDetails(horizon, candles, features, currentIndex, candleMs, now, currentPrice) {
  if (horizon.ms < candleMs) {
    return '<p class="similarity-note">Этот горизонт короче выбранного таймфрейма. Выбери горизонт не меньше интервала свечи.</p>';
  }

  const matches = buildMatches(candles, features, currentIndex, horizon.ms, candleMs, now);
  if (!matches.length) {
    return '<p class="similarity-note">Для этого горизонта пока недостаточно завершённых исторических примеров.</p>';
  }

  const stats = getStats(matches);
  const rows = [
    ["Среднее изменение", stats.mean],
    ["Медианное изменение", stats.median],
    ["Лучший результат", stats.best],
    ["Худший результат", stats.worst]
  ];
  const visibleRows = rows.filter(([, change]) =>
    Math.abs(change) >= MIN_DISPLAY_CHANGE_PERCENT
  );

  return `<div class="similarity-detail-count">Завершённых аналогов: <b>${stats.count}</b></div>
    ${visibleRows.length
      ? `<div class="similarity-stats">
          ${visibleRows.map(([label, change]) => {
            const className = change >= 0 ? "is-up" : "is-down";
            return `<div class="similarity-stat">
              <span>${label}</span>
              <b class="${className}">${formatPercent(change)}</b>
              <strong>${formatPrice(priceAt(currentPrice, change))} USDT</strong>
            </div>`;
          }).join("")}
        </div>`
      : '<p class="similarity-note">Все статистические изменения меньше установленного порога ±${MIN_DISPLAY_CHANGE_PERCENT}%.</p>'}`;
}

/** Render candle strength and live historical-similarity statistics. */
export function renderAnalysis(candles, elements, currentPrice) {
  if (candles.length < 200) {
    elements.strength.textContent = "";
    elements.similarity.textContent = "Мало истории для анализа.";
    return;
  }

  const now = Date.now();
  const currentIndex = candles.length - 1;
  const candleMs = intervalDuration(candles);
  if (!candleMs || currentIndex < 25) {
    elements.similarity.textContent = "Недостаточно данных для анализа.";
    return;
  }

  const features = calculateFeatures(candles);
  const current = candles[currentIndex];
  const [, relativeRange, relativeVolume] = features[currentIndex] || [0, 0, 0];
  const bodyRatio = Math.abs(current.close - current.open) / ((current.high - current.low) || 1e-9);
  const strength = bodyRatio > 0.6 && relativeRange > 1.2
    ? "сильная"
    : bodyRatio < 0.3 ? "нерешительная" : "обычная";
  const direction = current.close >= current.open ? "Зелёная" : "Красная";
  const volumeText = relativeVolume >= 2 ? "не меньше 4" : (relativeVolume * 2).toFixed(1);

  elements.strength.innerHTML =
    direction + ", <b>" + strength + "</b>. Тело занимает " +
    (bodyRatio * 100).toFixed(0) + "% свечи, размах " +
    relativeRange.toFixed(1) + "× от среднего, объём " +
    volumeText + "× от среднего.";

  const livePrice = Number(currentPrice) > 0 ? Number(currentPrice) : current.close;
  const summaries = SUMMARY_HORIZONS.map((horizon) =>
    renderHorizonSummary(horizon, candles, features, currentIndex, candleMs, now, livePrice)
  ).join("");

  const detailsOpen = elements.similarity.querySelector(".similarity-details")?.open || false;
  const selectedHorizon = elements.similarity.querySelector("#similarity-horizon-select")?.value
    || "300000";
  const selected = DETAIL_HORIZONS.find((item) => String(item.ms) === selectedHorizon) || DETAIL_HORIZONS[5];

  elements.similarity.innerHTML = `
    <div class="similarity-total">Найдено похожих исторических ситуаций. Для каждого горизонта учитываются только примеры, у которых этот период уже полностью завершился.</div>
    <div class="similarity-summary">${summaries}</div>
    <details class="similarity-details" ${detailsOpen ? "open" : ""}>
      <summary>Подробнее</summary>
      <label class="similarity-select-label" for="similarity-horizon-select">Горизонт анализа</label>
      <select id="similarity-horizon-select">
        ${DETAIL_HORIZONS.map((item) => `<option value="${item.ms}" ${item.ms === selected.ms ? "selected" : ""} ${item.ms < candleMs ? "disabled" : ""}>${item.label}</option>`).join("")}
      </select>
      <div id="similarity-detail-content">${renderDetails(selected, candles, features, currentIndex, candleMs, now, livePrice)}</div>
    </details>`;

  const select = elements.similarity.querySelector("#similarity-horizon-select");
  const detail = elements.similarity.querySelector("#similarity-detail-content");
  select?.addEventListener("change", () => {
    const horizon = DETAIL_HORIZONS.find((item) => String(item.ms) === select.value);
    if (horizon) {
      detail.innerHTML = renderDetails(horizon, candles, features, currentIndex, candleMs, Date.now(), livePrice);
    }
  });
}
