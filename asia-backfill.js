'use strict';
const {createHash}=require('node:crypto');
const {activeTrips}=require('./src/cloud-database');
const {inferRegion}=require('./src/word-itinerary');
const {officialViews}=require('./spot-sync');
const {openAsiaWriter}=require('./word-cloud');

const excluded=/中國(?!城)|大陸|港澳|香港|澳門|南寧|北京|上海|深圳|廣州|廈門|(?<!珍)珠海|桂林|雲南|昆明|重慶|成都|張家界|西藏|新疆|哈爾濱|福建|廣西|貴州|海南島|青島市/;
const west=/土耳其|杜拜|阿聯酋|約旦|以色列|卡達|阿曼|沙烏地|巴林|科威特/;
function asiaRegion(row){
  const label=[row.destination,row.title,row.mainTitle].join(' ');
  if(excluded.test(label)||/紐澳|澳洲|美洲|歐洲|埃及|摩洛哥|肯亞|南非/.test(row.destination||''))return '';
  const area=inferRegion(row);
  if(area==='中國')return '';
  if(/^MBE/.test(row.code)&&/日本|宮古島|沖繩|韓國/.test(label))return '亞洲郵輪';
  if(['日本','韓國','台灣','東南亞','中亞','南亞','蒙古'].includes(area))return area;
  if(area==='中東非洲'&&west.test(label))return area;
  return '';
}
function candidates(trips,now=new Date()){
  const regions=new Map();
  for(const t of activeTrips(trips,now)){
    if(!/^[A-Z0-9]{3}\d{2}[A-Z0-9]{2}\d{6}[A-Z0-9]{0,11}$/.test(t.code))continue;
    const region=asiaRegion(t);
    if(!region)continue;
    if(!regions.has(region))regions.set(region,[]);
    regions.get(region).push({code:t.code,region});
  }
  const result=[];
  for(let i=0;i<Math.max(0,...[...regions.values()].map(rows=>rows.length));i++)
    for(const rows of regions.values())if(rows[i])result.push(rows[i]);
  return result;
}
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('base64url');
async function runAsia({drive,fetchImpl,loadTrips,schedule,image,progress,open=openAsiaWriter,now=new Date(),limit=300}){
  const writer=await open(drive,fetchImpl);
  let state=await writer.load();
  if(!state){
    const rows=candidates(await loadTrips(),now);
    if(!rows.length)throw Error('沒有可匯入的亞洲行程');
    state={version:1,rows,done:{},retry:{},seen:{},added:0,existing:0,skipped:0};
    await writer.checkpoint(state);
  }
  state.attempts??={};state.unavailable??={};
  let complete=Object.keys(state.done).length+Object.keys(state.unavailable).length;
  const report=()=>progress({total:state.rows.length,checked:Object.keys(state.done).length,unavailable:Object.keys(state.unavailable).length,added:state.added,existing:state.existing,
    skipped:state.skipped,retry:Object.keys(state.retry).length,pending:state.rows.length-complete});
  report();
  const todo=state.rows.filter(x=>!state.done[x.code]&&!state.unavailable[x.code]&&!(state.retry[x.code]>now.getTime())).slice(0,limit);
  const start=Date.now();
  for(let i=0;i<todo.length;i+=4){
    const batch=todo.slice(i,i+4);
    const results=await Promise.allSettled(batch.map(t=>schedule(t.code)));
    for(const [j,trip] of batch.entries()){
      const days=results[j].value;
      let failed=!days?.length;
      if(days?.length){
        const views=officialViews(days,trip);
        for(const view of views){
          if(excluded.test(view.name)){state.skipped++;continue}
          const key=digest([view.region,view.name,view.description,view.url]);
          if(state.seen[key])continue;
          try{
            const photo=await image(view.url);
            const result=await writer.saveSpot({...view,image:photo});
            state.seen[key]=1;
            if(result.existing)state.existing++;else state.added++;
            report();
          }catch(e){
            if(['INVALID_IMAGE_URL','IMAGE_HOST_NOT_ALLOWED','INVALID_IMAGE_TYPE','IMAGE_TOO_LARGE'].includes(e.code)){
              state.skipped++;state.seen[key]=1;continue;
            }
            failed=true;
            if(e.code==='WORD_CLOUD'){await writer.checkpoint(state);throw e}
          }
        }
      }
      if(failed){
        state.attempts[trip.code]=(state.attempts[trip.code]||0)+1;
        if(state.attempts[trip.code]>=3){
          state.unavailable[trip.code]=1;delete state.retry[trip.code];complete++;
        }else state.retry[trip.code]=Date.now()+3600000;
      }
      else{state.done[trip.code]=1;complete++;delete state.retry[trip.code]}
      report();
    }
    await writer.checkpoint(state);
    if(Date.now()-start>240000||results.every(r=>r.status==='rejected'))break;
  }
  return {pending:state.rows.length-complete,ready:state.rows.some(x=>!state.done[x.code]&&!state.unavailable[x.code]&&!state.retry[x.code])};
}
module.exports={asiaRegion,candidates,runAsia};
