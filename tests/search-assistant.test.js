'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const {parseSearchRequest,searchTrips,officialSnapshot,officialSearchPlan,ittmsUrl,searchSummary}=require('../src/search-assistant.js');

test('filters both search modes by each airport, accepting official names and codes',()=>{
  const airports=[['桃園','桃園機場','TPE'],['松山','台北松山','TSA'],['台中','臺中機場','RMQ'],['高雄','高雄小港','KHH']];
  const trips=airports.flatMap(([city,name,code])=>[name,code].map((departureCity,index)=>({
    title:city+index,code:code+index,departureCity,guaranteedDeparture:!index,seats:3
  })));
  for(const [city,name,code] of airports){
    assert.deepEqual(searchTrips(trips,{departureCity:city}).map(trip=>trip.departureCity),[name,code]);
    assert.deepEqual(searchTrips(trips,{departureCity:city,guaranteedAvailable:true}).map(trip=>trip.departureCity),[name]);
  }
  assert.equal(searchTrips(trips,{}).length,8);
  assert.equal(parseSearchRequest('臺中機場出發 日本').departureCity,'台中');
});

test('understands next January and a scenic keyword',()=>{const result=parseSearchRequest('給我明年1月所有藏王樹冰的行程',new Date('2026-07-20T00:00:00+08:00'));assert.equal(result.year,2027);assert.equal(result.month,1);assert.equal(result.keyword,'藏王樹冰')});

test('understands a numeric month range without turning it into a calendar date',()=>{const result=parseSearchRequest('10-11月 北海道全部行程');assert.deepEqual(result.months,[10,11]);assert.equal(result.month,0);assert.equal(result.keyword,'北海道')});

test('understands common month list and Chinese month range wording',()=>{assert.deepEqual(parseSearchRequest('10、11月北海道').months,[10,11]);assert.deepEqual(parseSearchRequest('十月至十二月北海道').months,[10,11,12])});

test('searches every month in a requested range',()=>{const trips=[{code:'CTS05BR261001A',title:'北海道秋色',dates:'2026/10/01'},{code:'CTS05BR261101B',title:'北海道楓紅',dates:'2026/11/01'},{code:'CTS05BR261201C',title:'北海道雪景',dates:'2026/12/01'}];assert.equal(searchTrips(trips,{months:[10,11],keyword:'北海道'}).length,2)});

test('understands maximum minimum and ranged price wording',()=>{const under=parseSearchRequest('明年1月北海道5萬內');assert.equal(under.maxPrice,50000);assert.equal(under.keyword,'北海道');const between=parseSearchRequest('日本 3萬到6萬');assert.equal(between.minPrice,30000);assert.equal(between.maxPrice,60000);assert.equal(between.keyword,'日本');const over=parseSearchRequest('歐洲 15萬元以上');assert.equal(over.minPrice,150000);assert.equal(over.keyword,'歐洲')});

test('filters trips by parsed per-person price',()=>{const trips=[{code:'CTS05BR270101A',title:'北海道超值五日',dates:'2027/01/01',price:'29,800元起'},{code:'CTS05BR270102B',title:'北海道經典五日',dates:'2027/01/02',price:'49,800元起'},{code:'CTS05BR270103C',title:'北海道豪華五日',dates:'2027/01/03',price:'69,800元起'},{code:'CTS05BR270104D',title:'北海道待確認',dates:'2027/01/04',price:'待確認'}];const results=searchTrips(trips,parseSearchRequest('2027年1月北海道 3萬到6萬'));assert.deepEqual(results.map(trip=>trip.code),['CTS05BR270102B'])});

test('understands mid month and filters departures from day 11 through 20',()=>{const request=parseSearchRequest('10月中旬 北海道全部行程');assert.equal(request.month,10);assert.deepEqual(request.dayRange,[11,20]);assert.equal(request.keyword,'北海道');const trips=[{code:'CTS05BR261005A',title:'北海道初秋',dates:'2026/10/05'},{code:'CTS05BR261015B',title:'北海道楓紅',dates:'2026/10/15'},{code:'CTS05BR261025C',title:'北海道晚秋',dates:'2026/10/25'}];const results=searchTrips(trips,request);assert.equal(results.length,1);assert.equal(results[0].code,'CTS05BR261015B')});

