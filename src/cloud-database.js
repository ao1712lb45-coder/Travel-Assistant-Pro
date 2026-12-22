(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.TravelCloudDatabase=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const clean=value=>String(value||'').trim();
function mergeTrips(drive,local){const map=new Map();[...(drive||[]),...(local||[])].forEach(trip=>{const code=clean(trip?.code).toUpperCase();if(!code)return;const old=map.get(code),a=Date.parse(old?.updated||0)||0,b=Date.parse(trip.updated||0)||0;if(!old||b>a)map.set(code,{...trip,code})});return[...map.values()]}
function mergeClients(drive,local){const map=new Map();[...(drive||[]),...(local||[])].forEach(client=>{if(!client?.id)return;const old=map.get(client.id);if(!old||String(client.updated||'')>String(old.updated||''))map.set(client.id,client)});return[...map.values()]}
const signature=value=>JSON.stringify(value);function changedTrips(trips,known){return(trips||[]).filter(trip=>clean(trip.code)&&known.get(clean(trip.code).toUpperCase())!==signature(trip))}
function backupTripCount(row){const match=clean(row?.description).match(/(\d[\d,]*)\s*團/);return match?Number(match[1].replaceAll(',','')):0}
function latestBackupNeedsDownload(latestId,cachedId,hasLocalData,localCount=0,cloudCount=0){return!hasLocalData||!clean(cachedId)||clean(latestId)!==clean(cachedId)||(cloudCount>0&&localCount<cloudCount)}
function activeTrips(rows,now=new Date()){
 const today=new Date(now.getTime()+28800000).toISOString().slice(0,10);
 return rows.filter(trip=>{
   const dates=[trip.dates,...(trip.departures||[]).map(d=>d.date)].join(' ');
   const parsed=[...dates.matchAll(/(20\d\d)[./-](\d{1,2})[./-](\d{1,2})/g)].map(([,y,m,d])=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));
   const code=String(trip.code||'').match(/^[A-Z]{3}\d{2}[A-Z0-9]{2}(\d\d)(\d\d)(\d\d)/);
   if(!parsed.length&&code)parsed.push('20'+code[1]+'-'+code[2]+'-'+code[3]);
   return !parsed.length||parsed.some(d=>d>=today);
 });
}
function reconcile(remote,local){
 const deletedClients={...remote.deletedClients};
 for(const [id,time] of Object.entries(local.deletedClients||{}))if(time>(deletedClients[id]||''))deletedClients[id]=time;
 const clients=mergeClients(remote.clients,local.clients).filter(c=>!deletedClients[c.id]||c.updated>deletedClients[c.id]);
 return {trips:activeTrips(mergeTrips(remote.trips,local.trips)),clients,deletedClients};
}
function install(){
 if(typeof document==='undefined'||document.getElementById('cloudDatabasePanel'))return;const section=document.getElementById('syncBesttour')?.closest('.section');if(!section)return;
 const panel=document.createElement('div');panel.id='cloudDatabasePanel';panel.className='hint';panel.style.marginTop='10px';panel.innerHTML=`<b>Google Drive 資料庫</b><div class="small" style="margin-top:4px;color:#087a55">已開啟自動備份；資料異動後會自動同步，並僅保留最新 3 份。</div><div id="driveDatabaseStatus" class="small" style="margin-top:5px">正在確認連接…</div><div id="asiaImportStatus" class="small" style="margin:6px 0;color:#087a55"></div><div id="driveSpotStatus" class="small" role="status" style="margin-top:6px">景點庫｜與行程同步更新，手動版本會保留。</div><div id="driveDatabaseDetails" class="small" style="margin-top:4px">本機行程 —｜CRM —｜最後同步 —</div><div id="cloudProgressWrap" style="margin-top:8px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:12px"><span id="cloudProgressStage">準備同步</span><b id="cloudProgressPercent">0%</b></div><div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="height:9px;margin-top:4px;background:#dce9e7;border-radius:999px;overflow:hidden"><div id="cloudProgressBar" style="width:0%;height:100%;background:#12988d;transition:width .25s"></div></div></div><div class="btnrow"><button id="driveConnect" type="button" style="display:none">連接 Google Drive</button><button id="driveSyncNow" type="button" class="primary">立即同步到 Drive</button></div><div class="grid2" style="margin-top:8px"><select id="driveBackupSelect"><option value="">正在載入 Drive 資料…</option></select><button id="driveRestoreBackup" type="button">從 Drive 還原</button></div>`;section.querySelector('h2').insertAdjacentElement('afterend',panel);
 const byId=id=>document.getElementById(id),read=key=>{try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return[]}},trips=()=>globalThis.TravelTripStorage.read(),clients=()=>read('travelAssistantV2Clients'),snapshot=()=>({trips:trips(),clients:clients(),deletedClients:JSON.parse(localStorage.getItem('travelDeletedClients')||'{}')}),write=data=>{localStorage.setItem('travelDeletedClients',JSON.stringify(data.deletedClients||{}));globalThis.TravelTripStorage.write(data.trips||[]);localStorage.setItem('travelAssistantV2Clients',JSON.stringify(data.clients||[]));globalThis.renderDb?.();document.dispatchEvent(new Event('travel:drive-restored'))},progress=(n,label)=>{byId('cloudProgressBar').style.width=`${n}%`;byId('cloudProgressPercent').textContent=`${n}%`;byId('cloudProgressStage').textContent=label},details=()=>{byId('driveDatabaseDetails').textContent=`本機行程 ${trips().length.toLocaleString('zh-TW')}｜CRM ${clients().length.toLocaleString('zh-TW')}｜最後同步 ${localStorage.getItem('travelDriveLastSync')?new Date(localStorage.getItem('travelDriveLastSync')).toLocaleString('zh-TW'):'—'}`};
 async function json(url,options){
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),options?.method==='POST'||url.includes('/restore?')?90000:20000);
   try{
     const response=await fetch(url,{headers:{accept:'application/json','content-type':'application/json'},...options,signal:controller.signal});
     const payload=await response.json();
     if(!response.ok||!payload.ok)throw Object.assign(new Error(payload.error?.message||'Google Drive 連線失敗'),{code:payload.error?.code});
     return payload.data;
   }catch(error){
     if(controller.signal.aborted)throw new Error('Google Drive 請求逾時，請稍後重新整理確認。');
     throw error;
   }finally{clearTimeout(timer)}
 }
 async function list(){const data=await json('/api/google-drive/backups'),rows=data.backups||[];byId('driveBackupSelect').innerHTML=rows.length?'<option value="">選擇 Drive 版本</option>'+rows.map(row=>`<option value="${row.id}">${new Date(row.createdTime).toLocaleString('zh-TW')}｜${row.description||row.name}</option>`).join(''):'<option value="">Drive 尚無資料</option>';return rows}
 async function connect(){try{await globalThis.TravelTripStorage.ready;const status=await json('/api/google-drive/status');byId('driveConnect').style.display=status.configured?'none':'';if(!status.configured){byId('driveDatabaseStatus').textContent=status.oauthReady?'Google Drive 尚未完成授權。':'尚未設定 Google Drive OAuth。';return}const rows=await list();if(!rows.length){byId('driveDatabaseStatus').textContent='Google Drive 已連接，請執行第一次同步。';return true}const latestId=rows[0].id,cachedId=localStorage.getItem('travelDriveLatestBackupId'),localTripCount=trips().length,cloudTripCount=backupTripCount(rows[0]),hasLocalData=localTripCount>0||clients().length>0;if(!latestBackupNeedsDownload(latestId,cachedId,hasLocalData,localTripCount,cloudTripCount)){progress(100,'使用本機快取');details();byId('driveDatabaseStatus').textContent=`已使用本機資料：${localTripCount.toLocaleString('zh-TW')} 團、${clients().length.toLocaleString('zh-TW')} 位客戶；Drive 沒有較新版本。`;return true}progress(25,localTripCount<cloudTripCount?'正在補回 Drive 完整資料':'正在讀取 Drive 最新資料');const latest=await json('/api/google-drive/backups/restore?id='+encodeURIComponent(latestId)),merged=reconcile(latest,snapshot());write(merged);await globalThis.TravelTripStorage.flush?.();localStorage.setItem('travelDriveLatestBackupId',latestId);localStorage.setItem('travelDriveLastSync',new Date().toISOString());progress(100,'Drive 資料已載入');details();byId('driveDatabaseStatus').textContent=`已載入並合併 Drive 資料：${merged.trips.length.toLocaleString('zh-TW')} 團、${merged.clients.length.toLocaleString('zh-TW')} 位客戶。`;return true}catch(error){byId('driveConnect').style.display='';byId('driveConnect').textContent='重新連接 Google Drive';byId('driveDatabaseStatus').textContent=`Google Drive 讀取失敗：${error.message}`;return false}}
 byId('driveConnect').onclick=()=>{location.href='/api/google-drive/connect'};
 let syncPromise=null,autoTimer=null,pendingAuto=false;
 let catalogChanged=false;
 if(globalThis.location?.protocol==='https:'){
   async function watchAsia(){
     let delay=30000;
     try{
       const data=await json('/api/asia-import/status?wait=1');
       if(data.total){
         byId('asiaImportStatus').textContent='亞洲景點建庫（不含中國）｜已查 '+data.checked+' / '+data.total+' 團，新增 '+data.added+' 份圖文，待重試 '+data.retry+' 團，無法取得 '+(data.unavailable||0)+' 團。'+(data.error||'');
         if(!data.pending)return;
         if(data.running)delay=1500;
       }
     }catch{}
     setTimeout(watchAsia,delay);
   }
   setTimeout(watchAsia,5000);
 }
 let spotRun=0;
 async function refreshSpots(){
   const run=++spotRun,box=byId('driveSpotStatus');
   try{
     const key=globalThis.WordLibrary?.getKey();
     if(!key){
       box.textContent='景點庫｜請先在「行程 Word」連線，這台電腦才能同步景點。';
       return;
     }
     box.textContent='景點庫｜正在比對雲端行程…';
     const response=await fetch('/api/spot-sync/resume',{method:'POST',headers:{'x-word-key':key},signal:AbortSignal.timeout(90000)});
     const payload=await response.json();
     if(!response.ok||!payload.ok)throw Error(payload.error?.message||'無法啟動景點更新');
     let state=payload.data;
     while(run===spotRun){
       const summary=state.summary;
       if(summary?.error)throw Error(summary.error);
       if(summary){
         const {checked,added,pending,existing,failed,skipped}=summary;
         box.textContent='景點庫｜'+(state.running?'同步中':pending?'本批結束':'比對完成')+
           '：檢查 '+checked+' 團、新增 '+added+' 份圖文、已有 '+existing+' 份、略過 '+skipped+' 筆、失敗 '+failed+' 團'+
           (pending?'；尚餘 '+pending+' 團（含失敗，下次同步續查）':'')+'。';
       }
       if(!state.running){
         if(!summary)box.textContent='景點庫｜尚未取得同步結果，請稍後再試。';
         return;
       }
       state=await json('/api/spot-sync/status');
     }
   }catch(error){
     if(run===spotRun)box.textContent='景點庫｜'+error.message+'（不影響行程備份）';
   }
 }
 document.addEventListener('travel:catalog-unchanged',()=>{if(!syncPromise)refreshSpots()});

 async function syncNow(automatic=false){
   await globalThis.TravelTripStorage.ready;
   if(syncPromise){pendingAuto=true;return syncPromise}
   if(!trips().length&&!clients().length){byId('driveDatabaseStatus').textContent='目前沒有可同步的行程或 CRM 資料。';return}
   const updateSpots=catalogChanged||!automatic;catalogChanged=false;
   syncPromise=(async()=>{
     const status=byId('driveDatabaseStatus');
     try{
       progress(15,'正在核對 Drive 版本');
       status.textContent=automatic?'資料已更新，正在自動備份到 Google Drive…':'正在同步到 Google Drive…';
       for(let attempt=0;attempt<2;attempt++){
         const [latest]=await list(),baseId=latest?.id||'';
         const remote=baseId?await json('/api/google-drive/backups/restore?id='+encodeURIComponent(baseId)):{};
         const payload=reconcile(remote,snapshot());
         if(!payload.trips.length&&!payload.clients.length)throw Error('沒有有效資料，已停止空白備份');
         progress(45,'正在儲存合併後的資料');
         let data;
         try{data=await json('/api/google-drive/backups',{method:'POST',body:JSON.stringify({...payload,baseId})})}
         catch(error){if(error.code==='STALE_VERSION'&&!attempt)continue;throw error}
         write(reconcile(payload,snapshot()));
         await globalThis.TravelTripStorage.flush?.();
         localStorage.setItem('travelDriveLatestBackupId',data.id);
         localStorage.setItem('travelDriveLastSync',new Date().toISOString());
         progress(100,'同步完成');details();
         status.textContent='Google Drive 同步完成：'+data.tripCount.toLocaleString()+' 團、'+data.clientCount+' 位客戶；保留最新 3 份備份。';
         if(updateSpots)void refreshSpots();
         await list();break;
       }
     }catch(error){if(updateSpots)catalogChanged=true;progress(0,'同步失敗');status.textContent='Google Drive 同步失敗：'+error.message}
     finally{syncPromise=null;if(pendingAuto){pendingAuto=false;scheduleAutoBackup()}}
   })();
   return syncPromise;
 }
 function scheduleAutoBackup(){clearTimeout(autoTimer);autoTimer=setTimeout(()=>syncNow(true),2500)}
 byId('driveSyncNow').onclick=()=>syncNow(false);
 byId('driveRestoreBackup').onclick=async()=>{const id=byId('driveBackupSelect').value;if(!id){byId('driveDatabaseStatus').textContent='請先選擇 Drive 版本。';return}if(prompt('還原會取代目前瀏覽器的行程與 CRM。請輸入「還原」確認：')!=='還原')return;try{progress(20,'正在從 Drive 下載');const data=await json('/api/google-drive/backups/restore?id='+encodeURIComponent(id));write(data);await globalThis.TravelTripStorage.flush?.();localStorage.setItem('travelDriveLatestBackupId',id);localStorage.setItem('travelDriveLastSync',new Date().toISOString());progress(100,'還原完成');details();byId('driveDatabaseStatus').textContent=`Drive 還原完成：${data.trips.length.toLocaleString('zh-TW')} 團、${data.clients.length.toLocaleString('zh-TW')} 位客戶。`}catch(error){progress(0,'還原失敗');byId('driveDatabaseStatus').textContent=`Drive 還原失敗：${error.message}`}};
 document.addEventListener('travel:database-updated',event=>{if(event.detail?.source==='official-sync')catalogChanged=true;details();byId('driveDatabaseStatus').textContent='本機資料已更新，正在準備自動備份到 Drive…';if(!event.detail?.deferBackup)scheduleAutoBackup()});document.addEventListener('travel:catalog-refresh-complete',()=>{catalogChanged=true;scheduleAutoBackup()});document.addEventListener('travel:storage-error',event=>{byId('driveDatabaseStatus').textContent='本機資料未能持久儲存：'+event.detail.message+'。請保持頁面開啟並同步 Drive。'});details();globalThis.travelDriveCatalogReady=connect();
}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install()}return{activeTrips,reconcile,mergeTrips,mergeClients,changedTrips,backupTripCount,latestBackupNeedsDownload,install};
});
