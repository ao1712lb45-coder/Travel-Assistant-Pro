'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {asiaRegion,runAsia}=require('../asia-backfill');
test('Asia import respects supplier regions, cross-border exclusions and Japanese names',()=>{
 for(const [code,title,region] of [
 ['ASB','澳洲黃金海岸',''],['NNG','中越秘境南寧',''],['PEK','北京',''],['HAN','澳門轉機',''],
 ['TUR','經典土耳其','中東非洲'],['KS2','馬新雙國','東南亞'],['OSA','珍珠海女秀','日本'],['MLE','馬爾地夫','南亞']
 ])assert.equal(asiaRegion({code,title}),region);
});
test('backfill resumes and never downloads duplicate views or Chinese schedules',async()=>{
 let store=null;const calls=[];
 const writer={load:async()=>store,checkpoint:async data=>store=structuredClone(data),saveSpot:async spot=>{calls.push(spot.name);return {id:'ok'}}};
 const options={limit:1,open:async()=>writer,loadTrips:async()=>['SEL','NNG','SEL'].map((c,i)=>({code:c+'05BR350201A'+i})),
 schedule:async code=>{calls.push(code);return [{day:1,attractionDetails:[{source:'view',name:'首爾塔',image:'url',description:'景點'}]}]},
 image:async()=>({}),progress:()=>{}};
 assert.equal((await runAsia(options)).pending,1);
 assert.equal((await runAsia(options)).pending,0);
 assert.deepEqual(calls,['SEL05BR350201A0','首爾塔','SEL05BR350201A2']);
});