test('understands the upcoming Lunar New Year and broad Europe destination',()=>{const request=parseSearchRequest('過年 歐洲團',new Date('2026-07-22T00:00:00+08:00'));assert.equal(request.year,2027);assert.deepEqual(request.dateRange,['2027-02-05','2027-02-11']);assert.equal(request.keyword,'歐洲');const trips=[{code:'FRA10BR270206A',title:'德瑞法十日',dates:'2027/02/06'},{code:'FRA10BR270220B',title:'巴黎春遊十日',dates:'2027/02/20'},{code:'TYO05BR270206C',title:'東京五日',dates:'2027/02/06'}];const results=searchTrips(trips,request);assert.equal(results.length,1);assert.equal(results[0].code,'FRA10BR270206A')});

test('plans an all-region official Besttour search for Japan',()=>{const plan=officialSearchPlan(parseSearchRequest('過年日本',new Date('2026-07-22T00:00:00+08:00')));assert.deepEqual(plan,{keywords:['日本','東京','關東','北海道','東北','關西','九州','沖繩','北陸','中部','四國'],dateFrom:'2027-02-05',dateTo:'2027-02-11'})});

test('date-only and price-only searches still plan a live all-region official check',()=>{const datePlan=officialSearchPlan(parseSearchRequest('2027/2/7',new Date('2026-10-16T00:00:00+08:00')),new Date('2026-10-16T00:00:00+08:00'));assert.ok(datePlan.keywords.includes('日本'));assert.ok(datePlan.keywords.includes('中東非洲'));assert.equal(datePlan.dateFrom,'2027-02-07');assert.equal(datePlan.dateTo,'2027-02-07');const pricePlan=officialSearchPlan(parseSearchRequest('5萬元內',new Date('2026-10-16T00:00:00+08:00')),new Date('2026-10-16T00:00:00+08:00'));assert.equal(pricePlan.dateFrom,'2026-10-16');assert.equal(pricePlan.dateTo,'2027-10-16')});

test('recognizes upcoming Taiwan statutory holiday aliases',()=>{const now=new Date('2026-07-23T00:00:00+08:00');const cases=[['中秋節的行程','中秋節及教師節',['2026-09-25','2026-09-28']],['跨年日本','元旦',['2027-01-01','2027-01-03']],['清明韓國','兒童節及清明節',['2027-04-03','2027-04-06']],['聖誕節歐洲','行憲紀念日',['2026-12-25','2026-12-27']]];for(const [text,name,range] of cases){const result=parseSearchRequest(text,now);assert.equal(result.holiday,name);assert.deepEqual(result.dateRange,range)}});

test('recognizes numeric departure ranges and rolls a past range into next year',()=>{const result=parseSearchRequest('9/23-9/25之間出發的日本行程',new Date('2026-07-23T00:00:00+08:00'));assert.deepEqual(result.dateRange,['2026-09-23','2026-09-25']);assert.equal(result.keyword,'日本');const next=parseSearchRequest('2/3-2/5日本',new Date('2026-07-23T00:00:00+08:00'));assert.deepEqual(next.dateRange,['2027-02-03','2027-02-05'])});

test('recognizes full-year and Chinese date range formats',()=>{assert.deepEqual(parseSearchRequest('2027/9/23～9/25日本').dateRange,['2027-09-23','2027-09-25']);assert.deepEqual(parseSearchRequest('9月23日至25日日本',new Date('2026-07-23T00:00:00+08:00')).dateRange,['2026-09-23','2026-09-25'])});

test('recognizes a single departure date and rolls a past date into next year',()=>{const now=new Date('2026-10-08T00:00:00+08:00');for(const phrase of ['韓國 2/5期間出發','2/5 韓國','韓國 2月5日出發']){const request=parseSearchRequest(phrase,now);assert.deepEqual(request.dateRange,['2027-02-05','2027-02-05'],phrase);assert.equal(request.keyword,'韓國',phrase);assert.deepEqual(officialSearchPlan(request,now),{keywords:['韓國'],dateFrom:'2027-02-05',dateTo:'2027-02-05'},phrase)}const trips=[{code:'SEL05BR270205A',title:'韓國五日',dates:'2027/02/05'},{code:'SEL05BR270206B',title:'韓國五日',dates:'2027/02/06'}];const request=parseSearchRequest('韓國 2/5期間出發',now),results=searchTrips(trips,request);assert.deepEqual(results.map(trip=>trip.code),['SEL05BR270205A']);assert.match(searchSummary(request,results),/期間：2027-02-05｜/)});

