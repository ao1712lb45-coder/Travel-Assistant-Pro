'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pack,unpack,read,write}=require('../src/trip-storage');
const {createCatalogStore}=require('../src/trip-storage');

function fakeIndexedDB(initial, fail=false){
  let saved=initial;
  const db={transaction(){
    const tx={objectStore(){return{
      get(){const req={};queueMicrotask(()=>{req.result=saved;req.onsuccess()});return req},
      put(value){queueMicrotask(()=>{if(fail){tx.error=new Error('quota');tx.onerror()}else{saved=structuredClone(value);tx.oncomplete()}})}
    }}};
    return tx;
  }};
  return{open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req}};
}
function legacyFixture(rows){
  const values=new Map([['travelV10Db',JSON.stringify(pack(rows))]]);
  return {getItem:k=>values.get(k)||null,setItem(){throw new Error('localStorage quota exceeded')},removeItem:k=>values.delete(k)};
}
test('migrates an existing catalog despite localStorage quota and reloads large writes',async()=>{
  const old=[{code:'OLD',title:'舊資料'}],legacy=legacyFixture(old),idb=fakeIndexedDB(),store=createCatalogStore(idb,legacy);
  assert.equal(await store.ready,true);
  assert.deepEqual(store.read(),old);
  assert.equal(legacy.getItem('travelV10Db'),null);
  const large=[...old,{code:'NEW',raw:'景'.repeat(6_000_000)}];
  store.write(large);await store.flush();
  const reopened=createCatalogStore(idb,legacy);
  assert.equal(await reopened.ready,true);
  assert.deepEqual(reopened.read(),large);
});
test('migration failure does not erase legacy data',async()=>{
  const old=[{code:'OLD',title:'舊資料'}],legacy=legacyFixture(old),store=createCatalogStore(fakeIndexedDB(undefined,true),legacy);
  assert.equal(await store.ready,false);
  assert.deepEqual(store.read(),old);
  assert.ok(legacy.getItem('travelV10Db'));
  await assert.rejects(store.flush(),/quota/);
});

test('trip storage round trips every field without losing nested data',()=>{
  const trips=[{code:'A',title:'日本五日',price:'29,900元起',departures:[{date:'2027/01/01',seats:3}],guaranteedDeparture:false},{code:'B',title:'韓國四日',extra:'保留'}];
  assert.deepEqual(unpack(pack(trips)),trips);
});

test('trip storage reads legacy arrays and writes the compact TAP2 format',()=>{
  const values=new Map([['travelV10Db',JSON.stringify([{code:'OLD',title:'舊資料'}])]]),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  assert.deepEqual(read(storage),[{code:'OLD',title:'舊資料'}]);
  write([{code:'NEW',title:'新資料'}],storage);
  assert.equal(JSON.parse(values.get('travelV10Db')).format,'TAP2');
  assert.deepEqual(read(storage),[{code:'NEW',title:'新資料'}]);
});

test('compact storage removes repeated object keys from every trip row',()=>{
  const trips=Array.from({length:100},(_,index)=>({code:`T${index}`,title:'很長的行程標題',price:'29,900元起'}));
  assert.ok(JSON.stringify(pack(trips)).length<JSON.stringify(trips).length*.7);
});
