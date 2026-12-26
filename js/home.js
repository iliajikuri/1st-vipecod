const legacyParams = new URLSearchParams(window.location.search);
if (legacyParams.has("symbol") || legacyParams.has("tf")) {
  const legacyTarget = new URL("./crypto.html", window.location.href);
  for (const key of ["symbol", "tf"]) {
    if (legacyParams.has(key)) legacyTarget.searchParams.set(key, legacyParams.get(key));
  }
  window.location.replace(legacyTarget.toString());
}

const CORS_PROXY = "https://proxy.cors.dev/";
const RSS_FEEDS = [
  { url: "https://feeds.bbci.co.uk/news/world/rss.xml", target: "world-news", tag: "Мир" },
  { url: "https://feeds.bbci.co.uk/news/business/rss.xml", target: "business-news", tag: "Бизнес" },
  { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", target: "business-news", tag: "Технологии" }
];
const els = {
  world: document.getElementById("world-news"),
  business: document.getElementById("business-news"),
  market: document.getElementById("market-news"),
  status: document.getElementById("status")
};
document.getElementById("today").textContent = new Intl.DateTimeFormat("ru-RU", {
  weekday: "long", day: "numeric", month: "long", year: "numeric"
}).format(new Date());

function safeText(value = "") {
  return String(value).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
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
async function translateItems(items) {
  const result = [];
  for (let i = 0; i < items.length; i += 3) {
    const batch = await Promise.all(items.slice(i, i + 3).map(async item => ({
      ...item,
      title: await translateText(item.title),
      summary: await translateText(item.summary)
    })));
    result.push(...batch);
  }
  return result;
}
function dateText(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
  }).format(d);
}
function card({ title, summary, url, date, source, tag }) {
  const a = document.createElement("article");
  a.className = "news-card";
  const meta = document.createElement("div");
  meta.className = "meta";
  const tagEl = document.createElement("span");
  tagEl.className = "tag";
  tagEl.textContent = tag || "Новости";
  const sourceEl = document.createElement("span");
  sourceEl.textContent = source || "";
  const dateEl = document.createElement("span");
  dateEl.textContent = dateText(date);
  meta.append(tagEl, sourceEl, dateEl);
  const h = document.createElement("h3");
  if (url && /^https:\/\//i.test(url)) {
    const link = document.createElement("a");
    link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
    link.textContent = title || "Без заголовка";
    h.append(link);
  } else h.textContent = title || "Без заголовка";
  a.append(meta, h);
  if (summary) {
    const p = document.createElement("p");
    p.textContent = summary;
    a.append(p);
  }
  return a;
}
async function loadRss(feed) {
  const urls = [feed.url, CORS_PROXY + feed.url];
  let lastError;
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const xmlText = await response.text();
      const xml = new DOMParser().parseFromString(xmlText, "application/xml");
      if (xml.querySelector("parsererror")) throw new Error("Некорректный RSS");
      return [...xml.querySelectorAll("item")].slice(0, 5).map(item => ({
        title: safeText(item.querySelector("title")?.textContent),
        summary: safeText(item.querySelector("description")?.textContent).slice(0, 230),
        url: item.querySelector("link")?.textContent?.trim() || "",
        date: item.querySelector("pubDate")?.textContent || "",
        source: "BBC"
      })).filter(item => item.title).map(item => ({ ...item, tag: feed.tag }));
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("RSS недоступен");
}
async function loadMarket() {
  const response = await fetch("https://api.quotelinks.com/v1/news/latest", { cache: "no-store" });
  if (!response.ok) throw new Error("Quotelinks HTTP " + response.status);
  const data = await response.json();
  return (data.items || []).slice(0, 6).map(item => ({
    title: item.title,
    summary: item.summary || "",
    url: item.url,
    date: item.published,
    source: item.publisher?.name || "Финансовое издание",
    tag: (item.symbols || []).slice(0, 3).join(", ") || "Рынки"
  }));
}
function render(target, items, fallback) {
  const node = target === "world-news" ? els.world : target === "business-news" ? els.business : els.market;
  node.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = fallback;
    node.append(empty);
    return;
  }
  items.forEach(item => node.append(card(item)));
}
async function init() {
  const results = await Promise.allSettled(RSS_FEEDS.map(loadRss));
  const world = results[0].status === "fulfilled" ? results[0].value : [];
  const business = [
    ...(results[1].status === "fulfilled" ? results[1].value : []),
    ...(results[2].status === "fulfilled" ? results[2].value : [])
  ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);
  render("world-news", await translateItems(world), "Мировая лента временно недоступна. Проверь подключение или открой источник BBC.");
  render("business-news", await translateItems(business), "Деловая лента временно недоступна.");
  try {
    const market = await loadMarket();
    render("market-news", await translateItems(market), "Пока нет свежих новостей компаний.");
  } catch {
    render("market-news", [], "Финансовая лента временно недоступна.");
  }
  const loaded = [world.length > 0, business.length > 0, els.market.children.length > 0].filter(Boolean).length;
  els.status.textContent = loaded + " из 3 новостных разделов загружено. Источники могут обновляться с задержкой.";
}
init();
