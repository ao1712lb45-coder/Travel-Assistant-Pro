'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {syncSpots,indexTrips}=require('../spot-sync');
const {openSpotWriter,openLibrary}=require('../word-cloud');
const now=new Date('2026-12-23T04:00:00Z');
const tour={code:'SPK05BR270124H',title:'北海道',dates:'2027/01/24'};
const view={name:'流星瀑布',description:'瀑布景觀',image:'https://www.hsihung.com.tw/view.jpg',source:'view'};
function fixture(){
 let stored;
 const calls=[],saved=[];
 const writer={
   async load(){return structuredClone(stored)},
   async checkpoint(data){stored=structuredClone(data)},
   async saveSpot(record){saved.push(record);return {existing:false}}
 };
 const options={writer,now,trips:[tour],previous:async()=>[],image:async url=>({data:url}),schedule:async code=>{
   calls.push(code);
   return [{day:3,attractionDetails:[view,{...view,name:'賞楓流星瀑布'},{...view,name:'摘要',source:'abstract'},{...view,name:'無圖',image:''},view]}];
 }};
 return {calls,saved,options};
}
test('spot sync adds only official, complete versions and preserves their provenance',async()=>{
 const {options,calls,saved}=fixture();
 assert.equal((await syncSpots(options)).added,2);
 assert.deepEqual(saved.map(s=>s.season),['一般行程','賞楓／紅葉']);
 assert.ok(saved.every(s=>s.region==='日本'&&s.code===tour.code&&s.day===3));
 await syncSpots({...options,trips:[{...tour,price:'40,000元',seats:7,updated:'new'}]});
 assert.equal(calls.length,1);
 await syncSpots({...options,trips:[{...tour,title:'新路線'}]});
 assert.equal(calls.length,2);
});
test('baseline skips unchanged tours; failed and bounded work survives a restart',async()=>{
 const {options,calls}=fixture();
 options.previous=async()=>[tour];
 options.trips.push({...tour,code:'SPK05BR270125H'},{...tour,code:'SPK05BR270126H'});
 const first=await syncSpots({...options,limit:1,image:async()=>{throw Error('network')}});
 assert.equal(first.pending,2);assert.equal(first.failed,1);assert.equal(first.more,true);
 assert.equal((await syncSpots(options)).pending,1);
 assert.equal((await syncSpots({...options,now:new Date(+now+3600000)})).pending,0);
 assert.equal(calls.includes(tour.code),false);
});
test('expired, ambiguous, and unknown tours cannot populate a wrong region',()=>{
 assert.equal(indexTrips([{...tour,dates:'2020/01/02'},{code:'XXX05BR270125H',title:'韓國日本'},{code:'XXX05BR270125H',title:'無地區'}],now).size,0);
});
test('Drive worker never reads pairing key, spot text or draft; skips same content and resumes from checkpoint',async()=>{
 let meta,seq=0;
 const files=new Map();
 const config={configured:true,folderId:'parent'};
 const api=async (url,init={})=>{
   url=String(url);
   if(url.includes('oauth2'))return Response.json({access_token:'mock'});
   if(url.includes('uploadType=resumable')){
     meta=JSON.parse(init.body);
     assert.deepEqual(meta.parents,['library']);
     return new Response(null,{headers:{location:'https://example.test/mock-upload'}});
   }
   if(init.method==='PUT'){
     const id='record'+(++seq);
     files.set(id,{...meta,id,data:JSON.parse(String(init.body))});return Response.json({id});
   }
   if(init.method==='PATCH'||url.includes('alt=media')){
     const id=new URL(url).pathname.split('/').pop(),file=files.get(id);
     assert.equal(file.name,'ta-itinerary-sync-v1.json');
     if(init.method==='PATCH')file.data=JSON.parse(String(init.body));
     return Response.json(file.data);
   }
   const q=new URL(url).searchParams.get('q');
   if(q.includes('獨立景點資料庫'))return Response.json({files:[{id:'library'}]});
   assert.doesNotMatch(q,/Word 連線碼|ta-draft/);
   return Response.json({files:[...files.values()].filter(f=>q.includes(f.name)||q.includes('contains')&&f.name.startsWith('ta-spot-'))});
 };
 const writer=await openSpotWriter(config,api);
 assert.equal(writer.read,undefined);assert.equal(writer.save,undefined);
 await assert.rejects(openLibrary(config,'',api),/連線碼/);
 const {options}=fixture();
 options.writer=writer;
 options.image=async()=>({data:'data:image/webp;base64,YQ==',name:'photo'});
 assert.equal((await syncSpots(options)).added,2);
 assert.equal(files.size,3);
 options.writer=await openSpotWriter(config,api);
 assert.equal((await syncSpots(options)).checked,0);
 options.trips=[{...tour,title:'改名'}];
 assert.equal((await syncSpots(options)).existing,2);
 assert.equal(files.size,3);
});
test('failed Drive sync cannot invalidate a completed itinerary refresh',async()=>{
 const {queueSpots,spotStatus}=require('../server');
 const config={configured:true};
 const result=await queueSpots(config,async()=>{throw Error('simulated offline')},[tour],async()=>[]);
 assert.match(result.error,/下次同步/);
 assert.equal(spotStatus(config).running,false);
});
