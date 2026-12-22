/* Travel Assistant Pro 2.2 - natural-language itinerary search assistant */
(function(global,factory){const api=factory(global);if(typeof module==='object'&&module.exports)module.exports=api;global.TravelSearchAssistant=api;})(typeof window!=='undefined'?window:globalThis,function(global){
  'use strict';
  const clean=value=>String(value||'').trim();
  const DEPARTURE_CITIES=['桃園','松山','台中','高雄'];
  const AIRPORT_CODES={桃園:'TPE',松山:'TSA',台中:'RMQ',高雄:'KHH'};
  function matchesDeparture(value,city){const origin=clean(value).replaceAll('臺','台').toUpperCase();return origin.includes(city)||Boolean(AIRPORT_CODES[city]&&origin.split(/[^A-Z]+/).includes(AIRPORT_CODES[city]));}
  const ITTMS_AGENT='3004C5';
  const ALL_OFFICIAL_REGIONS=['日本','韓國','中國','東南亞','中西歐','北歐','南歐','東歐','美加','紐澳','中東非洲'];
  function ittmsUrl(code){if(global.TravelIttmsAgent)return global.TravelIttmsAgent.itinerary(code);const value=clean(code).toUpperCase();return value?`https://itinerary.ittms.com.tw/?travel_no=${encodeURIComponent(value)}&agt_no=${ITTMS_AGENT}`:''}
  function chineseNumber(value){const map={一:1,二:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,十一:11,十二:12};return map[value]||Number(value)||0}
  function moneyValue(value){const source=clean(value).replace(/[,，\s]/g,''),match=source.match(/(\d+(?:\.\d+)?)\s*(萬|千)?/);if(!match)return 0;const multiplier=match[2]==='萬'?10000:match[2]==='千'?1000:1;return Math.round(Number(match[1])*multiplier)}
  function priceRange(source){
    const token='(\\d+(?:\\.\\d+)?\\s*(?:萬|千|元)?)';
    let match=source.match(new RegExp(`${token}\\s*(?:-|~|～|至|到)\\s*${token}`));
    if(match){const a=moneyValue(match[1]),b=moneyValue(match[2]),looksLikeMoney=/萬|千|元/.test(match[0])||a>=1000||b>=1000;if(looksLikeMoney&&!/^[^萬千元]*[月日]/.test(source.slice(match.index+match[0].length)))return {raw:match[0],minPrice:Math.min(a,b),maxPrice:Math.max(a,b)}}
    match=source.match(new RegExp(`${token}\\s*(?:元)?\\s*(?:以內|以下|內|不超過|最高|上限)`));
    if(match)return {raw:match[0],minPrice:0,maxPrice:moneyValue(match[1])};
    match=source.match(new RegExp(`${token}\\s*(?:元)?\\s*(?:以上|起|最低|至少)`));
    if(match)return {raw:match[0],minPrice:moneyValue(match[1]),maxPrice:0};
    match=source.match(new RegExp(`(?:預算|價格|價位)\\s*${token}`));
    if(match)return {raw:match[0],minPrice:0,maxPrice:moneyValue(match[1])};
    return {raw:'',minPrice:0,maxPrice:0};
  }
  const monthToken='([一二兩三四五六七八九十]{1,2}|1[0-2]|0?[1-9])';
  const TAIWAN_HOLIDAYS={
    2026:[['元旦','2026-01-01','2026-01-01',['元旦','跨年','開國紀念日']],['農曆春節','2026-02-14','2026-02-22',['過年','春節','農曆年','農曆春節','新年假期']],['和平紀念日','2026-02-27','2026-03-01',['二二八','228','和平紀念日']],['兒童節及清明節','2026-04-03','2026-04-06',['兒童節','清明','清明節','清明連假']],['勞動節','2026-05-01','2026-05-03',['勞動節','五一勞動節']],['端午節','2026-06-19','2026-06-21',['端午','端午節','端午連假']],['中秋節及教師節','2026-09-25','2026-09-28',['中秋','中秋節','中秋連假','教師節']],['國慶日','2026-10-09','2026-10-11',['國慶','雙十','雙十節','國慶日']],['光復節','2026-10-24','2026-10-26',['光復節','台灣光復節']],['行憲紀念日','2026-12-25','2026-12-27',['行憲紀念日','聖誕節','耶誕節']]],
    2027:[['元旦','2027-01-01','2027-01-03',['元旦','跨年','開國紀念日']],['農曆春節','2027-02-05','2027-02-11',['過年','春節','農曆年','農曆春節','新年假期']],['和平紀念日','2027-02-27','2027-03-01',['二二八','228','和平紀念日']],['兒童節及清明節','2027-04-03','2027-04-06',['兒童節','清明','清明節','清明連假']],['勞動節','2027-04-30','2027-05-02',['勞動節','五一勞動節']],['端午節','2027-06-09','2027-06-09',['端午','端午節','端午連假']],['中秋節','2027-09-15','2027-09-15',['中秋','中秋節','中秋連假']],['教師節','2027-09-28','2027-09-28',['教師節']],['國慶日','2027-10-09','2027-10-11',['國慶','雙十','雙十節','國慶日']],['光復節','2027-10-23','2027-10-25',['光復節','台灣光復節']],['行憲紀念日','2027-12-24','2027-12-26',['行憲紀念日','聖誕節','耶誕節']]]
  };
  const EUROPE_TERMS=['歐洲','英國','英格蘭','蘇格蘭','倫敦','法國','巴黎','義大利','意大利','羅馬','米蘭','威尼斯','德國','慕尼黑','法蘭克福','瑞士','奧地利','維也納','荷蘭','比利時','盧森堡','西班牙','葡萄牙','希臘','捷克','匈牙利','波蘭','斯洛伐克','克羅埃西亞','斯洛維尼亞','塞爾維亞','羅馬尼亞','保加利亞','芬蘭','瑞典','挪威','丹麥','冰島','愛沙尼亞','拉脫維亞','立陶宛','中西歐','東歐','南歐','北歐','巴爾幹','德瑞法','英法','義瑞','西葡'];
  const DESTINATION_ALIASES={
    '北歐':['北歐','芬蘭','挪威','瑞典','丹麥','冰島','赫爾辛基','奧斯陸','斯德哥爾摩','哥本哈根','雷克雅維克'],
    '南歐':['南歐','義大利','意大利','西班牙','葡萄牙','希臘','馬爾他','西葡','伊比利','羅馬','米蘭','威尼斯','巴塞隆納','馬德里','里斯本','雅典'],
    '中西歐':['中西歐','中歐','西歐','法國','德國','瑞士','奧地利','荷蘭','比利時','盧森堡','英國','愛爾蘭','德瑞法','法瑞義','德奧瑞','英法','荷比盧','巴黎','倫敦','維也納','阿姆斯特丹'],
    '東歐':['東歐','捷克','匈牙利','波蘭','斯洛伐克','羅馬尼亞','保加利亞','巴爾幹','克羅埃西亞','斯洛維尼亞','塞爾維亞','波士尼亞','蒙特內哥羅','奧捷','捷奧','布拉格','布達佩斯','華沙'],
    '中亞':['中亞','哈薩克','哈薩克斯坦','烏茲別克','烏茲別克斯坦','吉爾吉斯','吉爾吉斯斯坦','塔吉克','塔吉克斯坦','土庫曼','土庫曼斯坦','撒馬爾罕','塔什干','布哈拉','阿拉木圖','比什凱克'],
    '東北':['東北','仙台','青森','秋田','山形','岩手','福島','藏王','奧入瀨','十和田','銀山溫泉','SDJ','AOJ','AXT','HNA'],
    '北海道':['北海道','札幌','函館','旭川','小樽','富良野','美瑛','SPK','CTS','HKD','AKJ'],
    '北陸':['北陸','富山','金澤','金沢','立山','黑部','白川鄉','合掌村','名古屋','TOY','KMQ','NGO'],
    '東京':['東京','關東','富士山','河口湖','箱根','TYO','NRT','HND'],
    '關東':['關東','東京','富士山','河口湖','箱根','TYO','NRT','HND'],
    '福岡':['福岡','熊本','博多','FUK','KMJ'],
    '關西':['關西','大阪','京都','奈良','神戶','和歌山','OSA','KIX','UKB'],
    '九州':['九州','福岡','熊本','鹿兒島','宮崎','長崎','大分','FUK','KMJ','KOJ'],
    '沖繩':['沖繩','琉球','那霸','OKA'],
    '越南':['越南','河內','峴港','富國島','胡志明','胡志明市','芽莊','下龍灣','沙壩','中越','北越','南越','HAN','DAD','PQC','SGN','CXR'],
    '泰國':['泰國','曼谷','清邁','清萊','普吉島','蘇美島','芭達雅','華欣','考艾','大城','喀比','甲米','皮皮島','BKK','CNX','CEI','HKT','USM','KBV']
  };
  const JAPAN_LIVE_REGIONS=new Set(['東北','北海道','北陸','關西','關東','東京','九州','福岡','沖繩']);
  const EUROPE_CENTRAL_ASIA_LIVE_TERMS={
    北歐:['北歐','芬蘭','挪威','瑞典','丹麥','冰島'],
    南歐:['南歐','義大利','西班牙','葡萄牙','希臘','馬爾他','西葡'],
    中西歐:['中西歐','法國','德國','瑞士','奧地利','荷蘭','比利時','盧森堡','英國','愛爾蘭','德瑞法','荷比盧'],
    東歐:['東歐','捷克','匈牙利','波蘭','斯洛伐克','羅馬尼亞','保加利亞','巴爾幹','克羅埃西亞','斯洛維尼亞','奧捷'],
    中亞:['中亞','哈薩克','烏茲別克','吉爾吉斯','塔吉克','土庫曼']
  };
  const REGION_PREFIXES={北海道:['SPK','CTS','HKD','AKJ'],東京:['TYO','NRT','HND'],關東:['TYO','NRT','HND'],關西:['OSA','KIX','UKB'],九州:['FUK','KMJ','KOJ'],福岡:['FUK'],北陸:['TOY','KMQ'],東北:['SDJ','AOJ','AXT','HNA'],沖繩:['OKA']};
  const REGION_BY_PREFIX={SPK:'北海道',CTS:'北海道',HKD:'北海道',AKJ:'北海道',TYO:'東京',NRT:'東京',HND:'東京',OSA:'關西',KIX:'關西',UKB:'關西',FUK:'福岡',KMJ:'熊本',TOY:'北陸',KMQ:'北陸',SDJ:'東北',OKA:'沖繩',NGO:'名古屋'};
  function regionPriority(trip,keyword){return REGION_PREFIXES[keyword]?.includes(clean(trip.code).toUpperCase().slice(0,3))?0:1}
  function monthSequence(start,end){const months=[];let current=start;for(let count=0;count<12&&current;count++){months.push(current);if(current===end)break;current=current===12?1:current+1}return months}
  const iso=(year,month,day)=>`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  function explicitDateRange(source,now,preferredYear){
    const match=source.match(/(?:(20\d{2})[\/.\-])?(\d{1,2})[\/.](\d{1,2})\s*(?:-|~|～|至|到)\s*(?:(20\d{2})[\/.\-])?(\d{1,2})[\/.](\d{1,2})/);
    const natural=source.match(/(?:(20\d{2})\s*年)?(\d{1,2})\s*月\s*(\d{1,2})\s*日?\s*(?:-|~|～|至|到)\s*(?:(20\d{2})\s*年)?(?:(\d{1,2})\s*月)?\s*(\d{1,2})\s*日/);
    if(!match&&!natural)return null;
    const raw=match||natural,startMonth=Number(raw[2]),startDay=Number(raw[3]),endMonth=Number(raw[5]||startMonth),endDay=Number(raw[6]);
    let startYear=Number(raw[1]||preferredYear||now.getFullYear()),endYear=Number(raw[4]||startYear);
    if(!raw[1]&&!preferredYear&&iso(startYear,endMonth,endDay)<iso(now.getFullYear(),now.getMonth()+1,now.getDate()))startYear++;
    if(!raw[4])endYear=endMonth<startMonth?startYear+1:startYear;
    return {raw:raw[0],from:iso(startYear,startMonth,startDay),to:iso(endYear,endMonth,endDay)};
  }
  function explicitSingleDate(source,now,preferredYear){
    const numeric=source.match(/(?:(20\d{2})[\/.\-])?(\d{1,2})[\/.](\d{1,2})(?!\s*(?:-|~|～|至|到)\s*\d)/);
    const natural=source.match(/(?:(20\d{2})\s*年)?(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
    const match=numeric||natural;if(!match)return null;
    const month=Number(match[2]),day=Number(match[3]);if(month<1||month>12||day<1||day>31)return null;
    let year=Number(match[1]||preferredYear||now.getFullYear());
    if(!match[1]&&!preferredYear&&iso(year,month,day)<iso(now.getFullYear(),now.getMonth()+1,now.getDate()))year++;
    if(day>new Date(year,month,0).getDate())return null;
    const date=iso(year,month,day);return {raw:match[0],from:date,to:date};
  }
  function monthPeriodRange(source,now,preferredYear){
    const pattern=new RegExp(`${monthToken}\\s*月\\s*(上旬|初|初旬|中旬|下旬|底|末)?\\s*(?:-|~|～|至|到)\\s*${monthToken}\\s*月\\s*(上旬|初|初旬|中旬|下旬|底|末)?`),match=source.match(pattern);
    if(!match)return null;
    const startMonth=chineseNumber(match[1]),startPeriod=match[2]||'',endMonth=chineseNumber(match[3]),endPeriod=match[4]||'';
    const startDay=/中旬/.test(startPeriod)?11:/下旬|底|末/.test(startPeriod)?21:1;
    let startYear=preferredYear||now.getFullYear(),endYear=endMonth<startMonth?startYear+1:startYear;
    const endDay=/上旬|初|初旬/.test(endPeriod)?10:/中旬/.test(endPeriod)?20:new Date(endYear,endMonth,0).getDate();
    if(!preferredYear&&iso(endYear,endMonth,endDay)<iso(now.getFullYear(),now.getMonth()+1,now.getDate())){startYear++;endYear++}
    return {raw:match[0],from:iso(startYear,startMonth,startDay),to:iso(endYear,endMonth,endDay)};
  }
  function resolveHoliday(source,now,preferredYear){const today=iso(now.getFullYear(),now.getMonth()+1,now.getDate()),matches=Object.values(TAIWAN_HOLIDAYS).flat().map(([name,from,to,aliases])=>({name,from,to,aliases})).filter(item=>(!preferredYear||Number(item.from.slice(0,4))===preferredYear)&&item.aliases.some(alias=>source.includes(alias))).sort((a,b)=>a.from.localeCompare(b.from));return matches.find(item=>preferredYear||item.to>=today)||matches[matches.length-1]||null}
  function parseSearchRequest(text,now=new Date()){
    const source=clean(text).replace(/臺中(?=(?:機場)?\s*(?:出發|起飛))/g,'台中'),explicitYear=(source.match(/(20\d{2})\s*年?/)||[])[1];
    const budget=priceRange(source);
    const departureCity=DEPARTURE_CITIES.find(city=>new RegExp(`${city}(?:機場)?\\s*(?:出發|起飛)`).test(source))||'';
    const year=explicitYear?Number(explicitYear):source.includes('後年')?now.getFullYear()+2:source.includes('明年')?now.getFullYear()+1:source.includes('今年')?now.getFullYear():0;
    const rangePattern=new RegExp(`${monthToken}\\s*月?\\s*[-~～至到]\\s*${monthToken}\\s*月`),listPattern=new RegExp(`${monthToken}\\s*月?\\s*[、,，及和]\\s*${monthToken}\\s*月`),range=source.match(rangePattern),list=source.match(listPattern);
    let months=[];
    if(range)months=monthSequence(chineseNumber(range[1]),chineseNumber(range[2]));
    else if(list)months=[chineseNumber(list[1]),chineseNumber(list[2])];
    else months=[...source.matchAll(new RegExp(`${monthToken}\\s*月`,'g'))].map(match=>chineseNumber(match[1]));
    months=[...new Set(months.filter(value=>value>=1&&value<=12))];
    let month=months.length===1?months[0]:0;
    const customRange=explicitDateRange(source,now,year)||monthPeriodRange(source,now,year)||explicitSingleDate(source,now,year),holiday=customRange?null:resolveHoliday(source,now,year),dateRange=customRange?[customRange.from,customRange.to]:holiday?[holiday.from,holiday.to]:[];
    if(dateRange.length&&!months.length)months=monthSequence(Number(dateRange[0].slice(5,7)),Number(dateRange[1].slice(5,7)));
    month=months.length===1?months[0]:0;
    const resolvedYear=year||(dateRange.length?Number(dateRange[0].slice(0,4)):0);
    const period=customRange?'':/上旬|月初|初旬/.test(source)?'early':/中旬/.test(source)?'middle':/下旬|月底|月末/.test(source)?'late':'';
    const dayRange=period==='early'?[1,10]:period==='middle'?[11,20]:period==='late'?[21,31]:[];
    const holidayAliases=Object.values(TAIWAN_HOLIDAYS).flat().flatMap(item=>item[3]).sort((a,b)=>b.length-a.length).join('|');
    let keyword=source.replace(budget.raw||/(?!)/g,' ').replace(customRange&&customRange.raw||/(?!)/g,' ').replace(new RegExp(holidayAliases,'g'),' ').replace(new RegExp(`(?:${DEPARTURE_CITIES.join('|')})(?:機場)?\\s*(?:出發|起飛)`,'g'),' ').replace(/20\d{2}\s*年?/g,' ').replace(/今年|明年|後年/g,' ').replace(new RegExp(`${monthToken}\\s*月?\\s*[-~～至到]\\s*${monthToken}\\s*月`,'g'),' ').replace(new RegExp(`${monthToken}\\s*月?\\s*[、,，及和]\\s*${monthToken}\\s*月`,'g'),' ').replace(new RegExp(`${monthToken}\\s*月`,'g'),' ').replace(/上旬|月初|初旬|中旬|下旬|月底|月末/g,' ').replace(/之間出發|期間出發|出發/g,' ').replace(/給我|幫我|請幫我|搜尋|查詢|找出|找|所有|全部|有哪些|行程|團體|旅遊|的|團/g,' ').replace(/[~～，,。！？!?]/g,' ').replace(/\s+/g,' ').trim();
    keyword=keyword.replace(/^日本\s*(?=東北|北海道|北陸|關西|九州|沖繩)/,'').trim();
    keyword=REGION_BY_PREFIX[keyword.toUpperCase()]||keyword;
    return {raw:source,year:resolvedYear,month,months,period,dayRange,dateRange,holiday:holiday&&holiday.name||'',departureCity,keyword,minPrice:budget.minPrice,maxPrice:budget.maxPrice};
  }
  function tripText(trip){const matches=(trip.contentMatches||[]).flatMap(item=>[item.title,item.excerpt,...(item.attractions||[])]);return [trip.code,trip.title,trip.mainTitle,trip.subtitle,trip.destination,trip.raw,trip.fullContent,...(trip.highlights||[]),...matches].join(' ').toLowerCase()}
  function tripDates(trip){const values=[...clean(trip.dates).matchAll(/(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})/g)].map(match=>({year:+match[1],month:+match[2],day:+match[3]}));if(!values.length){const code=clean(trip.code).toUpperCase().match(/^[A-Z]{3}\d{2}[A-Z0-9]{2}(\d{2})(\d{2})(\d{2})/);if(code)values.push({year:2000+Number(code[1]),month:Number(code[2]),day:Number(code[3])})}return values}
  function productKey(trip){const code=clean(trip.code).toUpperCase(),match=code.match(/^([A-Z]{3}\d{2}[A-Z0-9]{2})\d{6}(.*)$/),title=clean(trip.title||trip.mainTitle).replace(/\s+/g,'');return match?`${match[1]}|${match[2]}|${title}`:`${code}|${title}`}
  function dateStrings(trip){const values=[...clean(trip.dates).matchAll(/20\d{2}[\/.-]\d{1,2}[\/.-]\d{1,2}/g)].map(match=>match[0].replace(/[.-]/g,'/'));if(!values.length){const match=clean(trip.code).toUpperCase().match(/^[A-Z]{3}\d{2}[A-Z0-9]{2}(\d{2})(\d{2})(\d{2})/);if(match)values.push(`20${match[1]}/${Number(match[2])}/${Number(match[3])}`)}return values}
  function departureEntries(trip){
    if(Array.isArray(trip.departures)&&trip.departures.length)return trip.departures.map(item=>({...item,date:clean(item.date||item.dates),code:clean(item.code||trip.code).toUpperCase(),seats:Number(item.seats)||0,guaranteedDeparture:item.guaranteedDeparture===true||clean(item.travelStatus)==='1'}));
    const dates=dateStrings(trip),values=dates.length?dates:[clean(trip.dates)].filter(Boolean);
    return values.map(date=>({date,code:clean(trip.code).toUpperCase(),price:trip.price||'',seats:Number(trip.seats)||0,travelStatus:clean(trip.travelStatus),guaranteedDeparture:trip.guaranteedDeparture===true||clean(trip.travelStatus)==='1'}));
  }
  function shortDepartureDate(value){const match=clean(value).match(/20\d{2}[\/.-](\d{1,2})[\/.-](\d{1,2})/);return match?`${Number(match[1])}/${Number(match[2])}`:clean(value)}
  function availabilityText(trip,minSeats=0){return departureEntries(trip).filter(item=>minSeats?item.seats>=minSeats:item.guaranteedDeparture&&item.seats>0).map(item=>`${shortDepartureDate(item.date)}：${item.seats} 席`).join('｜')}
  function isSoldOut(trip){return Object.prototype.hasOwnProperty.call(trip||{},'seats')&&trip.seats!==null&&trip.seats!==undefined&&String(trip.seats).trim()!==''&&Number(trip.seats)<=0}
  function mergeProducts(trips){const groups=new Map(),price=value=>Number((clean(value).replace(/,/g,'').match(/\d{4,6}/)||[])[0])||Infinity;(trips||[]).forEach(trip=>{const key=productKey(trip),existing=groups.get(key),incoming=departureEntries(trip);if(!existing){groups.set(key,{...trip,dates:incoming.map(item=>item.date).filter(Boolean).join('、')||trip.dates||'',departures:incoming,groupedDepartures:incoming.length||1});return}const departures=[...existing.departures];incoming.forEach(item=>{const index=departures.findIndex(saved=>(saved.code&&saved.code===item.code)||(!saved.code&&saved.date===item.date));if(index>=0)departures[index]={...departures[index],...item};else departures.push(item)});departures.sort((a,b)=>clean(a.date).localeCompare(clean(b.date))||clean(a.code).localeCompare(clean(b.code)));if(price(trip.price)<price(existing.price)){existing.price=trip.price;existing.code=trip.code||existing.code;existing.seats=trip.seats;existing.guaranteedDeparture=trip.guaranteedDeparture;existing.travelStatus=trip.travelStatus}existing.departures=departures;existing.dates=[...new Set(departures.map(item=>item.date).filter(Boolean))].join('、');existing.groupedDepartures=departures.length||1;if((trip.highlights||[]).length>(existing.highlights||[]).length)existing.highlights=trip.highlights;existing.raw=existing.raw||trip.raw;existing.fullContent=existing.fullContent||trip.fullContent});return [...groups.values()].map(trip=>({...trip,url:ittmsUrl(trip.code)}))}
  function durationOptions(value){const raw=clean(value).normalize('NFKC');if(!raw)return [];const parts=raw.split(/[、,，\s]+/);if(parts.some(x=>!/^\d{1,2}(?:日|天)?$/.test(x)||Number.parseInt(x)<1))return null;return [...new Set(parts.map(x=>Number.parseInt(x)))];}
  function tripDuration(trip){const field=clean(trip.days).normalize('NFKC').match(/^(\d{1,2})(?:\s*[日天])?$/);const code=clean(trip.code).match(/^[A-Z]{3}(\d{2})/i);const title=clean(trip.title||trip.mainTitle).normalize('NFKC').match(/(\d{1,2})\s*[日天]/);return Number(field?.[1]||code?.[1]||title?.[1])||0}
  function seatQualifiedRows(trips,minSeats){
    if(!minSeats)return trips;
    return trips.flatMap(trip=>{
      const grouped=Array.isArray(trip.departures)&&trip.departures.length;
      const dates=dateStrings(trip);
      const codeDate=dateStrings({code:trip.code})[0];
      const base=grouped?trip:{...trip,dates:dates.length>1?(codeDate||''):trip.dates};
      if(!grouped&&dates.length>1&&!codeDate)return [];
      return departureEntries(base).filter(row=>row.seats>=minSeats).map(row=>({...trip,...row,dates:row.date,departures:undefined}));
    });
  }
  function japanTrip(trip){
    const prefix=clean(trip.code).toUpperCase().slice(0,3);
    if(Object.hasOwn(REGION_BY_PREFIX,prefix)||Object.values(REGION_PREFIXES).some(codes=>codes.includes(prefix)))return true;
    if(global.TravelWordItinerary)return global.TravelWordItinerary.tripMatchesRegion(trip,'日本');
    return /日本|東京|關東|大阪|京都|關西|九州|北海道|沖繩|北陸|名古屋|四國|熊本|福岡|富士山/.test([trip.title,trip.mainTitle,trip.destination].join(' '));
  }
  function searchTrips(trips,request){const keyword=clean(request.keyword).toLowerCase(),months=(request.months&&request.months.length?request.months:request.month?[request.month]:[]).map(Number),dayRange=request.dayRange||[],dateRange=request.dateRange||[],minPrice=Number(request.minPrice)||0,maxPrice=Number(request.maxPrice)||0,filtered=seatQualifiedRows(trips||[],Number(request.minSeats)||0).filter(trip=>{if(request.tripDays?.length&&!request.tripDays.includes(tripDuration(trip)))return false;if(isSoldOut(trip))return false;const text=tripText(trip);if(keyword){const aliases=DESTINATION_ALIASES[request.keyword]||[],keywordMatch=keyword==='日本'?japanTrip(trip):keyword==='歐洲'?EUROPE_TERMS.some(term=>text.includes(term.toLowerCase())):aliases.length?aliases.some(term=>text.includes(term.toLowerCase())):text.includes(keyword);if(!keywordMatch)return false}if(request.guaranteedAvailable&&(!(trip.guaranteedDeparture===true||clean(trip.travelStatus)==='1')||Number(trip.seats)<=0))return false;if(request.departureCity&&!matchesDeparture(trip.departureCity,request.departureCity))return false;const price=moneyValue(trip.price);if((minPrice||maxPrice)&&!price)return false;if(minPrice&&price<minPrice)return false;if(maxPrice&&price>maxPrice)return false;const dates=tripDates(trip);if(request.year&&dates.length&&!dates.some(date=>date.year===request.year))return false;if(months.length&&dates.length&&!dates.some(date=>(!request.year||date.year===request.year)&&months.includes(date.month)))return false;if(dayRange.length&&dates.length&&!dates.some(date=>(!request.year||date.year===request.year)&&(!months.length||months.includes(date.month))&&date.day>=dayRange[0]&&date.day<=dayRange[1]))return false;if(dateRange.length&&dates.length&&!dates.some(date=>{const value=`${date.year}-${String(date.month).padStart(2,'0')}-${String(date.day).padStart(2,'0')}`;return value>=dateRange[0]&&value<=dateRange[1]}))return false;return true});return mergeProducts(filtered).sort((a,b)=>regionPriority(a,request.keyword)-regionPriority(b,request.keyword)||clean(a.dates).localeCompare(clean(b.dates)))}
  function officialSnapshot(cached,fresh){const saved=new Map((cached||[]).map(trip=>[clean(trip.code).toUpperCase(),trip]));return (fresh||[]).map(trip=>{const code=clean(trip.code).toUpperCase();return {...(saved.get(code)||{}),...trip,departures:trip.departures,code}})}
  function officialSearchPlan(request,now=new Date()){
    const keywords=request.keyword==='歐洲'?['歐洲','德瑞法','義大利','北歐','東歐','南歐','西班牙']:request.keyword==='日本'?['日本','東京','關東','北海道','東北','關西','九州','沖繩','北陸','中部','四國']:JAPAN_LIVE_REGIONS.has(request.keyword)?DESTINATION_ALIASES[request.keyword].filter(term=>!(/^[A-Z]{3}$/.test(term))):Object.hasOwn(EUROPE_CENTRAL_ASIA_LIVE_TERMS,request.keyword)?EUROPE_CENTRAL_ASIA_LIVE_TERMS[request.keyword]:request.keyword?[request.keyword]:ALL_OFFICIAL_REGIONS;
    let dateFrom=(request.dateRange||[])[0]||'',dateTo=(request.dateRange||[])[1]||dateFrom;
    const months=(request.months||[]).map(Number).filter(Boolean);
    if(!dateFrom&&months.length){const first=months[0],last=months[months.length-1],startYear=request.year||now.getFullYear()+(first<now.getMonth()+1?1:0),endYear=last<first?startYear+1:startYear;dateFrom=`${startYear}-${String(first).padStart(2,'0')}-01`;dateTo=`${endYear}-${String(last).padStart(2,'0')}-${new Date(endYear,last,0).getDate()}`}
    if(!dateFrom&&request.year){dateFrom=request.year+"-01-01";dateTo=request.year+"-12-31"}if(!dateFrom){const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()),end=new Date(start);end.setFullYear(end.getFullYear()+1);dateFrom=iso(start.getFullYear(),start.getMonth()+1,start.getDate());dateTo=iso(end.getFullYear(),end.getMonth()+1,end.getDate())}
    return {keywords,dateFrom,dateTo};
  }
  function searchSummary(request,results){const monthLabel=request.months?.length>1?`${request.months[0]}–${request.months[request.months.length-1]} 月`:request.month?`${request.month} 月`:'不限',periodLabel={early:'上旬',middle:'中旬',late:'下旬'}[request.period]||'',dateLabel=request.dateRange?.length?(request.dateRange[0]===request.dateRange[1]?request.dateRange[0]:`${request.dateRange[0]}～${request.dateRange[1]}`):`${request.year?request.year+' 年 ':''}${monthLabel}${periodLabel?` ${periodLabel}`:''}`,departures=(results||[]).reduce((sum,trip)=>sum+Math.max(Number(trip.groupedDepartures)||0,dateStrings(trip).length,1),0),priceLabel=request.minPrice&&request.maxPrice?`${Number(request.minPrice).toLocaleString()}～${Number(request.maxPrice).toLocaleString()} 元`:request.maxPrice?`${Number(request.maxPrice).toLocaleString()} 元內`:request.minPrice?`${Number(request.minPrice).toLocaleString()} 元以上`:'不限',availability=request.guaranteedAvailable?'｜條件：官網已成團＋仍有位置':'';return`期間：${dateLabel}｜出發地：${request.departureCity||'不限'}｜目的地：${request.keyword||'不限'}｜價格：${priceLabel}${request.tripDays?.length?'｜天數：'+request.tripDays.join('、')+' 天':''}${request.minSeats?'｜至少 '+request.minSeats+' 席':''}${availability}｜找到 ${(results||[]).length} 種行程、共 ${departures} 個出發日`}
  function excelFiles(rows){
    const encode=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',book=ns+'spreadsheetml/2006/main';
    const relationship=(target,type)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
    const body=rows.map(row=>'<row>'+row.map(v=>'<c t="inlineStr"><is><t>'+encode(v)+'</t></is></c>').join('')+'</row>').join('');
    return [
      {name:'[Content_Types].xml',data:'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'},
      {name:'_rels/.rels',data:relationship('xl/workbook.xml','officeDocument')},
      {name:'xl/workbook.xml',data:'<workbook xmlns="'+book+'" xmlns:r="'+rel+'"><sheets><sheet name="行程" sheetId="1" r:id="rId1"/></sheets></workbook>'},
      {name:'xl/_rels/workbook.xml.rels',data:relationship('worksheets/sheet1.xml','worksheet')},
      {name:'xl/worksheets/sheet1.xml',data:'<worksheet xmlns="'+book+'"><cols><col min="1" max="1" width="58" customWidth="1"/><col min="2" max="7" width="23" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>'}
    ];
  }
  function install(){
    if(typeof document==='undefined'||document.getElementById('searchAssistantSection'))return;
    const panel=document.querySelector('.wrap > .panel'),dbSection=document.getElementById('syncBesttour')?.closest('.section');if(!panel||!dbSection)return;
    const section=document.createElement('section');section.id='searchAssistantSection';section.className='section';section.innerHTML=`<h2>行程搜尋助手 <span class="badge">免付費 AI</span></h2><div class="hint">直接輸入月份、景點與價格，例如「明年 1 月北海道 5 萬內」或「日本 3 萬到 6 萬」。會搜尋目前瀏覽器的行程資料庫與已保存官網全文。</div><label style="margin-top:12px">想找什麼行程？</label><textarea id="assistantSearchInput" placeholder="例如：明年 1 月北海道 5 萬內" style="min-height:90px"></textarea><div style="margin-top:10px"><label for="assistantDepartureAirport">出發機場</label><select id="assistantDepartureAirport"><option value="">不限</option>${DEPARTURE_CITIES.map(city=>`<option value="${city}">${city==='台中'?'臺中':city}（${AIRPORT_CODES[city]}）</option>`).join('')}</select><div class="small">選擇機場後，以這裡的選項為準；選「不限」時仍可在搜尋文字指定出發地。</div></div><div class="grid2" style="margin-top:10px"><div><label>最低價格（選填）</label><input id="assistantMinPrice" type="number" min="0" step="1000" placeholder="例如：30000"></div><div><label>最高價格（選填）</label><input id="assistantMaxPrice" type="number" min="0" step="1000" placeholder="例如：60000"></div></div><div class="small" style="margin-top:5px">可直接寫在搜尋文字裡；金額欄位若有填寫，會以欄位為準。</div><div class="grid2" style="margin-top:10px"><div><label for="assistantTripDays">行程天數（選填，可填多個）</label><input id="assistantTripDays" placeholder="例如：5、7、8"></div><div><label for="assistantMinSeats">旅客人數（選填）</label><input id="assistantMinSeats" type="number" min="1" step="1" placeholder="例如：12"></div></div><div class="small">天數留白不限；填寫人數後，只找單一出發日席次足夠的團。</div><div class="btnrow"><button class="primary" id="assistantSearchButton">搜尋行程</button><button class="dark" id="assistantGuaranteedButton">保證出團＋有位置</button><button id="assistantSelectAll">全選結果</button><button id="assistantClearSelection">取消全選</button></div><div class="small">「保證出團＋有位置」會即時補查官網，只顯示官網已成團且可售席次大於 0 的團。</div><div id="assistantSearchStatus" class="status"></div><div id="assistantSearchResults" style="display:grid;gap:8px;margin-top:12px"></div><div class="btnrow"><button class="dark" id="assistantGenerateCopy">依勾選行程產生文案</button><button id="assistantSendToMarketing">送到行銷素材</button><button id="assistantCopyText">複製文案</button></div><textarea id="assistantCopyOutput" class="output" style="margin-top:10px;min-height:320px" placeholder="勾選行程後產生 LINE 社群文案"></textarea>`;panel.appendChild(section);
    const byId=id=>document.getElementById(id),status=(message,type='ok')=>{const box=byId('assistantSearchStatus');box.textContent=message;box.className='status show '+type};let results=[],materials=null,minSeatsForResults=0;
    const database=()=>global.TravelTripStorage.read();
    const saveDatabase=trips=>{const map=new Map(database().map(trip=>[clean(trip.code).toUpperCase(),trip]));trips.forEach(trip=>{const code=clean(trip.code).toUpperCase();if(code)map.set(code,{...(map.get(code)||{}),...trip,code})});global.TravelTripStorage.write([...map.values()]);global.renderDb?.();document.dispatchEvent(new CustomEvent('travel:database-updated',{detail:{source:'search-assistant'}}))};
    async function fetchOfficial(request){const plan=officialSearchPlan(request),found=[];for(const keyword of plan.keywords){let page=1,totalPages=1;do{const params=new URLSearchParams({keyword,page:String(page),pageSize:'50'});if(plan.dateFrom)params.set('dateFrom',plan.dateFrom.replaceAll('-','/'));if(plan.dateTo)params.set('dateTo',plan.dateTo.replaceAll('-','/'));const response=await fetch('/api/besttour/search?'+params);const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.error?.message||'官網搜尋失敗');found.push(...(payload.data.trips||[]));totalPages=Math.min(100,Number(payload.data.totalPages)||1);page++}while(page<=totalPages)}const unique=[...new Map(found.map(trip=>[clean(trip.code).toUpperCase(),trip])).values()];return unique}
    const selected=()=>[...section.querySelectorAll('.assistant-trip:checked')].map(input=>results[Number(input.value)]).filter(Boolean);
    const controls=document.createElement('div');
    controls.className='btnrow';
    controls.innerHTML='<select id="assistantSort" style="width:auto"><option value="">預設排序</option><option value="price">最低價優先</option><option value="dates">日期由近到遠</option><option value="seats">可售席次由多到少</option></select><button id="assistantExcel">匯出 Excel</button>';
    byId('assistantSearchResults').before(controls);
    const resetMaterials=()=>{materials=null;byId('assistantCopyOutput').value=''};
    section.addEventListener('change',e=>{if(e.target.classList.contains('assistant-trip'))resetMaterials()});
    function sortResults(){
      const mode=byId('assistantSort').value;
      const maxSeats=t=>Math.max(0,...departureEntries(t).map(d=>Number(d.seats)||0));
      if(mode)results.sort((a,b)=>mode==='price'?(moneyValue(a.price)||Infinity)-(moneyValue(b.price)||Infinity):mode==='seats'?maxSeats(b)-maxSeats(a):clean(a.dates).localeCompare(clean(b.dates),'zh-TW',{numeric:true}));
    }
    byId('assistantSort').onchange=()=>{
      const keep=new Set(selected());
      if(!byId('assistantSort').value)results=[...originalResults];
      sortResults();render();
      section.querySelectorAll('.assistant-trip').forEach(el=>el.checked=keep.has(results[Number(el.value)]));
    };
    byId('assistantExcel').onclick=()=>{
      const checked=selected(),list=checked.length?checked:results;
      if(!list.length)return status('尚無可匯出行程。','warn');
      const rows=[['行程','團號','出發日','售價','可售席次','保證出團','連結']];
      for(const trip of list)for(const d of departureEntries(trip)){
        rows.push([trip.title||trip.mainTitle,d.code,d.date,d.price,d.seats,d.guaranteedDeparture?'是':'',ittmsUrl(d.code)]);
      }
      const blob=global.TravelWordItinerary.zip(excelFiles(rows));
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([blob],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      link.download='行程搜尋結果.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    };
    let originalResults=[];
    function render(){const box=byId('assistantSearchResults');box.innerHTML='';results.forEach((trip,index)=>{const label=document.createElement('label');label.className='dbitem';label.style.cssText='cursor:pointer;align-items:flex-start;border:1px solid #e2e8f0;border-radius:10px';const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.className='assistant-trip';checkbox.value=String(index);checkbox.style.cssText='width:auto;margin-top:4px';const info=document.createElement('span'),title=document.createElement('b'),meta=document.createElement('small'),availability=document.createElement('small');title.textContent=`${trip.code||''}｜${trip.title||trip.mainTitle||'未命名行程'}`;title.style.display='block';meta.textContent=[trip.dates,trip.price,trip.airline,trip.groupedDepartures>1?`已合併 ${trip.groupedDepartures} 筆相同行程`:'' ].filter(Boolean).join('・');meta.style.cssText='display:block;color:#64748b;margin-top:4px';availability.textContent=availabilityText(trip,minSeatsForResults)?`各出發日可售席次｜${availabilityText(trip,minSeatsForResults)}`:'';availability.style.cssText='display:block;color:#047857;font-weight:700;margin-top:4px';info.append(title,meta);if(availability.textContent)info.append(availability);label.append(checkbox,info);box.appendChild(label)})}
    async function runSearch(guaranteedAvailable){const button=guaranteedAvailable?byId('assistantGuaranteedButton'):byId('assistantSearchButton'),request=parseSearchRequest(byId('assistantSearchInput').value),fieldMin=Number(byId('assistantMinPrice').value)||0,fieldMax=Number(byId('assistantMaxPrice').value)||0;request.departureCity=byId('assistantDepartureAirport').value||request.departureCity;request.guaranteedAvailable=!!guaranteedAvailable;request.tripDays=durationOptions(byId('assistantTripDays').value);const seats=byId('assistantMinSeats');request.minSeats=Number(seats.value)||0;if(!request.tripDays){status('請輸入有效天數，例如 5、7、8。','warn');return}if(!seats.validity.valid){status('旅客人數請填正整數。','warn');return}if(fieldMin)request.minPrice=fieldMin;if(fieldMax)request.maxPrice=fieldMax;if(request.minPrice&&request.maxPrice&&request.minPrice>request.maxPrice){status('最低價格不能高於最高價格。','warn');return}if(!request.keyword&&!request.months.length&&!request.year&&!request.minPrice&&!request.maxPrice&&!request.departureCity&&!request.tripDays.length&&!request.minSeats){status('請輸入月份、年份、景點、價格、天數、人數或選擇出發機場。','warn');return}resetMaterials();results=[];render();byId('assistantSearchButton').disabled=byId('assistantGuaranteedButton').disabled=true;minSeatsForResults=request.minSeats;try{status(guaranteedAvailable?'正在向 Besttour 官網確認已成團狀態與剩餘席次…':'正在向 Besttour 官網更新最新價格、日期與剩餘席次…','warn');await global.TravelTripStorage.ready;const cached=database(),fresh=await fetchOfficial(request);results=searchTrips(officialSnapshot(cached,fresh),request);originalResults=[...results];sortResults();render();const summary=`${searchSummary(request,results)}｜已依官網最新清單核對 ${fresh.length} 團`;status(summary,results.length?'ok':'warn');try{if(fresh.length){saveDatabase(fresh);await global.TravelTripStorage.flush?.()}}catch(error){status(summary+'｜本機儲存失敗，官網查詢結果仍有效：'+error.message,'warn')}}catch(error){results=(request.minSeats||guaranteedAvailable)?[]:searchTrips(global.TravelCloudDatabase.activeTrips(database()),request);originalResults=[...results];sortResults();render();status(`官網即時資料更新失敗，${(request.minSeats||guaranteedAvailable)?'無法確認可售席次，請稍後再試':'暫時顯示本機快取（網址尚未重新驗證）'}：${error.message}`,'warn')}finally{byId('assistantSearchButton').disabled=byId('assistantGuaranteedButton').disabled=false}}
    byId('assistantSearchButton').onclick=()=>runSearch(false);byId('assistantGuaranteedButton').onclick=()=>runSearch(true);
    byId('assistantSelectAll').onclick=()=>{resetMaterials();section.querySelectorAll('.assistant-trip').forEach(input=>input.checked=true)};byId('assistantClearSelection').onclick=()=>{resetMaterials();section.querySelectorAll('.assistant-trip').forEach(input=>input.checked=false)};
    byId('assistantGenerateCopy').onclick=()=>{const trips=selected();if(!trips.length){status('請先勾選至少一個行程。','warn');return}const items=trips.map(record=>({record})),options={contact:document.getElementById('contact')?.value.trim(),line:document.getElementById('line')?.value.trim()};materials=global.TravelBulkItineraryImport?.joinBatchMaterials(items,options);if(!materials){status('文案模組尚未載入，請重新整理頁面。','warn');return}byId('assistantCopyOutput').value=materials.lineOut;status(`已依照勾選的 ${trips.length} 個行程產生 LINE 社群文案。`)};
    byId('assistantSendToMarketing').onclick=()=>{materials=null;byId('assistantGenerateCopy').click();if(!materials)return;Object.entries(materials).forEach(([id,value])=>{const field=document.getElementById(id);if(field)field.value=value});document.querySelector('.workspace-nav button[data-view="copy"]')?.click();};
    byId('assistantCopyText').onclick=()=>navigator.clipboard.writeText(byId('assistantCopyOutput').value).then(()=>status('文案已複製。')).catch(()=>status('瀏覽器未允許自動複製，請在文字框按 Ctrl+A、Ctrl+C。','warn'));
  }
  if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install()}
  return {excelFiles,ALL_OFFICIAL_REGIONS,parseSearchRequest,tripDates,productKey,ittmsUrl,departureEntries,shortDepartureDate,availabilityText,isSoldOut,mergeProducts,searchTrips,officialSnapshot,officialSearchPlan,searchSummary,install};
});
