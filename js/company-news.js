const API = "https://api.quotelinks.com/v1/news/";
const LATEST_API = API + "latest";
const CORS_PROXY = "https://proxy.cors.dev/";
const CACHE_MS = 15 * 60 * 1000;

const US = [
  ["AAPL","Apple"],["GOOGL","Alphabet"],["MSFT","Microsoft"],["NVDA","NVIDIA"],["AMZN","Amazon"],
  ["AVGO","Broadcom"],["META","Meta Platforms"],["TSLA","Tesla"],["LLY","Eli Lilly"],["BRK.B","Berkshire Hathaway"],
  ["WMT","Walmart"],["MU","Micron Technology"],["V","Visa"],["JPM","JPMorgan Chase"],["AMD","AMD"],
  ["XOM","Exxon Mobil"],["JNJ","Johnson & Johnson"],["MA","Mastercard"],["CSCO","Cisco"],["ABBV","AbbVie"],
  ["PLTR","Palantir"],["COST","Costco"],["CVX","Chevron"],["PANW","Palo Alto Networks"],["PG","Procter & Gamble"],
  ["KO","Coca-Cola"],["ORCL","Oracle"],["GE","GE Aerospace"],["MRK","Merck"],["HD","Home Depot"],
  ["BAC","Bank of America"],["UNH","UnitedHealth"],["INTC","Intel"],["ANET","Arista Networks"],["PM","Philip Morris"],
  ["RTX","RTX"],["TMO","Thermo Fisher"],["CAT","Caterpillar"],["NFLX","Netflix"],["IBM","IBM"],
  ["TXN","Texas Instruments"],["CRWD","CrowdStrike"],["MS","Morgan Stanley"],["AMGN","Amgen"],["WFC","Wells Fargo"],
  ["GS","Goldman Sachs"],["AMAT","Applied Materials"],["APP","AppLovin"],["LOW","Lowe's"],["ADBE","Adobe"]
];
const EU = [
  ["ASML.AS","ASML Holding","ASML"],["RO.SW","Roche","Roche"],["NOVN.SW","Novartis","Novartis"],
  ["AZN.L","AstraZeneca","AstraZeneca"],["SHEL.L","Shell","Shell"],["HSBA.L","HSBC","HSBC"],
  ["OR.PA","L'Oréal","L'Oreal"],["NESN.SW","Nestlé","Nestle"],["SAP.DE","SAP","SAP"],
  ["SIE.DE","Siemens","Siemens"],["MC.PA","LVMH","LVMH"],["TTE.PA","TotalEnergies","TotalEnergies"],
  ["ITX.MC","Inditex","Inditex"],["ALV.DE","Allianz","Allianz"],["BHP.L","BHP","BHP"],
  ["AIR.PA","Airbus","Airbus"],["NOVO-B.CO","Novo Nordisk","Novo Nordisk"],["IBE.MC","Iberdrola","Iberdrola"],
  ["SAN.MC","Banco Santander","Santander"],["RR.L","Rolls-Royce","Rolls-Royce"],["DTE.DE","Deutsche Telekom","Deutsche Telekom"],
  ["ABI.BR","AB InBev","AB InBev"],["SU.PA","Schneider Electric","Schneider Electric"],["SAF.PA","Safran","Safran"],
  ["ABBN.SW","ABB","ABB"],["ULVR.L","Unilever","Unilever"],["CB","Chubb","Chubb"],
  ["RMS.PA","Hermès","Hermes"],["UCG.MI","UniCredit","UniCredit"],["UBSG.SW","UBS","UBS"],
  ["SAN.PA","Sanofi","Sanofi"],["BBVA.MC","BBVA","BBVA"],["AI.PA","Air Liquide","Air Liquide"],
  ["RIO.L","Rio Tinto","Rio Tinto"],["INVE-B.ST","Investor AB","Investor AB"],["BATS.L","British American Tobacco","British American Tobacco"],
  ["ZURN.SW","Zurich Insurance","Zurich Insurance"],["BNP.PA","BNP Paribas","BNP Paribas"],
  ["CFR.SW","Richemont","Richemont"],["BP.L","BP","BP"],["ENEL.MI","Enel","Enel"],
  ["ISP.MI","Intesa Sanpaolo","Intesa Sanpaolo"],["CS.PA","AXA","AXA"],["GSK.L","GSK","GSK"],
  ["ATCO-A.ST","Atlas Copco","Atlas Copco"],["EQNR.OL","Equinor","Equinor"],["CDI.PA","Christian Dior","Christian Dior"],
  ["INGA.AS","ING Group","ING Group"],["NG.L","National Grid","National Grid"],["PRX.AS","Prosus","Prosus"]
].map(([ticker,name,alias])=>({ticker,name,alias}));

