'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dns = require('node:dns');
const googleDrive = require('./google-drive-store');
const {openLibrary,openSpotWriter}=require('./word-cloud');
const {syncSpots}=require('./spot-sync');
const catalog=require('./src/cloud-database');

// Render can resolve Besttour's API to an IPv6 route that never completes.
// Prefer the working IPv4 route while still allowing IPv6 as a fallback.
dns.setDefaultResultOrder('ipv4first');

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const MAX_BYTES = 2 * 1024 * 1024;
const ITTMS_AGENT = '3004C5';
const BESTTOUR_HOSTS = new Set(['besttour.com.tw', 'www.besttour.com.tw']);
const ITTMS_HOSTS = new Set(['itinerary.ittms.com.tw']);
const ITINERARY_IMAGE_HOSTS = new Set(['www.hsihung.com.tw','hsihung.com.tw','www.besttour.com.tw','besttour.com.tw']);
const SEARCH_DESTINATION_ALIASES = {
  '越南':['越南','河內','峴港','富國島','胡志明','芽莊','下龍灣','沙壩','中越','北越','南越'],
  '泰國':['泰國','曼谷','清邁','清萊','普吉島','蘇美島','芭達雅','華欣','考艾','大城','喀比','甲米','皮皮島'],
  '中國':['中國','大陸','北京','上海','江南','杭州','蘇州','南京','張家界','湖南','四川','成都','重慶','九寨溝','雲南','昆明','麗江','貴州','桂林','廣西','海南','三亞','西安','陝西','山東','青島','山西','河南','新疆','西藏','內蒙古','東北三省','哈爾濱','大連','甘肅','敦煌','寧夏','福建','廈門','武夷山','廣東','潮汕','黃山','江西']
};
const CHINA_AIRPORT_CODES = ['PEK','PKX','PVG','SHA','CAN','SZX','CTU','TFU','CKG','KMG','XIY','CSX','DYG','XNN','URC','LXA','HGH','NKG','WUH','CGO','TAO','TNA','HRB','DLC','SHE','FOC','XMN','KWL','HAK','SYX','KHN','HFE','TYN','LJG','KWE','INC','HET','DSN','LHW','JHG','WNZ','YIW','WUX','NTG','YNT','WEH','SJW','NNG','ZUH','SWA'];
const BACKGROUND_SEARCH_KEYWORDS=['日本','韓國','中國','東南亞','北歐','美加','紐澳','法國','德國','瑞士','奧地利','荷蘭','比利時','英國','愛爾蘭','義大利','西班牙','葡萄牙','希臘','克羅埃西亞','斯洛維尼亞','馬爾他','捷克','匈牙利','波蘭','斯洛伐克','羅馬尼亞','保加利亞','巴爾幹','土耳其','埃及','杜拜','阿聯酋','摩洛哥','南非','肯亞','約旦','以色列'];
const BACKGROUND_REFRESH_INTERVAL_MS=24*60*60*1000;
let backgroundCatalogController=null;

class FetchError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function validateItineraryUrl(value) {
  const input = String(value || '').trim();
  const tourCode = input.toUpperCase();
  if (/^[A-Z0-9]{10,30}$/.test(tourCode)) {
    return {
      url: new URL(`https://www.besttour.com.tw/itinerary/${tourCode}`),
      provider: 'besttour',
      code: tourCode
    };
  }
  let url;
  try { url = new URL(input); }
  catch { throw new FetchError('INVALID_URL', '請輸入團號，或完整的 Besttour／ITTMS 行程網址。'); }
  if (url.protocol !== 'https:') throw new FetchError('INVALID_PROTOCOL', '官網網址必須以 https:// 開頭。');

  const host = url.hostname.toLowerCase();
  let provider;
  let code;
  if (BESTTOUR_HOSTS.has(host)) {
    const match = url.pathname.match(/^\/itinerary\/([A-Z0-9-]+)\/?$/i);
    if (!match) throw new FetchError('NOT_ITINERARY_URL', '這不是單一 Besttour 行程網址。');
    provider = 'besttour';
    code = match[1].toUpperCase();
  } else if (ITTMS_HOSTS.has(host)) {
    code = String(url.searchParams.get('travel_no') || '').toUpperCase();
    if (!/^[A-Z0-9-]{10,30}$/.test(code)) throw new FetchError('NOT_ITINERARY_URL', 'ITTMS 網址缺少有效的 travel_no 團號。');
    provider = 'ittms';
    url.pathname = '/';
    url.search = '';
    url.searchParams.set('travel_no', code);
    url.searchParams.set('agt_no', ITTMS_AGENT);
  } else {
    throw new FetchError('HOST_NOT_ALLOWED', '只允許讀取 besttour.com.tw 或 itinerary.ittms.com.tw 官網。');
  }
  url.hash = '';
  return { url, provider, code };
}

function validateBesttourUrl(value) {
  const result = validateItineraryUrl(value);
  if (result.provider !== 'besttour') throw new FetchError('HOST_NOT_ALLOWED', '這不是 Besttour 行程網址。');
  return result.url;
}

function decodeEntities(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (_, n) => entities[n.toLowerCase()]);
}

