/** Draw a simple candlestick chart on a canvas. */
export function drawCandles(canvas, candles) {
  if (!canvas || candles.length === 0) return;

  const context = canvas.getContext("2d");
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.floor(canvas.clientWidth * pixelRatio));
  const height = Math.max(1, Math.floor(canvas.clientHeight * pixelRatio));
  canvas.width = width;
  canvas.height = height;

  const highest = Math.max(...candles.map((candle) => candle.high));
  const lowest = Math.min(...candles.map((candle) => candle.low));
  const priceRange = highest - lowest || 1;
  const candleWidth = width / candles.length;
  const y = (price) => 10 + ((highest - price) / priceRange) * (height - 20);

  candles.forEach((candle, index) => {
    context.fillStyle = candle.close >= candle.open ? "#0a8f62" : "#c23a4f";
    const centerX = index * candleWidth + candleWidth / 2;
    const bodyTop = y(Math.max(candle.open, candle.close));
    const bodyBottom = y(Math.min(candle.open, candle.close));

    context.fillRect(centerX - 1, y(candle.high), 2, y(candle.low) - y(candle.high));
    context.fillRect(
      index * candleWidth + candleWidth * 0.15,
      bodyTop,
      candleWidth * 0.7,
      Math.max(2, bodyBottom - bodyTop)
    );
  });
}
