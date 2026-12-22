'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const w=require('../src/word-itinerary');
const a=require('../src/search-assistant');
const db=require('../src/cloud-database');
const {openLibrary,record}=require('../word-cloud');
const {matchSchedule}=require('../server');
const key='b'.repeat(64);
const spot={name:'函館百萬夜景',description:'眺望城市燈光',region:'日本',day:2,code:'HKD06JX261208YB',image:{data:'data:image/png;base64,YQ=='}};
function drive(){
  const entries=[];
  const json=body=>Response.json(body);
  let pending;
  return async(url,init={})=>{
    url=String(url);
    if(url.includes('oauth2'))return json({access_token:'test'});
    if(url.includes('uploadType')){
      pending=JSON.parse(init.body);
      assert.deepEqual(pending.parents,['private-library']);
      return new Response(null,{headers:{location:'https://test/upload'}});
    }
    if(url==='https://test/upload'){
      const id='row'+entries.length;
      entries.unshift({...pending,id,data:JSON.parse(init.body.toString())});
      return json({id});
    }
    if(url.includes('alt=media')){
      if(url.includes('/secret?'))return new Response(key);
      return json(entries.find(x=>url.includes('/'+x.id+'?')).data);
    }
    const q=new URL(url).searchParams.get('q');
    if(q.includes('獨立景點資料庫'))return json({files:[{id:'private-library'}]});
    if(q.includes('連線碼'))return json({files:[{id:'secret'}]});
    return json({files:entries.filter(f=>q.includes(f.name)||q.includes('contains')&&f.name.startsWith(q.split("contains '")[1].split("'")[0]))});
  };
}
test('Drive spot is isolated from backups and drafts; repeated imports deduplicate',async()=>{
 const fake=drive();
 await assert.rejects(openLibrary({configured:true},'a'.repeat(64),fake),/連線碼/);
 const lib=await openLibrary({configured:true},key,fake);
 const saved=await lib.save('spot',spot);
 assert.equal((await lib.save('spot',spot)).existing,true);
 assert.equal((await lib.search('spot','百萬','韓國')).length,0);
 assert.equal((await lib.search('spot','百萬','日本')).length,1);
 assert.equal((await lib.read('spot',saved.id)).description,spot.description);
 await assert.rejects(lib.read('spot','secret'),/找不到/);
 for(let n=0;n<2;n++)await lib.save('draft',{name:'函館',state:w.blankState()});
 assert.equal((await lib.search('draft')).length,2);
 await assert.rejects(lib.read('draft',saved.id),/找不到/);
 assert.throws(()=>record('spot',{...spot,image:null}),/圖片/);
});
test('waterfall alias matches reordered winter names without unrelated falls',()=>{
  assert.equal(w.matchesSpot('流星、銀河冰瀑(冬)','流星瀑布'),true);
  assert.equal(w.seasonalLabel({name:'流星、銀河瀑布(冬)'}),'冬季限定');
  assert.equal(w.matchesSpot('白鬚瀑布','流星瀑布'),false);
});
test('indirect mentions and descriptions of snow do not select another view or season',()=>{
 const result=w.attractionChoices([{matches:[{attractionDetails:[{name:'東北新幹線',description:'接著參觀百萬夜景',image:'train',source:'view'}]}]}],'百萬夜景');
 assert.equal(result.length,0);
 assert.equal(w.seasonalLabel({name:'富士山',description:'山頂積雪'}),'一般行程');
 assert.equal(w.tripMatchesRegion({code:'SEL05BR270101A',title:'首爾東北方'},'日本'),false);
 assert.equal(w.tripMatchesRegion({title:'冰島極光'},'歐洲'),true);
});
test('unrestricted deep fallback and punctuation match in the schedule',()=>{
 const pool=Array.from({length:1200},(_,i)=>({code:'HKD06JX270115'+i,title:'北海道'}));
 assert.equal(w.catalogCandidates(pool,'流星瀑布',1000,'',true).length,1000);
 const rows=matchSchedule([{content:'銀河・流星瀑布',attractions:[],images:[],attractionDetails:[{name:'銀河・流星瀑布',description:''}]}],['銀河流星瀑布']);
 assert.equal(rows[0].attractionDetails.length,1);
});
test('newer cloud values win even at identical count, expiration and CRM deletion persist',()=>{
 const latest={code:'OSA05BR350105A',seats:2,updated:'2026-12-20'};
 const result=db.reconcile({trips:[latest,{code:'ABC',dates:'2021/01/01'}],clients:[{id:'123',updated:'2025'}]},
 {trips:[{...latest,seats:8,updated:'2026-12-01'}],deletedClients:{123:'2026'}});
 assert.deepEqual(result.trips,[latest]);assert.deepEqual(result.clients,[]);
});
test('Japan covers local codes, full year and more than 100 distinct hits',()=>{
 const rows=Array.from({length:135},(_,i)=>({title:'行程'+i,code:['OSA','TYO','SPK','KMJ'][i%4]+'05JX270105'+i,seats:5}));
 assert.equal(a.searchTrips(rows,{keyword:'日本'}).length,135);
 const plan=a.officialSearchPlan({keyword:'日本',year:2027});
 assert.equal(plan.dateFrom,'2027-01-01');assert.equal(plan.dateTo,'2027-12-31');
});