function htmlToText(html) {
  return decodeEntities(String(html || '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ').replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr|section|article)>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function fetchJson(url, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetchImpl(url, { signal: controller.signal, headers: {
      accept: 'application/json', 'accept-language': 'zh-TW,zh;q=0.9',
      'user-agent': 'Travel-Assistant-Pro/1.1 (+https://github.com/ao1712lb45-coder/Travel-Assistant-Pro)'
    }});
    if (!response.ok) throw new FetchError('UPSTREAM_HTTP_ERROR', `官網資料介面回傳 HTTP ${response.status}。`, 502);
    const raw = await response.text();
    if (Buffer.byteLength(raw) > MAX_BYTES) throw new FetchError('PAGE_TOO_LARGE', '官網回傳資料過大，已停止讀取。', 502);
    try { return JSON.parse(raw); }
    catch { throw new FetchError('INVALID_API_RESPONSE', '官網回傳的資料格式無法辨識。', 502); }
  } catch (error) {
    if (error instanceof FetchError) throw error;
    if (error && error.name === 'AbortError') throw new FetchError('TIMEOUT', '官網讀取逾時，請稍後再試。', 504);
    throw new FetchError('UPSTREAM_UNAVAILABLE', '目前無法連接官網資料介面。', 502);
  } finally { clearTimeout(timer); }
}

async function fetchFormJson(url, params, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetchImpl(url, {
      method: 'POST', signal: controller.signal,
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'accept-language': 'zh-TW,zh;q=0.9', 'user-agent': 'Travel-Assistant-Pro/1.1' },
      body: new URLSearchParams(params)
    });
    if (!response.ok) throw new FetchError('UPSTREAM_HTTP_ERROR', `Besttour 搜尋服務回傳 HTTP ${response.status}。`, 502);
    const raw = await response.text();
    if (Buffer.byteLength(raw) > MAX_BYTES * 4) throw new FetchError('PAGE_TOO_LARGE', '官網搜尋結果過大，請縮小日期或地區範圍。', 502);
    try { return JSON.parse(raw); } catch { throw new FetchError('INVALID_API_RESPONSE', 'Besttour 搜尋資料格式無法辨識。', 502); }
  } catch (error) {
    if (error instanceof FetchError) throw error;
    if (error && error.name === 'AbortError') throw new FetchError('TIMEOUT', 'Besttour 搜尋逾時，請縮小範圍再試。', 504);
    throw new FetchError('UPSTREAM_UNAVAILABLE', '目前無法連接 Besttour 搜尋服務。', 502);
  } finally { clearTimeout(timer); }
}

function apiUrl(endpoint, params) {
  const url = new URL(`https://travelapi.besttour.com.tw/api/${endpoint}`);
  Object.entries(params || {}).forEach(([key, value]) => url.searchParams.set(key, value));
  return url;
}

function firstApiRecord(payload) {
  return payload && payload.status === '0' && Array.isArray(payload.data) ? payload.data[0] : null;
}

async function fetchOfficialItinerary(code, fetchImpl, options = {}) {
  const provider = options.provider || 'besttour';
  const infoEndpoint = provider === 'ittms' ? 'travel_detail_info_erp.asp' : 'travel_detail_info.asp';
  const infoParams = provider === 'ittms'
    ? { m_class: '', m_mid: '', travel_no: code, agt_no: ITTMS_AGENT, no: code }
    : { travel_no: code };
  const info = firstApiRecord(await fetchJson(apiUrl(infoEndpoint, infoParams), fetchImpl));
  if (!info || info.status === '1') throw new FetchError('ITINERARY_NOT_FOUND', '官網未回傳這個團號的行程內容，可能已下架。', 404);

  const [flightPayload, featurePayload, calendarPayload] = await Promise.all([
    fetchJson(apiUrl('travel_flight.asp', { travel_no: code }), fetchImpl).catch(() => ({ status: '1', data: [] })),
    fetchJson(apiUrl('travel_detail_feature.asp', { travel_no: code }), fetchImpl).catch(() => ({ status: '1', data: [] })),
    info.id_key ? fetchJson(apiUrl('travel_detail_calendar.asp', { code: info.id_key }), fetchImpl).catch(() => ({ status: '1', data: [] })) : Promise.resolve({ status: '1', data: [] })
  ]);
  const calendarRows = calendarPayload && calendarPayload.status === '0' && Array.isArray(calendarPayload.data)
    ? calendarPayload.data.flatMap(year => (year.data || []).flatMap(month => (month.data || []).map(day => ({
      ...day, dateFull: `${year.year}/${String(month.month).padStart(2, '0')}/${String(day.date).padStart(2, '0')}`
    })))) : [];
  const dates = [...new Set((calendarRows.length ? calendarRows.map(row => row.dateFull) : [info.date]).filter(Boolean))].sort();
  const prices = (calendarRows.length ? calendarRows.map(row => row.price) : [info.mini_price || info.member_price])
    .map(value => Number(String(value || '').replace(/,/g, ''))).filter(value => value > 0);
  const minimumPrice = prices.length ? Math.min(...prices) : null;
  const lowestPriceDeparture = calendarRows
    .map(item => ({ date: item.dateFull, code: String(item.no || '').trim().toUpperCase(), price: Number(String(item.price || '').replace(/,/g, '')) || null }))
    .filter(item => item.code && item.price && item.price === minimumPrice)
    .sort((left, right) => left.date.localeCompare(right.date))[0] || null;
  let lowestPriceUrl = '';
  if (lowestPriceDeparture) {
    if (provider === 'ittms') {
      const url = new URL('https://itinerary.ittms.com.tw/');
      url.searchParams.set('travel_no', lowestPriceDeparture.code);
      url.searchParams.set('agt_no', ITTMS_AGENT);
      lowestPriceUrl = url.href;
    } else {
      lowestPriceUrl = `https://www.besttour.com.tw/itinerary/${lowestPriceDeparture.code}`;
    }
  }
  const flights = flightPayload && flightPayload.status === '0' && Array.isArray(flightPayload.data) ? flightPayload.data : [];
  const features = featurePayload && featurePayload.status === '0' && Array.isArray(featurePayload.data) ? featurePayload.data : [];
  const lines = [
    info.title_1 || info.title_2 || '', `團號 ${code}`, info.day ? `天數 ${info.day}日` : '',
    minimumPrice ? `最低售價 ${minimumPrice.toLocaleString('en-US')}元起` : '', dates.length ? `出發日期 ${dates.join('、')}` : '',
    flights.length ? '參考航班' : '', ...flights.map(item => `${item.name || ''} ${item.flight || ''} ${item.date || ''} ${item.place_1 || ''} ${item.place_2 || ''}`),
    features.length ? '行程亮點' : '', ...features.map(item => `${item.name || ''}\n${htmlToText(item.content || '')}`)
  ].filter(Boolean);
  return { text: lines.join('\n'), source: `${provider}-api`, fields: {
    title: info.title_1 || info.title_2 || '', price: minimumPrice, dates, lowestPriceDeparture, lowestPriceUrl,
    airline: flights.find(item => item.name)?.name || '', flights,
    departures: calendarRows.map(item => ({ date: item.dateFull, code: item.no, price: Number(String(item.price || '').replace(/,/g, '')) || null,
      seats: Number(item.amount) || 0, airline: item.flight_name || '', flight: item.flight || '', departureCity: item.city || '',
      promotions: String(item.promotions || item.promotion || ''), travelStatus: String(item.travel_status == null ? '' : item.travel_status),
      guaranteedDeparture: String(item.travel_status) === '1' || String(item.promotions || item.promotion || '').includes('D') }))
  }};
}

