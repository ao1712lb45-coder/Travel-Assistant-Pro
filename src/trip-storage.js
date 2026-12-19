(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.TravelTripStorage=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const KEY='travelV10Db',FORMAT='TAP2';
function pack(trips){
  const rows=Array.isArray(trips)?trips:[],keys=[...new Set(rows.flatMap(row=>row&&typeof row==='object'?Object.keys(row):[]))];
  return{format:FORMAT,keys,rows:rows.map(row=>keys.map(key=>Object.prototype.hasOwnProperty.call(row,key)?row[key]:null))};
}
function unpack(value){
  if(Array.isArray(value))return value;
  if(!value||value.format!==FORMAT||!Array.isArray(value.keys)||!Array.isArray(value.rows))return[];
  return value.rows.map(values=>{const row={};value.keys.forEach((key,index)=>{if(values[index]!==null&&values[index]!==undefined)row[key]=values[index]});return row});
}
function legacyRead(storage){try{return unpack(JSON.parse(storage.getItem(KEY)||'[]'))}catch(_){return[]}}
function createCatalogStore(indexedDB,storage,onError=()=>{}){
  let rows=legacyRead(storage),db=null,queue=Promise.resolve(),lastError=null;
  function open(){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('TravelAssistantCatalog',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('catalog');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error('本機資料庫被其他分頁占用，請關閉舊分頁後重試。'));
    });
  }
  function load(database){
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('catalog','readonly'),req=tx.objectStore('catalog').get('trips');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
  }
  function persist(database,snapshot){
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('catalog','readwrite');
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error('本機資料庫寫入已中止'));tx.onerror=()=>reject(tx.error||new Error('本機資料庫寫入失敗'));
      tx.objectStore('catalog').put(pack(snapshot),'trips');
    });
  }
  const ready=(async()=>{
    try{
      const database=await open(),saved=await load(database);
      if(saved!==undefined){
        const stored=unpack(saved);
        if(rows.length){
          const byCode=new Map(stored.map(row=>[String(row.code||'').toUpperCase(),row]));
          for(const row of rows){const code=String(row.code||'').toUpperCase();const old=byCode.get(code);if(!old||(Date.parse(row.updated)||0)>(Date.parse(old.updated)||0))byCode.set(code,row)}
          rows=[...byCode.values()];
          await persist(database,rows);
          if(JSON.stringify(await load(database))!==JSON.stringify(pack(rows)))throw new Error('舊資料合併驗證失敗');
        }else rows=stored;
      }else {
        await persist(database,rows);
        const migrated=await load(database);
        if(JSON.stringify(migrated)!==JSON.stringify(pack(rows)))throw new Error('舊資料移轉驗證失敗');
      }
      db=database;
      // Keep the legacy copy unless a durable replacement has been verified.
      try{const raw=storage.getItem(KEY);if(raw&&unpack(JSON.parse(raw)).length)storage.removeItem(KEY)}catch(_){}
      return true;
    }catch(error){lastError=error;onError(error);return false}
  })();
  function write(next){
    const snapshot=Array.isArray(next)?next:[];
    if(!db){
      storage.setItem(KEY,JSON.stringify(pack(snapshot)));
      rows=snapshot;
      lastError=null;
      return rows;
    }
    rows=snapshot;
    queue=queue.catch(()=>{}).then(()=>persist(db,snapshot)).then(()=>{lastError=null},error=>{lastError=error;onError(error)});
    return rows;
  }
  async function flush(){await ready;await queue;if(lastError)throw lastError}
  return{ready,read:()=>rows,write,flush};
}
const browserStore=typeof document!=='undefined'&&globalThis.indexedDB?createCatalogStore(globalThis.indexedDB,globalThis.localStorage,error=>{
  document.dispatchEvent(new CustomEvent('travel:storage-error',{detail:{message:error?.message||String(error)}}));
}):null;
function read(storage){return storage!==undefined?legacyRead(storage):browserStore?browserStore.read():legacyRead(globalThis.localStorage)}
function write(trips,storage){if(storage===undefined&&browserStore)return browserStore.write(trips);const rows=Array.isArray(trips)?trips:[];(storage||globalThis.localStorage).setItem(KEY,JSON.stringify(pack(rows)));return rows}
return{KEY,FORMAT,pack,unpack,read,write,createCatalogStore,ready:browserStore?.ready||Promise.resolve(false),flush:()=>browserStore?.flush()||Promise.resolve()};
});
