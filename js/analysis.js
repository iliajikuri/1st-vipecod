const LOOKBACK = 6;
const FORWARD = 5;
const MATCH_COUNT = 30;

const average = (values) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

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

/** Render candle strength and historical similarity statistics. */
export function renderAnalysis(candles, elements) {
  const closedCandles = candles.filter((c) => c.closeTime < Date.now());

  if (closedCandles.length < 200) {
    elements.price.textContent = "Мало истории для анализа.";
    return;
  }

  const currentCandle = candles[candles.length - 1];
  const last = closedCandles[closedCandles.length - 1];
  elements.price.textContent =
    "Цена сейчас: " + currentCandle.close.toLocaleString("ru-RU") + " USDT";

  const features = calculateFeatures(closedCandles);
  const endIndex = closedCandles.length - 1;
  const [, relativeRange, relativeVolume] = features[endIndex];
  const bodyRatio =
    Math.abs(last.close - last.open) / ((last.high - last.low) || 1e-9);

  const strength =
    bodyRatio > 0.6 && relativeRange > 1.2
      ? "сильная"
      : bodyRatio < 0.3
        ? "нерешительная"
        : "обычная";

  const direction = last.close >= last.open ? "Зелёная" : "Красная";
  const volumeText = relativeVolume >= 2 ? "не меньше 4" : (relativeVolume * 2).toFixed(1);

  elements.strength.innerHTML =
    direction + ", <b>" + strength + "</b>. Тело занимает " +
    (bodyRatio * 100).toFixed(0) + "% свечи, размах " +
    relativeRange.toFixed(1) + "× от среднего, объём " +
    volumeText + "× от среднего.";

  const matches = [];
  let positiveMoves = 0;
  let sampleCount = 0;

  for (let index = 20 + LOOKBACK - 1; index + FORWARD < closedCandles.length; index += 1) {
    const futureReturn =
      (closedCandles[index + FORWARD].close / closedCandles[index].close - 1) * 100;
    sampleCount += 1;
    if (futureReturn > 0) positiveMoves += 1;

    let distance = 0;
    for (let offset = 0; offset < LOOKBACK; offset += 1) {
      for (let feature = 0; feature < 3; feature += 1) {
        distance +=
          (features[index - offset][feature] - features[endIndex - offset][feature]) ** 2;
      }
    }

    if (index <= endIndex - LOOKBACK - FORWARD) {
      matches.push({ index, distance, futureReturn });
    }
  }

  matches.sort((a, b) => a.distance - b.distance);
  const selected = [];

  for (const match of matches) {
    if (selected.every((item) => Math.abs(item.index - match.index) >= LOOKBACK + FORWARD)) {
      selected.push(match);
    }
    if (selected.length === MATCH_COUNT) break;
  }

  if (selected.length === 0) {
    elements.similarity.textContent = "Недостаточно похожих исторических отрезков.";
    return;
  }

  const returns = selected.map((item) => item.futureReturn).sort((a, b) => a - b);
  const count = returns.length;
  const positiveShare = returns.filter((value) => value > 0).length / count;
  const baseline = positiveMoves / sampleCount;
  const uncertainty = 2 * Math.sqrt((baseline * (1 - baseline)) / count);
  const median = (returns[(count - 1) >> 1] + returns[count >> 1]) / 2;

  const comparison =
    Math.abs(positiveShare - baseline) < uncertainty
      ? "Разница с обычным в пределах случайности: явного перевеса нет."
      : "Отличие от обычного заметное, но и оно может быть случайным.";

  elements.similarity.innerHTML =
    "Нашлось " + count + " похожих отрезков по " + LOOKBACK +
    " свечей. Через " + FORWARD + " свечей после них цена была выше в <b>" +
    (positiveShare * 100).toFixed(0) + "%</b> случаев.<br>" +
    "Обычно, без всякого сходства: " + (baseline * 100).toFixed(0) + "%.<br>" +
    "Типичное изменение " + median.toFixed(2) + "%, худшее " +
    returns[0].toFixed(2) + "%, лучшее " + returns[count - 1].toFixed(2) +
    "%. <br><b>" + comparison + "</b>";
}
