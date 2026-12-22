'use strict';

const {createHash}=require('node:crypto');
const {inferRegion,seasonalLabel}=require('./src/word-itinerary');
const {activeTrips}=require('./src/cloud-database');

function fingerprint(row){
  // Prices and seats fluctuate daily and do not change the itinerary text.
  const fields=['title','mainTitle','subtitle','destination','days','dates','route','scheduleUpdated'];
  return createHash('sha256').update(JSON.stringify(fields.map(k=>String(row[k]??'')))).digest('base64url');
}

function indexTrips(trips,now){
  const map=new Map();
  for(const row of activeTrips(trips,now)){
    const code=String(row.code||'').trim().toUpperCase();
    if(!/^[A-Z]{3}\d{2}[A-Z0-9]{2}\d{6}[A-Z0-9]{0,11}$/.test(code))continue;
    const region=inferRegion(row);
    if(region)map.set(code,{code,region,hash:fingerprint(row)});
  }
  return map;
}

function officialViews(schedule,trip){
  const unique=new Map();
  for(const day of schedule){
    for(const view of day.attractionDetails||[]){
      if(view.source!=='view'||!view.name?.trim()||!view.description?.trim()||!view.image)continue;
      const {name,description,image}=view;
      const key=JSON.stringify([name,description,image]);
      if(!unique.has(key))unique.set(key,{name,description,url:image,season:seasonalLabel(view),
        day:day.day,code:trip.code,region:trip.region});
    }
  }
  return [...unique.values()];
}

async function syncSpots({writer,trips,previous,schedule,image,now=new Date(),limit=25,
  budgetMs=180000,progress=()=>{}}){
  const end=Date.now()+budgetMs;
  const current=indexTrips(trips,now);
  const state=await writer.load();
  // The first comparison uses the actual previous Drive backup, never an empty baseline.
  const index=state||{version:1,done:{},retry:{}};
  if(!state){
    const base=indexTrips(await previous(),now);
    for(const [code,trip] of base)if(current.has(code))index.done[code]=trip.hash;
    await writer.checkpoint(index);
  }
  for(const code of Object.keys(index.done))if(!current.has(code))delete index.done[code];
  for(const code of Object.keys(index.retry))if(!current.has(code))delete index.retry[code];
  const pending=[...current.values()].filter(t=>index.done[t.code]!==t.hash);
  const stats={checked:0,added:0,existing:0,failed:0,skipped:0,pending:pending.length};
  const ready=pending.filter(t=>!index.retry[t.code]||index.retry[t.code]<=now.getTime());
  const processed=new Set();
  progress({...stats});
  for(const trip of ready.slice(0,limit)){
    if(Date.now()>=end)break;
    let success=true;
    try{
      const days=await schedule(trip.code);
      if(!days?.length)throw Error('行程內容未載入');
      const views=officialViews(days,trip);
      if(!views.length)stats.skipped++;
      for(const view of views){
        const identity=JSON.stringify([view.region,view.name,view.description,view.url]);
        if(processed.has(identity))continue;
        try{
          const photo=await image(view.url);
          const saved=await writer.saveSpot({...view,image:photo});
          if(saved.existing)stats.existing++;else stats.added++;
          processed.add(identity);
        }catch(error){
          if(['INVALID_IMAGE_URL','IMAGE_HOST_NOT_ALLOWED','INVALID_IMAGE_TYPE','IMAGE_TOO_LARGE'].includes(error.code)){
            stats.skipped++;continue;
          }
          success=false;
        }
      }
    }catch{success=false}
    stats.checked++;
    if(success){
      index.done[trip.code]=trip.hash;
      delete index.retry[trip.code];
      stats.pending--;
    }else{
      index.retry[trip.code]=now.getTime()+30*60*1000;
      stats.failed++;
    }
    progress({...stats});
    if(stats.checked%5===0)await writer.checkpoint(index);
  }
  if(stats.checked%5)await writer.checkpoint(index);
  return {...stats,more:ready.length>stats.checked};
}

module.exports={indexTrips,officialViews,syncSpots};