const fetchBesttourApiItinerary = (code, fetchImpl) => fetchOfficialItinerary(code, fetchImpl, { provider: 'besttour' });

async function fetchItinerarySchedule(code, fetchImpl = fetch) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{8,24}$/.test(normalized)) throw new FetchError('INVALID_TOUR_CODE', '團號格式無法辨識。');
  const payload = await fetchJson(apiUrl('travel_detail_schedule.asp', { travel_no:normalized }), fetchImpl);
  const rows = payload && payload.status === '0' && Array.isArray(payload.data) ? payload.data : [];
  return rows.map(row => {
    const views = Array.isArray(row.view) ? row.view : [];
    const abstract = Array.isArray(row.abstract_2) ? row.abstract_2 : [];
    const hotels = row.hotel && Array.isArray(row.hotel.data) ? row.hotel.data : [];
    const attractionDetails = [
      ...abstract.map(item => ({ ...item, _source:'abstract' })),
      ...views.map(item => ({ ...item, _source:'view' }))
    ].map(item => ({
      name:htmlToText(item.name || ''),
      description:[item.memo_1, item.memo_2, item.memo_3].map(htmlToText).filter(Boolean).join('\n'),
      image:item._source === 'view' && /^https:\/\//i.test(String(item.images || '')) ? String(item.images) : '',
      source:item._source
    })).filter(item => item.name);
    const attractions = [...new Set(attractionDetails.map(item => item.name))];
    const content = [row.abstract_1, ...attractions, row.memo_1, row.memo_2, row.memo_3,
      ...views.flatMap(item => [item.name, item.memo_1, item.memo_2, item.memo_3]),
      row.breakfast, row.lunch, row.dinner, ...hotels.map(item => item.name)].map(htmlToText).filter(Boolean).join('\n');
    return { day:Number(row.day) || null, date:String(row.date || ''), title:htmlToText(row.abstract_1 || ''), content, attractions, attractionDetails,
      images:views.map(item => item.images).filter(url => /^https:\/\//i.test(String(url || ''))) };
  });
}

function matchSchedule(schedule, keywords) {
  const compact=text=>text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
  const includes=(text,term)=>text.toLowerCase().includes(term)||Boolean(compact(term)&&compact(text).includes(compact(term)));
  const terms = [...new Set((keywords || []).map(value => String(value).trim().toLowerCase()).filter(Boolean))].slice(0, 30);
  const matches = [];
  schedule.forEach(day => {
    const lower = day.content.toLowerCase();
    const matchedTerms = terms.filter(term => includes(lower,term));
    if (!matchedTerms.length) return;
    const first = Math.min(lower.length,...matchedTerms.map(term => lower.indexOf(term)).filter(index => index >= 0));
    const start = Math.max(0, first - 45), end = Math.min(day.content.length, first + 115);
    const attractionDetails=(day.attractionDetails||[]).filter(item=>matchedTerms.some(term=>includes(item.name,term)||includes(item.description,term)));
    matches.push({ day:day.day, date:day.date, title:day.title, matchedTerms, excerpt:day.content.slice(start, end).replace(/\s+/g, ' '),
      attractions:day.attractions.filter(name => matchedTerms.some(term => includes(name,term))), attractionDetails, images:day.images.slice(0, 4) });
  });
  return matches;
}

async function searchItineraryContents(codes, keywords, fetchImpl = fetch) {
  const list = [...new Set((codes || []).map(value => String(value).trim().toUpperCase()).filter(value => /^[A-Z0-9]{8,24}$/.test(value)))].slice(0, 50);
  const terms = [...new Set((keywords || []).map(value => String(value).trim()).filter(Boolean))].slice(0, 30);
  const results = new Array(list.length); let cursor = 0;
  async function worker() {
    while (cursor < list.length) {
      const index = cursor++, code = list[index];
      try { const schedule = await fetchItinerarySchedule(code, fetchImpl); results[index] = { code, matches:matchSchedule(schedule, terms) }; }
      catch (_) { results[index] = { code, matches:[], failed:true }; }
    }
  }
  await Promise.all(Array.from({ length:Math.min(6, list.length) }, worker));
  const failed = results.filter(item => item?.failed).length;
  return { checked:list.length - failed, failed, results:results.filter(item => item && item.matches.length) };
}

async function fetchItineraryImage(value, fetchImpl = fetch) {
  let url; try { url = new URL(String(value || '')); } catch (_) { throw new FetchError('INVALID_IMAGE_URL', '景點圖片網址無法辨識。'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !(ITINERARY_IMAGE_HOSTS.has(url.hostname.toLowerCase()) || (url.hostname==='dms.hsihung.com.tw' && /^\/api\/hsihung\/\d+$/.test(url.pathname)))) throw new FetchError('IMAGE_HOST_NOT_ALLOWED', '只允許讀取行程官網的景點圖片。', 403);
  const response = await fetchImpl(url, { headers:{ accept:'image/png,image/jpeg,image/webp' }, redirect:'error',signal:AbortSignal.timeout(18000) });
  if (!response.ok) throw new FetchError('IMAGE_FETCH_FAILED', '景點圖片暫時無法讀取。', 502);
  const type = String(response.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (!['image/png','image/jpeg','image/webp'].includes(type)) throw new FetchError('INVALID_IMAGE_TYPE', '景點圖片格式不是 JPG、PNG 或 WebP。', 415);
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > 8 * 1024 * 1024) throw new FetchError('IMAGE_TOO_LARGE', '景點圖片超過 8 MB。', 413);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 8 * 1024 * 1024) throw new FetchError('IMAGE_TOO_LARGE', '景點圖片超過 8 MB。', 413);
  return { data:`data:${type};base64,${bytes.toString('base64')}`, type, name:path.basename(url.pathname) || '景點圖片' };
}

function validSearchDate(value) {
  const text = String(value || '').trim();
  return /^20\d{2}\/\d{2}\/\d{2}$/.test(text) ? text : '//';
}

async function fetchBesttourSearch(query, fetchImpl = fetch) {
  const keyword = String(query.keyword || '').trim().slice(0, 40);
  if (!keyword) throw new FetchError('KEYWORD_REQUIRED', '請輸入地區或關鍵字，例如：東南亞、北海道、沙美島。');
  const page = Math.max(1, Math.min(100, Number(query.page) || 1));
  const pageSize = Math.max(1, Math.min(50, Number(query.pageSize || query.limit) || 50));
  const chinaSearch = keyword === '中國' || keyword === '大陸' || keyword === '中國大陸';
  const payload = await fetchFormJson(apiUrl('query_List_all.asp'), {
    date_from: validSearchDate(query.dateFrom), date_to: validSearchDate(query.dateTo), country: '', day: '',
    price_min: '', price_max: '', city: '', other: '', talent: '', searchTxt: chinaSearch ? '' : keyword, slogan: '', slogan_1: '',
    slogan_2: '', travel_data: '', pageid: String(page), pagesize: String(pageSize), m_class: '', m_mid: ''
  }, fetchImpl);
  const rawRows = payload && payload.status === '0' && Array.isArray(payload.data) ? payload.data : [];
  const searchTerms = (SEARCH_DESTINATION_ALIASES[keyword] || [keyword]).map(term => term.toLowerCase());
  const rows = rawRows.filter(row => { const text=htmlToText([row.name, row.city, row.country, row.slogan, row.slogan_1, row.slogan_2].filter(Boolean).join(' ')).toLowerCase();
    if(chinaSearch)return CHINA_AIRPORT_CODES.some(code=>String(row.id||'').toUpperCase().startsWith(code));
    return searchTerms.some(term=>text.includes(term)); });
  // Besttour's pagecount is the number of pages, not the number of records.
  const totalPages = Math.max(1, Number(payload.pagecount) || 1);
  return {
    keyword, page, pageSize, total: rawRows.length,
    totalPages,
    hasMore: page < totalPages,
    trips: rows.map(row => {
      const code = String(row.id || '').toUpperCase();
      const price = Number(row.member_price || row.price) || 0;
      return {
        code, title: htmlToText(row.name || ''), mainTitle: htmlToText(row.name || ''), subtitle: '',
        price: price ? `${price.toLocaleString('en-US')}元起` : '官網目前未顯示', dates: row.date || '',
        airline: '', destination: row.city || '', highlights: [], days: row.day ? `${row.day}日` : '',
        seats: Number(row.amount_2) || 0, departureCity: row.from_city || '',
        promotions: String(row.promotions || row.promotion || ''),
        travelStatus: String(row.travel_status == null ? '' : row.travel_status),
        guaranteedDeparture: String(row.travel_status) === '1' || String(row.promotions || row.promotion || '').includes('D'),
        url: `https://www.besttour.com.tw/itinerary/${code}`, source: 'besttour-search', updated: new Date().toISOString()
      };
    })
  };
}

async function fetchItineraryPage(rawUrl, fetchImpl = fetch) {
  const requested = validateItineraryUrl(rawUrl);
  const enteredAsCode = /^[A-Z0-9]{10,30}$/i.test(String(rawUrl || '').trim());
  if (enteredAsCode && requested.provider === 'besttour') {
    const apiResult = await fetchOfficialItinerary(requested.code, fetchImpl, { provider:'besttour' });
    return { requestedUrl:requested.url.href, finalUrl:requested.url.href, requestedCode:requested.code,
      provider:requested.provider, text:apiResult.text, source:apiResult.source, fields:apiResult.fields, fetchedAt:new Date().toISOString() };
  }
  if (requested.provider === 'ittms') {
    const apiResult = await fetchOfficialItinerary(requested.code, fetchImpl, { provider: 'ittms' });
    return { requestedUrl: requested.url.href, finalUrl: requested.url.href, requestedCode: requested.code,
      provider: requested.provider, text: apiResult.text, source: apiResult.source, fields: apiResult.fields, fetchedAt: new Date().toISOString() };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let response;
  try { response = await fetchImpl(requested.url, { redirect: 'follow', signal: controller.signal, headers: {
    accept: 'text/html,application/xhtml+xml', 'accept-language': 'zh-TW,zh;q=0.9',
    'user-agent': 'Travel-Assistant-Pro/1.1 (+https://github.com/ao1712lb45-coder/Travel-Assistant-Pro)'
  }}); }
  catch (error) {
    if (error && error.name === 'AbortError') throw new FetchError('TIMEOUT', '官網讀取逾時，請稍後再試。', 504);
    throw new FetchError('UPSTREAM_UNAVAILABLE', '目前無法連接 Besttour 官網。', 502);
  } finally { clearTimeout(timer); }
  if (!response.ok) throw new FetchError('UPSTREAM_HTTP_ERROR', `Besttour 官網回傳 HTTP ${response.status}。`, 502);
  const html = await response.text();
  if (Buffer.byteLength(html) > MAX_BYTES) throw new FetchError('PAGE_TOO_LARGE', '官網頁面過大，已停止讀取。', 502);
  const text = htmlToText(html);
  const hasCode = text.toUpperCase().includes(requested.code) || html.toUpperCase().includes(requested.code);
  if (!hasCode) {
    const apiResult = await fetchOfficialItinerary(requested.code, fetchImpl, { provider: 'besttour' });
    return { requestedUrl: requested.url.href, finalUrl: requested.url.href, requestedCode: requested.code,
      provider: requested.provider, text: apiResult.text, source: apiResult.source, fields: apiResult.fields, fetchedAt: new Date().toISOString() };
  }
  if (text.length < 200) throw new FetchError('CONTENT_INCOMPLETE', '官網內容不完整，請使用貼上整頁文字備援。', 422);
  return { requestedUrl: requested.url.href, finalUrl: requested.url.href, requestedCode: requested.code,
    provider: requested.provider, text, source: 'html', fetchedAt: new Date().toISOString() };
}

const fetchBesttourPage = fetchItineraryPage;

function sendJson(res, status, body) {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': data.length, 'cache-control': 'no-store' });
  res.end(data);
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks=[]; let size=0;
    req.on('data', chunk => { size += chunk.length; if (size > maxBytes) { reject(new FetchError('BODY_TOO_LARGE','同步資料量過大，請分批上傳。',413)); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new FetchError('INVALID_JSON','同步資料格式錯誤。',400)); } });
    req.on('error', reject);
  });
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isAuthorized(req, user, password) {
  if (!password) return true;
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Basic ')) return false;
  try {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const splitAt = decoded.indexOf(':');
    if (splitAt < 0) return false;
    return safeEqual(decoded.slice(0, splitAt), user) && safeEqual(decoded.slice(splitAt + 1), password);
  } catch { return false; }
}

