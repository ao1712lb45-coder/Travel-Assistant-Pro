'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { mergeTrips, mergeClients, changedTrips, backupTripCount, latestBackupNeedsDownload } = require('../src/cloud-database');

test('Drive startup requests status and backups in a browser without Node global', async () => {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { style:{} });
    return elements.get(id);
  };
  const calls = [];
  const context = vm.createContext({
    document:{
      readyState:'complete',
      getElementById:id=>id==='cloudDatabasePanel'?null:id==='syncBesttour'?{closest:()=>({querySelector:()=>({insertAdjacentElement(){}})})}:element(id),
      createElement:()=>({style:{}}),
      addEventListener(){}
    },
    localStorage:{getItem:()=>null},
    TravelTripStorage:{read:()=>[]},
    AbortController,setTimeout,clearTimeout,
    fetch:async url=>{
      calls.push(url);
      return {ok:true,json:async()=>({ok:true,data:url.endsWith('/status')?{configured:true}:{backups:[]}})};
    }
  });
  vm.runInContext(fs.readFileSync(require.resolve('../src/cloud-database'),'utf8'),context);
  assert.equal(await context.travelDriveCatalogReady,true);
  assert.deepEqual(calls,['/api/google-drive/status','/api/google-drive/backups']);
  assert.match(element('driveBackupSelect').innerHTML,/Drive 尚無資料/);
});

test('cloud merge returns only one record for each normalized tour code', () => {
  const merged = mergeTrips(
    [{ code:'ABC', title:'cloud', updated:'2026-07-20T00:00:00Z' }],
    [{ code:' abc ', title:'local', updated:'2026-07-21T00:00:00Z' }, { code:'XYZ', title:'other' }]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.find(row => row.code === 'ABC').title, 'local');
});

test('unchanged records are not uploaded again', () => {
  const trip = { code:'ABC', title:'same' };
  const known = new Map([['ABC', JSON.stringify(trip)]]);
  assert.deepEqual(changedTrips([trip], known), []);
  assert.equal(changedTrips([{ ...trip, title:'updated' }], known).length, 1);
});

test('Drive client merge keeps the latest CRM record',()=>{const rows=mergeClients([{id:'1',name:'舊',updated:'2026-01-01'}],[{id:'1',name:'新',updated:'2026-01-02'}]);assert.equal(rows[0].name,'新')});

test('downloads Drive only when the local cache is missing or the latest backup changed',()=>{
  assert.equal(latestBackupNeedsDownload('drive-2','drive-2',true),false);
  assert.equal(latestBackupNeedsDownload('drive-2','drive-1',true),true);
  assert.equal(latestBackupNeedsDownload('drive-2','drive-2',false),true);
  assert.equal(latestBackupNeedsDownload('drive-2','',true),true);
});

test('downloads the same Drive version again when the local catalog unexpectedly shrank',()=>{
  const row={description:'Travel Assistant 備份：10538 團、1 位客戶'};
  assert.equal(backupTripCount(row),10538);
  assert.equal(latestBackupNeedsDownload('drive-2','drive-2',true,6853,backupTripCount(row)),true);
  assert.equal(latestBackupNeedsDownload('drive-2','drive-2',true,10538,backupTripCount(row)),false);
});