test('single-date search works across years months formats and leap day',()=>{const now=new Date('2026-10-08T00:00:00+08:00'),cases=[
  ['日本 10/9出發',['2026-10-09','2026-10-09'],'日本'],
  ['泰國 12/31期間出發',['2026-12-31','2026-12-31'],'泰國'],
  ['越南 1/1出發',['2027-01-01','2027-01-01'],'越南'],
  ['2027/6/18 韓國',['2027-06-18','2027-06-18'],'韓國'],
  ['北海道 11月20日出發',['2026-11-20','2026-11-20'],'北海道'],
  ['2028年2月29日 日本',['2028-02-29','2028-02-29'],'日本']
];for(const [phrase,range,keyword] of cases){const request=parseSearchRequest(phrase,now);assert.deepEqual(request.dateRange,range,phrase);assert.equal(request.keyword,keyword,phrase)}});

test('normalizes Japan subregions and matches their cities or airport codes',()=>{const request=parseSearchRequest('10-11月 日本東北');assert.equal(request.keyword,'東北');const trips=[{code:'HNA07CX261015A',title:'藏王奧入瀨七日',dates:'2026/10/15'},{code:'SDJ06BR261105B',title:'仙台山形六日',dates:'2026/11/05'},{code:'TYO05BR261105C',title:'東京五日',dates:'2026/11/05'}];assert.equal(searchTrips(trips,request).length,2);assert.ok(['東北','仙台','青森'].every(term=>officialSearchPlan(request).keywords.includes(term)))});

test('recognizes a range from mid October through the end of November',()=>{const request=parseSearchRequest('10月中旬到11月底 日本東北',new Date('2026-07-23T00:00:00+08:00'));assert.deepEqual(request.dateRange,['2026-10-11','2026-11-30']);assert.equal(request.keyword,'東北');const trips=[{code:'SDJ06BR261010A',title:'仙台六日',dates:'2026/10/10'},{code:'SDJ06BR261011B',title:'仙台六日',dates:'2026/10/11'},{code:'AOJ06BR261130C',title:'青森六日',dates:'2026/11/30'},{code:'AOJ06BR261201D',title:'青森六日',dates:'2026/12/01'}];assert.equal(searchTrips(trips,request).length,2)});

test('recognizes a cross-year month-period range',()=>{const result=parseSearchRequest('12月中旬到1月初北海道',new Date('2026-07-23T00:00:00+08:00'));assert.deepEqual(result.dateRange,['2026-12-11','2027-01-10']);assert.equal(result.keyword,'北海道')});

test('treats Kaohsiung as a departure city instead of a destination keyword',()=>{const request=parseSearchRequest('高雄出發 北海道');assert.equal(request.departureCity,'高雄');assert.equal(request.keyword,'北海道');const trips=[{code:'CTS05BR261101A',title:'北海道五日',dates:'2026/11/01',departureCity:'桃園'},{code:'CTS05BR261102B',title:'北海道五日',dates:'2026/11/02',departureCity:'高雄'}];const results=searchTrips(trips,request);assert.equal(results.length,1);assert.equal(results[0].code,'CTS05BR261102B')});

test('recognizes common Taiwan departure airport wording',()=>{for(const city of ['桃園','松山','台中','高雄']){const request=parseSearchRequest(`${city}機場起飛 日本`);assert.equal(request.departureCity,city);assert.equal(request.keyword,'日本')}});

test('understands Hokkaido month range and Kaohsiung departure in different word orders',()=>{const phrases=['10-12月 高雄出發北海道','高雄出發北海道 10-12月','北海道 10至12月 高雄出發','高雄機場出發 10～12月 北海道','10月到12月 北海道 高雄起飛'];for(const phrase of phrases){const request=parseSearchRequest(phrase);assert.deepEqual(request.months,[10,11,12],phrase);assert.equal(request.departureCity,'高雄',phrase);assert.equal(request.keyword,'北海道',phrase)}});

test('understands Vietnam month range and Taoyuan departure and limits official fallback dates',()=>{for(const phrase of ['11-12月出發 越南 桃園出發','11-12月 越南 桃園出發']){const request=parseSearchRequest(phrase,new Date('2026-09-17T00:00:00+08:00'));assert.deepEqual(request.months,[11,12],phrase);assert.equal(request.departureCity,'桃園',phrase);assert.equal(request.keyword,'越南',phrase);assert.deepEqual(officialSearchPlan(request,new Date('2026-09-17T00:00:00+08:00')),{keywords:['越南'],dateFrom:'2026-11-01',dateTo:'2026-12-31'},phrase)}});