function applySecurityHeaders(res) {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('referrer-policy', 'same-origin');
  res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
}

function requestLogin(res) {
  res.writeHead(401, {
    'www-authenticate': 'Basic realm="Travel Assistant Pro", charset="UTF-8"',
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store'
  });
  res.end('請輸入 Travel Assistant Pro 團隊帳號與密碼。');
}

function taipeiCatalogRange(now=new Date()){
  const values=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now).filter(part=>part.type!=='literal').map(part=>[part.type,Number(part.value)]));
  const endYear=values.year+1,endDay=Math.min(values.day,new Date(Date.UTC(endYear,values.month,0)).getUTCDate()),pad=value=>String(value).padStart(2,'0');
  return{from:`${values.year}/${pad(values.month)}/${pad(values.day)}`,to:`${endYear}/${pad(values.month)}/${pad(endDay)}`};
}
async function fetchBackgroundCatalog(fetchImpl=fetch,now=new Date()){
  const range=taipeiCatalogRange(now),byCode=new Map();
  for(const keyword of BACKGROUND_SEARCH_KEYWORDS){let page=1,totalPages=1;do{const result=await fetchBesttourSearch({keyword,dateFrom:range.from,dateTo:range.to,page,pageSize:50},fetchImpl);for(const trip of result.trips||[]){const code=String(trip.code||'').toUpperCase();if(code)byCode.set(code,trip)}totalPages=Math.min(100,Number(result.totalPages)||1);page++}while(page<=totalPages)}
  return{range,trips:[...byCode.values()]};
}
let backupQueue=Promise.resolve();
function commitCatalog(drive,fetchImpl,input,baseId){
  const task=backupQueue.then(async()=>{
    const [latest]=await googleDrive.listBackups(drive,fetchImpl);
    if((latest?.id||'')!==baseId)throw new googleDrive.GoogleDriveError('STALE_VERSION','雲端版本已更新，請重新同步。',409);
    const previous=catalog.backupTripCount(latest);
    if(previous>0&&input.trips.length<previous*.8)throw new googleDrive.GoogleDriveError('SHRINK','行程數減少超過 20%，已停止覆蓋，請核對雲端版本。',409);
    const backup=await googleDrive.createBackup(drive,input,fetchImpl);
    const retention=await googleDrive.pruneBackups(drive,fetchImpl,3);
    return {...backup,retention};
  });
  backupQueue=task.catch(()=>{});
  return task;
}
const asiaProgress={running:false};
function startAsia(drive){
  if(!drive.configured)return;
  async function run(){
    asiaProgress.running=true;
    delete asiaProgress.error;
    let delay=60000;
    try{
      const result=await require('./asia-backfill').runAsia({
        drive,fetchImpl:fetch,
        async loadTrips(){
          const [latest]=await googleDrive.listBackups(drive);
          if(!latest)throw Error('no backup');
          return (await googleDrive.readBackup(drive,latest.id)).trips;
        },
        schedule:code=>fetchItinerarySchedule(code),image:url=>fetchItineraryImage(url),
        progress:data=>Object.assign(asiaProgress,data,{updated:new Date().toISOString()})
      });
      if(!result.pending)return;
      delay=result.ready?5000:3600000;
    }catch(e){
      asiaProgress.error='等待重試';
      console.warn('Asia spot import',e.code||e.name);
    }finally{asiaProgress.running=false}
    setTimeout(run,delay).unref();
  }
  setTimeout(run,3000).unref();
}
const spotJobs=new WeakMap();
function queueSpots(drive,fetchImpl,trips,previous){
  let job=spotJobs.get(drive);
  if(!job){job={running:false,summary:null};spotJobs.set(drive,job)}
  if(job.running){
    job.next={trips,previous};
    return job.promise;
  }
  job.running=true;
  job.summary=null;
  job.promise=(async()=>{
    try{
      let batch={trips,previous};
      while(batch){
        job.next=null;
        const writer=await openSpotWriter(drive,fetchImpl);
        const options={writer,...batch,schedule:code=>fetchItinerarySchedule(code,fetchImpl),
          image:url=>fetchItineraryImage(url,fetchImpl)};
        const totals={checked:0,added:0,existing:0,failed:0,skipped:0};
        const report=stats=>{
          job.summary={...stats};
          for(const key in totals)job.summary[key]+=totals[key];
        };
        const start=Date.now();
        for(let pass=0;pass<10;pass++){
          const result=await syncSpots({...options,progress:report});
          report(result);
          if(job.next||!result.more||Date.now()-start>240000||result.failed>=5)break;
          for(const key in totals)totals[key]+=result[key];
        }
        batch=job.next;
      }
    }catch{
      job.summary={...job.summary,error:'景點更新未完成，下次同步會再試。行程備份不受影響。'};
    }finally{
      job.running=false;job.next=null;
    }
    return job.summary;
  })();
  return job.promise;
}
function spotStatus(drive){
  const job=spotJobs.get(drive);
  return {running:!!job?.running,summary:job?.summary||null};
}
async function refreshDriveCatalog(drive=googleDrive.driveConfig(),fetchImpl=fetch,now=new Date()){
  if(!drive.configured)return{skipped:true,reason:'Google Drive 尚未完成設定'};
  const backups=await googleDrive.listBackups(drive,fetchImpl),latest=backups[0]?await googleDrive.readBackup(drive,backups[0].id,fetchImpl):{trips:[],clients:[]},official=await fetchBackgroundCatalog(fetchImpl,now),byCode=new Map((latest.trips||[]).map(trip=>[String(trip.code||'').toUpperCase(),trip]));
  let added=0,updated=0;for(const trip of official.trips){const code=String(trip.code||'').toUpperCase(),old=byCode.get(code);if(!old)added++;else if(['title','mainTitle','days','price','dates','seats','travelStatus','guaranteedDeparture','promotions','destination','departureCity'].some(key=>String(old[key]??'')!==String(trip[key]??''))){updated++;}else continue;byCode.set(code,{...(old||{}),...trip,code,updated:new Date(now).toISOString()})}
  if(!added&&!updated){
    const spots=await queueSpots(drive,fetchImpl,[...byCode.values()],async()=>latest.trips);
    return{skipped:false,added,updated,officialCount:official.trips.length,totalTrips:byCode.size,range:official.range,unchanged:true,spots};
  }
  const backup=await commitCatalog(drive,fetchImpl,{trips:catalog.activeTrips([...byCode.values()],now),clients:latest.clients||[],deletedClients:latest.deletedClients||{}},backups[0]?.id||''),retention=backup.retention;
  const spots=await queueSpots(drive,fetchImpl,[...byCode.values()],async()=>latest.trips);
  return{skipped:false,added,updated,officialCount:official.trips.length,totalTrips:byCode.size,clientCount:Array.isArray(latest.clients)?latest.clients.length:0,range:official.range,backupId:backup.id,retention,spots};
}
function startBackgroundCatalogRefresh(options={}){
  const drive=options.drive||googleDrive.driveConfig(),fetchImpl=options.fetchImpl||fetch,intervalMs=Number(options.intervalMs)||BACKGROUND_REFRESH_INTERVAL_MS,initialDelayMs=options.initialDelayMs==null?60_000:Number(options.initialDelayMs);let running=false,lastResult=null,lastError='';
  const run=async()=>{if(running)return;running=true;try{lastResult=await refreshDriveCatalog(drive,fetchImpl);lastError='';console.log('[background-refresh]',JSON.stringify(lastResult))}catch(error){lastError=error?.message||String(error);console.error('[background-refresh]',lastError)}finally{running=false}};
  const first=setTimeout(run,Math.max(0,initialDelayMs));first.unref?.();const timer=setInterval(run,intervalMs);timer.unref?.();return{run,stop(){clearTimeout(first);clearInterval(timer)},status(){return{running,lastResult,lastError}}};
}

