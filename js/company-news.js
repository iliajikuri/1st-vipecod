const API = "https://api.quotelinks.com/v1/news/";
const companies = { AAPL: "Apple" };
const els = {
  company: document.getElementById("company"),
  title: document.getElementById("company-title"),
  overview: document.getElementById("overview"),
  stats: document.getElementById("sentiment-stats"),
  status: document.getElementById("status"),
  news: document.getElementById("news"),
  refresh: document.getElementById("refresh")
};
let loading = false;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function formatDate(value, exact) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Дата неизвестна";
  const options = exact
    ? { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("ru-RU", options).format(date);
}
function sentimentLabel(item) {
  const label = item?.sentiment?.label;
  if (label === "positive") return { text: "Позитивный заголовок", cls: "positive" };
  if (label === "negative") return { text: "Негативный заголовок", cls: "negative" };
  return { text: "Нейтральный заголовок", cls: "neutral" };
}
function renderOverview(items, updated) {
  const recent = items.filter(item => {
    const time = Date.parse(item.published);
    return Number.isFinite(time) && Date.now() - time <= 24 * 60 * 60 * 1000;
  });
  const counts = { positive: 0, negative: 0, neutral: 0 };
  for (const item of recent) {
    const label = item?.sentiment?.label;
    if (Object.hasOwn(counts, label)) counts[label] += 1;
  }
  const total = recent.length;
  if (!total) {
    els.overview.textContent = "За последние 24 часа в полученной ленте нет публикаций. Ниже показаны самые свежие доступные материалы.";
  } else if (counts.negative > counts.positive) {
    els.overview.textContent = "В свежих заголовках преобладает негативная тональность. Это повод внимательно прочитать конкретные события, но не доказательство ухудшения бизнеса Apple.";
  } else if (counts.positive > counts.negative) {
    els.overview.textContent = "В свежих заголовках преобладает позитивная тональность. Проверь содержание публикаций: положительная формулировка заголовка сама по себе не означает, что акции обязательно вырастут.";
  } else {
    els.overview.textContent = "Свежая лента выглядит смешанной или нейтральной. По одной тональности заголовков нельзя сделать вывод о положении Apple.";
  }
  els.stats.innerHTML = [
    ["Позитивные", counts.positive, "positive"],
    ["Негативные", counts.negative, "negative"],
    ["Нейтральные", counts.neutral, "neutral"]
  ].map(([label, count, cls]) => `<span class="pill ${cls}">${label}: ${count}</span>`).join("");
}
async function translateText(value) {
  const original = String(value || "").trim();
  if (!original) return original;
  const key = "ru-translation:" + original;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) return cached;
    const endpoint = new URL("https://translate.googleapis.com/translate_a/single");
    endpoint.search = new URLSearchParams({ client: "gtx", sl: "auto", tl: "ru", dt: "t", q: original });
    const response = await fetch(endpoint.toString());
    if (!response.ok) throw new Error("Translation unavailable");
    const data = await response.json();
    const translated = (data[0] || []).map(part => part[0] || "").join("").trim();
    if (!translated) throw new Error("Empty translation");
    sessionStorage.setItem(key, translated);
    return translated;
  } catch { return original; }
}
async function renderNews(items) {
  if (!items.length) {
    els.news.innerHTML = '<div class="empty">Источник пока не вернул новости для этой компании.</div>';
    return;
  }
  const translatedItems = await Promise.all(items.slice(0, 10).map(async item => ({ ...item, title: await translateText(item.title), summary: await translateText(item.summary || "") })));
  els.news.innerHTML = translatedItems.map(item => {
    const tone = sentimentLabel(item);
    const publisher = item.publisher?.name || item.publisher?.domain || "Источник";
    const summary = item.summary || "Краткое описание не предоставлено. Откройте публикацию, чтобы прочитать подробности.";
    const url = /^https:\/\//i.test(item.url || "") ? item.url : "";
    return `<article>
      <div class="meta"><span>${escapeHtml(formatDate(item.published, item.time_exact))}</span><span>·</span><span>${escapeHtml(publisher)}</span><span>·</span><span class="${tone.cls}">${tone.text}</span></div>
      <h3>${escapeHtml(item.title || "Без заголовка")}</h3>
      <p>${escapeHtml(summary)}</p>
      ${url ? `<a class="article-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Открыть оригинал ↗</a>` : ""}
    </article>`;
  }).join("");
}
async function loadNews() {
  if (loading) return;
  loading = true;
  els.refresh.disabled = true;
  const symbol = els.company.value;
  els.title.textContent = `${companies[symbol]} · ${symbol}`;
  els.status.textContent = "Обновляю ленту…";
  els.overview.textContent = "Анализирую последние заголовки…";
  try {
    const response = await fetch(API + encodeURIComponent(symbol), {
      headers: { "Accept": "application/json" },
      cache: "no-store"
    });
    if (!response.ok) {
      if (response.status === 404) throw new Error("Для этой компании источник пока не нашёл новостей.");
      if (response.status === 429) throw new Error("Слишком много запросов. Подожди немного и обнови страницу.");
      throw new Error(`Источник новостей ответил ошибкой ${response.status}.`);
    }
    const data = await response.json();
    const items = Array.isArray(data.items) ? data.items : [];
    renderOverview(items, data.updated);
    await renderNews(items);
    const updated = data.updated ? new Date(data.updated) : null;
    const updatedText = updated && !Number.isNaN(updated.getTime())
      ? new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(updated)
      : "время обновления неизвестно";
    els.status.textContent = `Найдено публикаций: ${items.length}. Данные источника обновлены: ${updatedText} (время Италии).`;
  } catch (error) {
    els.overview.textContent = "Не удалось получить новости. Проверь соединение и попробуй обновить страницу.";
    els.stats.innerHTML = "";
    els.news.innerHTML = `<div class="empty">${escapeHtml(error.message || "Неизвестная ошибка")}</div>`;
    els.status.textContent = "Ошибка загрузки новостей.";
  } finally {
    loading = false;
    els.refresh.disabled = false;
  }
}
els.refresh.addEventListener("click", loadNews);
els.company.addEventListener("change", loadNews);
loadNews();