test('Vietnam assistant search matches official city names and airport codes',()=>{const request=parseSearchRequest('11-12月 越南 桃園出發',new Date('2026-09-17T00:00:00+08:00')),trips=[
  {code:'HAN05BR261101OD',title:'樂享下龍灣五日',destination:'東南亞 河內',dates:'2026/11/01',departureCity:'桃園'},
  {code:'DAD05JX261107QX',title:'峴港慢旅五日',destination:'東南亞 峴港',dates:'2026/11/07',departureCity:'桃園'},
  {code:'PQC06VJ261105YJ',title:'浪漫富國島六日',destination:'東南亞 富國島',dates:'2026/11/05',departureCity:'桃園'},
  {code:'SGN05VN261210A',title:'胡志明市五日',destination:'東南亞 胡志明市',dates:'2026/12/10',departureCity:'桃園'},
  {code:'CXR05VN261215A',title:'芽莊海岸五日',destination:'東南亞 芽莊',dates:'2026/12/15',departureCity:'桃園'},
  {code:'HAN06VJ261220A',title:'沙壩秘境六日',destination:'東南亞 河內',dates:'2026/12/20',departureCity:'桃園'},
  {code:'TYO05VN261201A',title:'東京五日',destination:'日本',dates:'2026/12/01',departureCity:'桃園',airline:'越南航空'}
];assert.deepEqual(searchTrips(trips,request).map(trip=>trip.code),['HAN05BR261101OD','PQC06VJ261105YJ','DAD05JX261107QX','SGN05VN261210A','CXR05VN261215A','HAN06VJ261220A'])});

test('Thailand Lunar New Year search includes Chiang Mai and other Thai destinations',()=>{const request=parseSearchRequest('泰國過年',new Date('2026-09-21T00:00:00+08:00')),trips=[
  {code:'BKK05BR270205A',title:'曼谷五星五日',destination:'東南亞 曼谷',dates:'2027/02/05'},
  {code:'CNX05JX270206B',title:'清邁慢旅五日',destination:'東南亞 清邁',dates:'2027/02/06'},
  {code:'HKT06BR270207C',title:'普吉島六日',destination:'東南亞 普吉島',dates:'2027/02/07'},
  {code:'SIN05BR270206D',title:'新加坡五日',destination:'東南亞 新加坡',dates:'2027/02/06'}
];assert.equal(request.keyword,'泰國');assert.deepEqual(request.dateRange,['2027-02-05','2027-02-11']);assert.deepEqual(searchTrips(trips,request).map(trip=>trip.code),['BKK05BR270205A','CNX05JX270206B','HKT06BR270207C'])});

test('applies month destination and departure filters together regardless of word order',()=>{const trips=[{code:'CTS05BR261101A',title:'北海道五日',dates:'2026/11/01',departureCity:'桃園'},{code:'CTS05BR261102B',title:'北海道五日',dates:'2026/11/02',departureCity:'高雄'},{code:'CTS05BR270102C',title:'北海道五日',dates:'2027/01/02',departureCity:'高雄'},{code:'TYO05BR261103D',title:'東京五日',dates:'2026/11/03',departureCity:'高雄'}];for(const phrase of ['10-12月 高雄出發北海道','高雄出發北海道 10-12月']){const results=searchTrips(trips,parseSearchRequest(phrase));assert.deepEqual(results.map(trip=>trip.code),['CTS05BR261102B'],phrase)}});

test('merges identical products with different departure dates but keeps every date',()=>{const trips=[
  {code:'SDJ05BR270101ZAO',title:'藏王樹冰五日',dates:'2027/01/01',price:'39,800元起',airline:'長榮航空',highlights:['藏王樹冰'],guaranteedDeparture:true,seats:16},
  {code:'SDJ05BR270103ZAO',title:'藏王樹冰五日',dates:'2027/01/03',price:'38,800元起',airline:'長榮航空',highlights:['藏王樹冰'],guaranteedDeparture:true,seats:5}
];const results=searchTrips(trips,{year:2027,month:1,keyword:'藏王樹冰'});assert.equal(results.length,1);assert.match(results[0].dates,/2027\/01\/01/);assert.match(results[0].dates,/2027\/01\/03/);assert.equal(results[0].price,'38,800元起');assert.equal(results[0].groupedDepartures,2);assert.deepEqual(results[0].departures.map(item=>[item.date,item.seats]),[['2027/01/01',16],['2027/01/03',5]])});