function serveFile(res, pathname) {
  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  const target = path.resolve(ROOT, relative);
  if (!target.startsWith(ROOT + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) return false;
  let data = fs.readFileSync(target);
  if (relative === 'index.html') {
    const injection = '<script src="/src/tour-parser.js"></script><script src="/src/daily-prices.js"></script><script src="/src/besttour-url-fetch.js"></script><script src="/src/bulk-itinerary-import.js"></script><script src="/src/recommendation.js"></script><script src="/src/copy-generator.js"></script><script src="/src/marketing-suite.js"></script><script src="/src/crm.js"></script><script src="/src/business-enhancements.js"></script><script src="/src/enterprise-proposal.js"></script><script src="/src/search-assistant.js"></script><script src="/src/cloud-database.js"></script><script src="/src/word-library.js"></script><script src="/src/word-itinerary.js"></script><script src="/src/database-ui-performance.js"></script><script src="/src/app-shell.js"></script><script src="/src/v2-ui.js"></script>';
    data = Buffer.from(data.toString('utf8').replace('</body>', injection + '</body>'));
  }
  const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg' };
  const headers = { 'content-type': types[path.extname(target).toLowerCase()] || 'application/octet-stream' };
  if (path.extname(target).toLowerCase() === '.js') headers['cache-control'] = 'no-cache, must-revalidate';
  res.writeHead(200, headers);
  res.end(data); return true;
}

function createServer(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const drive = options.drive || googleDrive.driveConfig();
  const appUser = options.appUser !== undefined ? options.appUser : (process.env.APP_USER || 'team');
  const appPassword = options.appPassword !== undefined ? options.appPassword : (process.env.APP_PASSWORD || '');
  return http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(res);
      const requestUrl = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && requestUrl.pathname === '/api/health') {
        return sendJson(res, 200, { ok:true, data:{ service:'Travel Assistant Pro', version:'2.2.0', protected:Boolean(appPassword), backgroundRefresh:backgroundCatalogController?backgroundCatalogController.status():{running:false,lastResult:null,lastError:'尚未啟動'} } });
      }
      if (req.method === 'GET' && requestUrl.pathname === '/privacy.html') return serveFile(res, requestUrl.pathname);
      if (!isAuthorized(req, appUser, appPassword)) return requestLogin(res);
      const forwardedProto=String(req.headers['x-forwarded-proto']||'http').split(',')[0].trim();
      const forwardedHost=String(req.headers['x-forwarded-host']||req.headers.host||'localhost').split(',')[0].trim();
      const driveRedirect=`${forwardedProto}://${forwardedHost}/api/google-drive/callback`;
      const driveStateSecret=process.env.GOOGLE_DRIVE_STATE_SECRET || appPassword || drive.clientSecret || 'travel-assistant-drive-setup';
      if(req.method==='GET'&&requestUrl.pathname==='/api/google-drive/status')return sendJson(res,200,{ok:true,data:{oauthReady:drive.oauthReady,configured:drive.configured,folderId:drive.folderId||''}});
      if(req.method==='GET'&&requestUrl.pathname==='/api/google-drive/connect'){
        res.writeHead(302,{location:googleDrive.oauthUrl(drive,driveRedirect,googleDrive.stateToken(driveStateSecret)),'cache-control':'no-store'});return res.end();
      }
      if(req.method==='GET'&&requestUrl.pathname==='/api/google-drive/callback'){
        if(!googleDrive.validState(requestUrl.searchParams.get('state'),driveStateSecret))throw new googleDrive.GoogleDriveError('INVALID_OAUTH_STATE','Google Drive 授權驗證已失效，請重新連接。',400);
        const token=await googleDrive.accessToken(drive,fetchImpl,requestUrl.searchParams.get('code'),driveRedirect);
        const refresh=String(token.refresh_token||'');if(!refresh)throw new googleDrive.GoogleDriveError('NO_REFRESH_TOKEN','Google 未回傳長期授權，請重新連接並同意權限。',400);
        const escaped=refresh.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        const html=`<!doctype html><meta charset="utf-8"><title>Google Drive 授權完成</title><style>body{font-family:system-ui;max-width:760px;margin:60px auto;padding:24px}code{display:block;word-break:break-all;background:#eef6f5;padding:16px;border-radius:10px}b{color:#087a70}</style><h1>Google Drive 授權成功</h1><p>請把下方內容填入 Render 的 <b>GOOGLE_DRIVE_REFRESH_TOKEN</b>，儲存部署後即可關閉此頁。</p><code>${escaped}</code><p>這是私密憑證，請勿貼到聊天室或 GitHub。</p>`;
        res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(html);
      }
      if(req.method==='GET'&&requestUrl.pathname==='/api/asia-import/status'){
        if(asiaProgress.running&&requestUrl.searchParams.has('wait'))await new Promise(resolve=>setTimeout(resolve,12000));
        return sendJson(res,200,{ok:true,data:asiaProgress});
      }
      if(req.method==='GET'&&requestUrl.pathname==='/api/spot-sync/status'){
        const current=spotJobs.get(drive);
        if(current?.running)await Promise.race([current.promise,new Promise(resolve=>setTimeout(resolve,8000).unref())]);
        return sendJson(res,200,{ok:true,data:spotStatus(drive)});
      }
      if(req.method==='POST'&&requestUrl.pathname==='/api/spot-sync/resume'){
        await openLibrary(drive,req.headers['x-word-key'],fetchImpl);
        const [latest,prior]=await googleDrive.listBackups(drive,fetchImpl);
        if(latest){
          const {trips}=await googleDrive.readBackup(drive,latest.id,fetchImpl);
          queueSpots(drive,fetchImpl,trips,async()=>prior?(await googleDrive.readBackup(drive,prior.id,fetchImpl)).trips:trips);
        }
        return sendJson(res,200,{ok:true,data:spotStatus(drive)});
      }
      if(requestUrl.pathname==='/api/word-library'&&['GET','POST'].includes(req.method)){
        const q=requestUrl.searchParams,kind=q.get('kind');
        if(!['spot','draft'].includes(kind))throw new FetchError('BAD_KIND','請選擇景點或草稿');
        const library=await openLibrary(drive,req.headers['x-word-key'],fetchImpl);
        const data=req.method==='POST'?await library.save(kind,await readJsonBody(req,kind==='draft'?64*1024*1024:12*1024*1024)):
          q.has('id')?await library.read(kind,q.get('id')):await library.search(kind,q.get('query'),q.get('region'));
        return sendJson(res,200,{ok:true,data});
      }
      if(req.method==='POST'&&requestUrl.pathname==='/api/google-drive/backups'){
        const input=await readJsonBody(req,64*1024*1024);
        if(typeof input.baseId!=='string'||!Array.isArray(input.trips)||!Array.isArray(input.clients))throw new FetchError('STALE_CLIENT','請重新整理網站後再同步。',409);
        const data=await commitCatalog(drive,fetchImpl,input,input.baseId);
        return sendJson(res,200,{ok:true,data});
      }
      if(req.method==='GET'&&requestUrl.pathname==='/api/google-drive/backups')return sendJson(res,200,{ok:true,data:{backups:await googleDrive.listBackups(drive,fetchImpl)}});
      if(req.method==='GET'&&requestUrl.pathname==='/api/google-drive/backups/restore')return sendJson(res,200,{ok:true,data:await googleDrive.readBackup(drive,requestUrl.searchParams.get('id'),fetchImpl)});
      if (req.method === 'GET' && ['/api/itinerary/fetch', '/api/besttour/fetch'].includes(requestUrl.pathname)) {
        return sendJson(res, 200, { ok: true, data: await fetchItineraryPage(requestUrl.searchParams.get('url'), fetchImpl) });
      }
      if (req.method === 'GET' && requestUrl.pathname === '/api/besttour/search') {
        return sendJson(res, 200, { ok: true, data: await fetchBesttourSearch({
          keyword: requestUrl.searchParams.get('keyword'), dateFrom: requestUrl.searchParams.get('dateFrom'),
          dateTo: requestUrl.searchParams.get('dateTo'), limit: requestUrl.searchParams.get('limit'),
          page: requestUrl.searchParams.get('page'), pageSize: requestUrl.searchParams.get('pageSize')
        }, fetchImpl) });
      }
      if (req.method === 'GET' && requestUrl.pathname === '/api/besttour/content-search') {
        return sendJson(res, 200, { ok:true, data:await searchItineraryContents(
          String(requestUrl.searchParams.get('codes') || '').split(','), String(requestUrl.searchParams.get('keywords') || '').split(','), fetchImpl
        ) });
      }
      if (req.method === 'GET' && requestUrl.pathname === '/api/besttour/image') {
        return sendJson(res, 200, { ok:true, data:await fetchItineraryImage(requestUrl.searchParams.get('url'), fetchImpl) });
      }
      if (req.method === 'GET' && serveFile(res, requestUrl.pathname)) return;
      sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '找不到指定資源。' } });
    } catch (error) {
      const safeError=error;
      const known = safeError instanceof FetchError || safeError instanceof googleDrive.GoogleDriveError;
      sendJson(res, known ? safeError.status : 500, { ok: false, error: { code: known ? safeError.code : 'INTERNAL_ERROR', message: known ? safeError.message : '系統發生未預期錯誤。' } });
    }
  });
}

if (require.main === module) {
  const host = process.env.HOST || '0.0.0.0';
  const drive=googleDrive.driveConfig();
  createServer({drive}).listen(PORT, host, () => {console.log(`Travel Assistant Pro: http://localhost:${PORT}`);startAsia(drive);backgroundCatalogController=startBackgroundCatalogRefresh({drive,initialDelayMs:10_000})});
}

module.exports = { FetchError, ITTMS_AGENT, validateItineraryUrl, validateBesttourUrl, htmlToText, fetchOfficialItinerary,
  fetchBesttourApiItinerary, fetchItinerarySchedule, matchSchedule, searchItineraryContents, fetchItineraryImage, fetchBesttourSearch, fetchItineraryPage, fetchBesttourPage,
  BACKGROUND_SEARCH_KEYWORDS, taipeiCatalogRange, fetchBackgroundCatalog, refreshDriveCatalog, startBackgroundCatalogRefresh, queueSpots, spotStatus,
  safeEqual, isAuthorized, createServer };