const els = {
  usTab:document.getElementById("us-tab"), euTab:document.getElementById("eu-tab"),
  overviewTitle:document.getElementById("overview-title"), overview:document.getElementById("overview"),
  stats:document.getElementById("sentiment-stats"), method:document.getElementById("method-note"),
  positive:document.getElementById("positive-ranking"), negative:document.getElementById("negative-ranking"),
  company:document.getElementById("company"), title:document.getElementById("company-title"),
  status:document.getElementById("status"), news:document.getElementById("news"),
  refresh:document.getElementById("refresh"), list:document.getElementById("company-list")
};
let region = "US";
let marketItems = [];
let europeItems = [];
let selectedItems = [];
let busy = false;

function escapeHtml(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function dateValue(item){const n=Date.parse(item.published||item.pubDate||item.date||"");return Number.isFinite(n)?n:0;}
function dateText(value){const d=new Date(value);return Number.isNaN(d.getTime())?"Дата неизвестна":new Intl.DateTimeFormat("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(d);}
function recent(items){const since=Date.now()-24*60*60*1000;return items.filter(x=>dateValue(x)>=since);}
function getCompanies(){return region==="US"?US:EU;}
function currentCompany(){return getCompanies().find(c=>region==="US"?c[0]===els.company.value:c.ticker===els.company.value);}
function sentiment(item){
  if(region==="US")return item.sentiment?.label||"neutral";
  return scoreHeadline((item.title||"")+" "+(item.summary||""));
}
const positiveWords=["beat","beats","surge","surges","growth","grow","record","profit","profits","upgrade","upgraded","strong","stronger","raises","raised","launch","wins","win","deal","partnership","approval","approved","rebound","gain","gains","bullish","outperform","expands","expansion","revenue up","above expectations","breakthrough","positive","rises","rise","soars","soar"];
const negativeWords=["miss","misses","missed","fall","falls","fell","drop","drops","dropped","decline","declines","loss","losses","cut","cuts","lower","lowers","downgrade","downgraded","weak","weaker","lawsuit","probe","investigation","fine","fined","recall","layoff","layoffs","warning","warns","crash","plunge","plunges","bearish","debt","fraud","delay","delays","negative","slump","slumps","disappoints","disappointing"];
function scoreHeadline(text){
  const t=String(text||"").toLowerCase();
  let score=0;
  for(const w of positiveWords)if(t.includes(w))score++;
  for(const w of negativeWords)if(t.includes(w))score--;
  if(/\b(no|not|never|fails to)\s+(beat|grow|rise|increase|approve)/i.test(t))score--;
  return score>0?"positive":score<0?"negative":"neutral";
}
function itemCompanyMatches(item,company){
  const hay=(item.title||"")+" "+(item.summary||"");
  const aliases=region==="US"?[company[1]]:[company.alias,company.name];
  return aliases.some(a=>a&&new RegExp("(^|[^a-z0-9])"+a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)","i").test(hay));
}
function aggregate(items){
  const cutoff=recent(items);
  const rows=getCompanies().map(c=>{
    const found=cutoff.filter(item=>region==="US"?(item.symbols||[]).some(s=>s.toUpperCase().replace("-",".")===c[0].toUpperCase().replace("-",".")):itemCompanyMatches(item,c));
    const pos=found.filter(x=>sentiment(x)==="positive").length;
    const neg=found.filter(x=>sentiment(x)==="negative").length;
    const neu=found.length-pos-neg;
    return {company:c,items:found,positive:pos,negative:neg,neutral:neu,total:found.length,posShare:found.length?pos/found.length:0,negShare:found.length?neg/found.length:0};
  }).filter(x=>x.total>0);
  return {rows,cutoff};
}
function renderRankings(rows){
  const render=(target,key,cls)=>{
    const sorted=rows.filter(r=>r.total>0&&r[key]>0).sort((a,b)=>b[key]-a[key]||b.total-a.total).slice(0,5);
    target.innerHTML=sorted.length?sorted.map(r=>{
      const c=r.company, ticker=region==="US"?c[0]:c.ticker, name=region==="US"?c[1]:c.name;
      const pct=Math.round(r[key==="positive"?"posShare":"negShare"]*100);
      return '<button class="rank-item" type="button" data-ticker="'+escapeHtml(ticker)+'"><span>'+escapeHtml(name)+'<small>'+escapeHtml(ticker)+' · '+r.total+' публикац.</small></span><span class="rank-score '+cls+'">'+pct+'%</span></button>';
    }).join(""):'<div class="muted-note">Пока недостаточно публикаций за 24 часа.</div>';
    target.querySelectorAll("button[data-ticker]").forEach(b=>b.addEventListener("click",()=>selectCompany(b.dataset.ticker)));
  };
  render(els.positive,"positive","positive");render(els.negative,"negative","negative");
}
function renderOverview(rows,items){
  const counts={positive:0,negative:0,neutral:0};
  for(const item of items)counts[sentiment(item)]++;
  const total=items.length;
  els.overviewTitle.textContent="Краткая оценка ситуации · "+(region==="US"?"США":"Европа");
  if(!total)els.overview.textContent="За последние 24 часа в доступной выборке нет публикаций по этим компаниям. Это не означает, что новостей не было.";
  else if(counts.negative>counts.positive)els.overview.textContent="В заголовках за последние 24 часа преобладает негативная тональность. Это описание формулировок новостей, а не оценка финансового состояния компаний.";
  else if(counts.positive>counts.negative)els.overview.textContent="В заголовках за последние 24 часа преобладает позитивная тональность. Это не означает, что акции должны расти.";
  else els.overview.textContent="Новостной фон смешанный или нейтральный: позитивные и негативные заголовки сбалансированы.";
  els.stats.innerHTML=[["Позитивные",counts.positive,"positive"],["Негативные",counts.negative,"negative"],["Нейтральные",counts.neutral,"neutral"],["Всего",total,"neutral"]].map(([l,n,c])=>'<span class="pill '+c+'">'+l+": "+n+"</span>").join("");
  els.method.textContent=region==="US"?"США: встроенная оценка тональности Quotelinks. Рейтинг строится по доле позитивных/негативных заголовков среди публикаций за 24 часа.": "Европа: тональность оценивается простым словарём по англоязычным заголовкам и описаниям. Метод приблизительный и может ошибаться.";
  const euSourceLink=document.getElementById("eu-source-link");if(euSourceLink)euSourceLink.hidden=region!=="EU";
}
function renderCompanyList(){
  const companies=getCompanies();
  els.list.innerHTML=companies.map(c=>{
    const ticker=region==="US"?c[0]:c.ticker,name=region==="US"?c[1]:c.name;
    return '<button type="button" class="company-button" data-ticker="'+escapeHtml(ticker)+'"><span>'+escapeHtml(name)+'</span><small>'+escapeHtml(ticker)+'</small></button>';
  }).join("");
  els.list.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>selectCompany(b.dataset.ticker)));
}
function populateSelect(){
  const companies=getCompanies(), previous=els.company.value;
  els.company.innerHTML=companies.map(c=>{
    const ticker=region==="US"?c[0]:c.ticker,name=region==="US"?c[1]:c.name;
    return '<option value="'+escapeHtml(ticker)+'">'+escapeHtml(name)+' ('+escapeHtml(ticker)+')</option>';
  }).join("");
  if(companies.some(c=>(region==="US"?c[0]:c.ticker)===previous))els.company.value=previous;
}
async function translateText(value){
  const original=String(value||"").trim();if(!original)return "";
  const key="ru-translation:"+original;
  try{
    const cached=sessionStorage.getItem(key);if(cached)return cached;
  }catch{}
  try{
    const url=new URL("https://translate.googleapis.com/translate_a/single");
    url.search=new URLSearchParams({client:"gtx",sl:"auto",tl:"ru",dt:"t",q:original});
    const response=await fetch(url.toString());
    if(!response.ok)throw new Error("translation HTTP "+response.status);
    const data=await response.json();
    const translated=(data[0]||[]).map(part=>part[0]||"").join("").trim();
    if(!translated)throw new Error("empty translation");
    try{sessionStorage.setItem(key,translated);}catch{}
    return translated;
  }catch{
    // Do not silently leave English text in the news feed if translation fails.
    return "Перевод этого текста временно недоступен.";
  }
}
async function translateNewsItems(items){
  const result=[];
  // Small batches reduce the chance of the translation service rejecting requests.
  for(let i=0;i<items.length;i+=3){
    const batch=await Promise.all(items.slice(i,i+3).map(async item=>({
      ...item,
      title:await translateText(item.title||""),
      summary:await translateText(item.summary||"")
    })));
    result.push(...batch);
  }
  return result;
}
async function renderNews(items){
  if(!items.length){els.news.innerHTML='<div class="empty">Для выбранной компании пока нет публикаций в доступной выборке.</div>';return;}
  els.news.innerHTML='<div class="empty">Перевожу заголовки и описания новостей на русский…</div>';
  const ordered=[...items].sort((a,b)=>dateValue(b)-dateValue(a)).slice(0,10);
  const translated=await translateNewsItems(ordered);
  els.news.innerHTML=translated.map(item=>{
    const label=sentiment(item),tone=label==="positive"?"positive":label==="negative"?"negative":"neutral";
    const pub=item.publisher?.name||item.source||"Источник";
    const url=/^https:\/\//i.test(item.url||"")?item.url:"";
    return '<article><div class="meta"><span>'+escapeHtml(dateText(item.published||item.pubDate))+'</span><span>·</span><span>'+escapeHtml(pub)+'</span><span>·</span><span class="'+tone+'">'+(label==="positive"?"Позитивный заголовок":label==="negative"?"Негативный заголовок":"Нейтральный заголовок")+'</span></div><h3>'+escapeHtml(item.title||"Без заголовка")+'</h3>'+(item.summary?'<p>'+escapeHtml(item.summary)+'</p>':'<p>Краткое описание отсутствует.</p>')+(url?'<a class="article-link" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">Открыть оригинал ↗</a>':"")+'</article>';
  }).join("");
}
async function cachedFetch(key,url){
  try{const c=JSON.parse(sessionStorage.getItem(key)||"null");if(c&&Date.now()-c.time<CACHE_MS)return c.data;}catch{}
  const response=await fetch(url,{cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);
  const data=await response.json();try{sessionStorage.setItem(key,JSON.stringify({time:Date.now(),data}));}catch{}
  return data;
}
async function loadUSMarket(){
  const data=await cachedFetch("stock-market-us-v1",LATEST_API);
  return (data.items||[]).filter(x=>dateValue(x)>Date.now()-24*60*60*1000);
}
function xmlText(value){return String(value||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();}
function buildEuropeQueries(){
  const groups=[];for(let i=0;i<EU.length;i+=10)groups.push(EU.slice(i,i+10));return groups;
}
async function loadEuropeGroup(group,index){
  const terms=group.map(c=>'"'+c.alias.replace(/"/g,"")+'"').join(" OR ");
  const rss="https://news.google.com/rss/search?q="+encodeURIComponent("("+terms+") when:1d")+"&hl=en-US&gl=US&ceid=US:en";
  const urls=[rss,CORS_PROXY+rss];let last;
  for(const url of urls){
    try{
      const response=await fetch(url,{cache:"no-store"});if(!response.ok)throw new Error("RSS HTTP "+response.status);
      const raw=await response.text(),xml=new DOMParser().parseFromString(raw,"application/xml");
      if(xml.querySelector("parsererror"))throw new Error("RSS parse error");
      return [...xml.querySelectorAll("item")].map(node=>{
        const title=xmlText(node.querySelector("title")?.textContent);
        const description=xmlText(node.querySelector("description")?.textContent);
        const source=node.querySelector("source")?.textContent||"Google News";
        return {title,summary:description,published:node.querySelector("pubDate")?.textContent||"",url:node.querySelector("link")?.textContent?.trim()||"",source};
      }).filter(x=>x.title).map(x=>({...x,group:index}));
    }catch(e){last=e;}
  }
  throw last||new Error("RSS unavailable");
}
async function loadEuropeMarket(){
  const cached=sessionStorage.getItem("stock-market-eu-v1");
  if(cached){try{const c=JSON.parse(cached);if(Date.now()-c.time<CACHE_MS)return c.items;}catch{}}
  const groups=buildEuropeQueries();
  const results=await Promise.allSettled(groups.map(loadEuropeGroup));
  const items=results.filter(x=>x.status==="fulfilled").flatMap(x=>x.value);
  const unique=[...new Map(items.map(x=>[x.url||x.title,x])).values()];
  try{sessionStorage.setItem("stock-market-eu-v1",JSON.stringify({time:Date.now(),items:unique}));}catch{}
  const failed=results.filter(x=>x.status==="rejected").length;
  if(!unique.length)throw new Error("Европейская RSS-лента сейчас недоступна.");
  if(failed)els.status.textContent="Европейские новости загружены частично: не удалось получить "+failed+" из "+groups.length+" тематических RSS-запросов.";
  return unique;
}
async function loadSelectedCompany(){
  const c=currentCompany();if(!c)return;
  const ticker=region==="US"?c[0]:c.ticker,name=region==="US"?c[1]:c.name;
  els.title.textContent=name+" · "+ticker;
  els.news.innerHTML='<div class="empty">Загружаю публикации…</div>';
  if(region==="US"){
    try{
      const data=await cachedFetch("stock-company-"+ticker,API+encodeURIComponent(ticker));
      selectedItems=data.items||[];
      els.status.textContent="Новости "+name+": получено "+selectedItems.length+" публикаций от Quotelinks.";
    }catch(e){
      selectedItems=marketItems.filter(x=>(x.symbols||[]).some(s=>s.toUpperCase()===ticker.toUpperCase()));
      els.status.textContent="Не удалось загрузить отдельную ленту "+ticker+". Показаны совпадения из общей рыночной ленты.";
    }
  }else{
    selectedItems=europeItems.filter(x=>itemCompanyMatches(x,c));
    els.status.textContent="Новости "+name+": найдено "+selectedItems.length+" совпадений в европейской RSS-выборке.";
  }
  await renderNews(selectedItems);
}
async function selectCompany(ticker){
  els.company.value=ticker;await loadSelectedCompany();
}
async function switchRegion(next){
  if(busy||region===next)return;
  region=next;
  els.usTab.classList.toggle("active",region==="US");els.euTab.classList.toggle("active",region==="EU");
  els.usTab.setAttribute("aria-selected",String(region==="US"));els.euTab.setAttribute("aria-selected",String(region==="EU"));
  populateSelect();renderCompanyList();await loadRegionData();
}
async function loadRegionData(){
  busy=true;els.refresh.disabled=true;els.status.textContent=region==="US"?"Загружаю рыночную ленту США…":"Загружаю европейские новости…";
  els.overview.textContent="Анализирую публикации…";
  try{
    if(region==="US")marketItems=await loadUSMarket();else europeItems=await loadEuropeMarket();
    const items=region==="US"?marketItems:europeItems.filter(x=>dateValue(x)>Date.now()-24*60*60*1000);
    const {rows,cutoff}=aggregate(items);
    renderOverview(rows,cutoff);renderRankings(rows);
    els.status.textContent=(region==="US"?"США":"Европа")+": в выборке "+cutoff.length+" публикаций за 24 часа. Рейтинг учитывает только эти публикации.";
    await loadSelectedCompany();
  }catch(error){
    els.overview.textContent="Не удалось получить данные. Источник мог быть временно недоступен или ограничить запросы.";
    els.stats.innerHTML="";els.positive.innerHTML='<div class="empty">Нет данных для рейтинга.</div>';els.negative.innerHTML='<div class="empty">Нет данных для рейтинга.</div>';
    els.news.innerHTML='<div class="empty">'+escapeHtml(error.message||"Ошибка загрузки")+'</div>';els.status.textContent="Ошибка загрузки источника.";
  }finally{busy=false;els.refresh.disabled=false;}
}
els.usTab.addEventListener("click",()=>switchRegion("US"));
els.euTab.addEventListener("click",()=>switchRegion("EU"));
els.company.addEventListener("change",loadSelectedCompany);
els.refresh.addEventListener("click",async()=>{try{sessionStorage.removeItem(region==="US"?"stock-market-us-v1":"stock-market-eu-v1");}catch{}await loadRegionData();});
populateSelect();renderCompanyList();loadRegionData();