test('does not merge different itinerary products',()=>{const trips=[{code:'SDJ05BR270101ZAO',title:'藏王樹冰五日',dates:'2027/01/01',highlights:['藏王樹冰']},{code:'SDJ06BR270103SNW',title:'東北樹冰六日',dates:'2027/01/03',highlights:['藏王樹冰']}];assert.equal(searchTrips(trips,{year:2027,month:1,keyword:'藏王樹冰'}).length,2)});

test('search assistant always outputs ITTMS links with the agency number',()=>{assert.equal(ittmsUrl('TYO06FD261107KK'),'https://itinerary.ittms.com.tw/?travel_no=TYO06FD261107KK&agt_no=3004C5');const [result]=searchTrips([{code:'TYO06FD261107KK',title:'東京六日',dates:'2026/11/07',url:'https://www.besttour.com.tw/itinerary/TYO06FD261107KK'}],{keyword:'東京'});assert.equal(result.url,'https://itinerary.ittms.com.tw/?travel_no=TYO06FD261107KK&agt_no=3004C5')});

test('official snapshot excludes stale cached tour numbers and keeps fresh official code',()=>{const cached=[
  {code:'FUK05BR270207VK',title:'高雄出發新春羊年遊九州五天',dates:'2027/02/07',price:'54,900元起'},
  {code:'FUK05BR270207LK',title:'舊快取名稱',dates:'2027/02/07',airline:'長榮航空'}
],fresh=[{code:'FUK05BR270207LK',title:'高雄出發九州迎春五日',dates:'2027/02/07',price:'56,800元起',seats:7}];const snapshot=officialSnapshot(cached,fresh);assert.deepEqual(snapshot.map(trip=>trip.code),['FUK05BR270207LK']);assert.equal(snapshot[0].title,'高雄出發九州迎春五日');assert.equal(snapshot[0].airline,'長榮航空');const [result]=searchTrips(snapshot,{keyword:'九州',dateRange:['2027-02-07','2027-02-07']});assert.equal(result.code,'FUK05BR270207LK');assert.equal(result.url,'https://itinerary.ittms.com.tw/?travel_no=FUK05BR270207LK&agt_no=3004C5')});

test('merged search result uses the lowest-price departure code in its ITTMS link',()=>{const [result]=searchTrips([{code:'SDJ05BR270101ZAO',title:'藏王樹冰五日',dates:'2027/01/01',price:'39,800元起'},{code:'SDJ05BR270103ZAO',title:'藏王樹冰五日',dates:'2027/01/03',price:'38,800元起'}],{keyword:'藏王樹冰'});assert.equal(result.code,'SDJ05BR270103ZAO');assert.equal(result.url,'https://itinerary.ittms.com.tw/?travel_no=SDJ05BR270103ZAO&agt_no=3004C5')});

test('search summary explains parsed date departure destination and departure count',()=>{const request=parseSearchRequest('10-12月 高雄出發北海道'),results=searchTrips([{code:'CTS05BR261101A',title:'北海道五日',dates:'2026/11/01、2026/11/08',departureCity:'高雄'}],request),summary=searchSummary(request,results);assert.match(summary,/期間：10–12 月/);assert.match(summary,/出發地：高雄/);assert.match(summary,/目的地：北海道/);assert.match(summary,/1 種行程、共 2 個出發日/)});

test('guaranteed availability requires both official confirmed status and positive seats',()=>{const trips=[
  {code:'TYO05BR261101A',title:'東京已成團有位置',dates:'2026/11/01',travelStatus:'1',guaranteedDeparture:true,seats:6},
  {code:'TYO05BR261102B',title:'東京已成團但滿團',dates:'2026/11/02',travelStatus:'1',guaranteedDeparture:true,seats:0},
  {code:'TYO05BR261103C',title:'東京有位置但未成團',dates:'2026/11/03',travelStatus:'0',guaranteedDeparture:false,seats:10},
  {code:'TYO05BR261104D',title:'東京只有標題寫保證出團',dates:'2026/11/04',seats:8}
];const request={keyword:'東京',guaranteedAvailable:true};assert.deepEqual(searchTrips(trips,request).map(trip=>trip.code),['TYO05BR261101A']);assert.match(searchSummary(request,searchTrips(trips,request)),/官網已成團＋仍有位置/)});

test('ordinary search hides sold-out departures but keeps available and unknown-seat departures',()=>{const trips=[
  {code:'KMJ05JX270208WE',title:'熊愛九州踏雪五日',dates:'2027/02/08',seats:11},
  {code:'KMJ05JX270209WE',title:'熊愛九州踏雪五日',dates:'2027/02/09',seats:0},
  {code:'TYO05JX270209AA',title:'東京五日',dates:'2027/02/09'}
];assert.deepEqual(searchTrips(trips,{keyword:'',dateRange:['2027-02-08','2027-02-09']}).flatMap(trip=>trip.departures.map(item=>item.code)),['KMJ05JX270208WE','TYO05JX270209AA'])});
test('Kansai live plan explicitly searches Kyoto and keeps Kyoto departures',()=>{
  const request=parseSearchRequest('4/2-4/3 關西',new Date(2026,11,7));
  const plan=officialSearchPlan(request);
  assert.ok(plan.keywords.includes('京都'));
  assert.equal(plan.dateFrom,'2027-04-02');
  const trip={code:'OSA05AK270402A',title:'激省海京都５日',dates:'2027/04/02',price:35888,seats:11};
  assert.equal(searchTrips([trip],request)[0]?.code,trip.code);
});
test('Japanese region expansion requests nearby destinations and admits their tours',()=>{
  for(const [query,related,code] of [['福岡','熊本','KMJ05JX270402A'],['東京','富士山','TYO05JX270402A'],['北陸','名古屋','NGO05JX270402A']]){
    const request=parseSearchRequest(`4/2-4/3 ${query}`,new Date(2026,11,7));
    assert.ok(officialSearchPlan(request).keywords.includes(related));
    assert.deepEqual(searchTrips([
      {code,title:related+'五日',dates:'2027/04/02',seats:4},
      {code:'BKK05JX270402A',title:'曼谷五日',dates:'2027/04/02',seats:4}
    ],request).map(trip=>trip.code),[code]);
  }
});
test('airport prefixes resolve to regions and primary region tours rank first',()=>{
  for(const [prefix,region] of [['SPK','北海道'],['TYO','東京'],['OSA','關西']])assert.equal(parseSearchRequest(prefix).keyword,region);
  const trips=[
    {code:'KMJ05JX270402A',title:'熊本五日',dates:'2027/04/02',seats:4},
    {code:'FUK05BR270403A',title:'福岡五日',dates:'2027/04/03',seats:4}
  ];
  assert.deepEqual(searchTrips(trips,{keyword:'福岡'}).map(trip=>trip.code),['FUK05BR270403A','KMJ05JX270402A']);
});
test('European and Central Asian regions search and match country-only titles',()=>{
  for(const [region,term,title] of [
    ['北歐','挪威','芬蘭挪威瑞典丹麥冰島'],
    ['南歐','西班牙','西班牙葡萄牙'],
    ['中西歐','德國','德瑞法'],
    ['東歐','捷克','奧捷匈'],
    ['中亞','烏茲別克','哈薩克烏茲別克']
  ]){
    const request=parseSearchRequest('4/2-4/3 '+region,new Date(2026,11,7));
    assert.ok(officialSearchPlan(request).keywords.includes(term));
    const trip={code:'AAA05BR270402A',title,dates:'2027/04/02',seats:4};
    const wrong={code:'BBB05BR270402A',title:'東京',dates:'2027/04/02',seats:4};
    assert.deepEqual(searchTrips([trip,wrong],request).map(x=>x.code),[trip.code]);
  }
});
test('duration and party size filter each departure before combining results',()=>{
  const request={...parseSearchRequest('2/1-2/5 關西',new Date(2026,11,8)),tripDays:[5,7,8],minSeats:12};
  const trip={code:'OSA05BR270201A',title:'關西五日',dates:'2027/02/01,2027/02/02',price:30000,seats:6,departures:[
    {code:'OSA05BR270201A',date:'2027/02/01',seats:6,price:30000},
    {code:'OSA05BR270202A',date:'2027/02/02',seats:12,price:35000},
    {code:'OSA05BR270206A',date:'2027/02/06',seats:20,price:28000}
  ]};
  const other={code:'OSA06BR270203B',title:'關西六日',dates:'2027/02/03',seats:20};
  const [found]=searchTrips([trip,other],request);
  assert.deepEqual(searchTrips([trip,other],request).map(x=>x.code),['OSA05BR270202A']);
  assert.deepEqual(found.departures.map(x=>x.seats),[12]);
  assert.equal(searchTrips([trip],{...request,minSeats:13}).length,0);
  assert.equal(searchTrips([trip],{...request,guaranteedAvailable:true}).length,0);
  assert.equal(searchTrips([other],{...request,tripDays:[]}).length,1);
});
