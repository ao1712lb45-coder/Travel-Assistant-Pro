(function(root){
'use strict';
const $=id=>document.getElementById(id);
const keyName='ta-word-drive-key';
const getKey=()=>localStorage.getItem(keyName)||'';
const favorites=()=>new Set(JSON.parse(localStorage.getItem('ta-word-favorites')||'[]'));
async function call(kind,params={},input,key=getKey()){
  if(!key)throw Error('請先在「雲端景點與草稿」連線。');
  const res=await fetch('/api/word-library?'+new URLSearchParams({kind,...params}),{
    headers:{'x-word-key':key,'content-type':'application/json'},method:input?'POST':'GET',
    body:input?JSON.stringify(input):undefined,signal:AbortSignal.timeout(input?100000:45000)});
  const payload=await res.json();
  if(!res.ok||!payload.ok)throw Error(payload.error?.message||'Drive 讀取失敗');
  return payload.data;
}
async function image(value){
  const img=new Image();
  img.src=value.data;
  await img.decode();
  if(value.data.startsWith('data:image/webp')){
    const canvas=document.createElement('canvas');
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    canvas.getContext('2d').drawImage(img,0,0);
    value={...value,data:canvas.toDataURL('image/png')};
  }
  return {data:value.data,name:value.name,width:img.naturalWidth,height:img.naturalHeight,type:value.data.startsWith('data:image/png')?'image/png':'image/jpeg'};
}
async function detail(row){
  if(row.id){
    const value=await call('spot',{id:row.id});
    return {...value,image:await image(value.image)};
  }
  const res=await fetch('/api/besttour/image?url='+encodeURIComponent(row.imageUrl),{signal:AbortSignal.timeout(25000)});
  const payload=await res.json();
  if(!res.ok||!payload.ok)throw Error(payload.error?.message||'景點圖片讀取失敗');
  return {...row,image:await image(payload.data)};
}
function pick(rows,query,official=false){
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(530px,92vw);max-height:85vh;border:1px solid #c9e2df;border-radius:16px;color:#153738;padding:20px';
    dialog.innerHTML='<b></b><select style="margin:12px 0"></select><img style="display:block;max-height:210px;max-width:100%;margin:auto;border-radius:8px"><p style="white-space:pre-line;max-height:23vh;overflow:auto"></p><div class="btnrow"><button class="primary">套用圖文</button><button>☆ 收藏</button><button>改查官網</button><button>取消</button></div>';
    const select=dialog.querySelector('select'),pic=dialog.querySelector('img'),note=dialog.querySelector('p');
    const [apply,star,more,cancel]=dialog.querySelectorAll('button');
    dialog.querySelector('b').textContent=(official?'官網':'雲端')+'｜'+query+' · '+rows.length+' 個版本';
    rows.forEach((row,i)=>select.add(new Option([row.season,row.name,row.code,row.day?'第 '+row.day+' 天':'',row.created?.slice(0,10)].filter(Boolean).join('｜'),i)));
    let item=null,generation=0,answer=null;
    const current=()=>rows[Number(select.value)];
    more.hidden=official;star.hidden=official;
    const updateStar=()=>star.textContent=favorites().has(current().id)?'★ 取消收藏':'☆ 收藏';
    star.onclick=()=>{
      const set=favorites(),id=current().id;
      if(set.has(id))set.delete(id);else set.add(id);
      localStorage.setItem('ta-word-favorites',JSON.stringify([...set]));updateStar();
    };
    select.onchange=async()=>{
      const n=++generation;
      updateStar();item=null;apply.disabled=true;pic.removeAttribute('src');note.textContent='正在載入圖文…';
      try{
        const value=await detail(current());
        if(n!==generation)return;
        item=value;pic.src=value.image.data;note.textContent=value.description;apply.disabled=false;
      }catch(e){if(n===generation)note.textContent='此版本無法使用：'+e.message}
    };
    apply.onclick=()=>{answer=item;dialog.close()};
    more.onclick=()=>{answer='official';dialog.close()};
    cancel.onclick=()=>dialog.close();
    dialog.onclose=()=>{generation++;dialog.remove();resolve(answer)};
    document.body.appendChild(dialog);dialog.showModal();select.onchange();
  });
}
async function lookup(query,region,onlyStars=false){
  const fav=favorites();
  const rows=(await call('spot',{query,region})).filter(row=>!onlyStars||fav.has(row.id));
  if(!rows.length)return 'official';
  rows.sort((a,b)=>Number(fav.has(b.id))-Number(fav.has(a.id)));
  return pick(rows,query||'收藏景點');
}
function saveSpot(item,region){
  if(!region)throw Error('請先選擇行程國家／區域再儲存景點。');
  return call('spot',{}, {...item,region,season:item.season||root.TravelWordItinerary.seasonalLabel(item)});
}
function mount(section,current,load,show){
 const panel=document.createElement('details');
 panel.className='hint';panel.open=!getKey();panel.style.marginTop='10px';
 panel.innerHTML='<summary style="cursor:pointer;font-weight:700">雲端景點與草稿</summary><div class="small">首次使用請貼上 Google Drive「旅遊助手｜獨立景點資料庫」內的 Word 連線碼。僅在信任的電腦連線，資料夾成員可共用圖文與草稿。</div><div class="btnrow"><input id="wordKey" type="password" autocomplete="off" style="flex:1;min-width:140px" placeholder="Word 連線碼"><button id="wordLink">連線</button><button id="wordUnlink">中斷連線</button></div><div class="btnrow"><button id="wordSaveCloud">另存雲端草稿</button><button id="wordListCloud">讀取版本清單</button><button id="wordLoadCloud">載入選取版本</button></div><select id="wordVersions"><option value="">尚未載入版本</option></select><div id="wordCloudInfo" class="small"></div>';
 section.querySelector('#wordStatus').before(panel);
 const info=text=>$('wordCloudInfo').textContent=text;
 const action=(id,task)=>$(id).onclick=async()=>{
   $(id).disabled=true;info('處理中…');
   try{await task()}catch(e){info(e.message)}finally{$(id).disabled=false}
 };
 const refresh=async()=>{
   const items=await call('draft');
   $('wordVersions').replaceChildren(...items.map(x=>new Option(x.name+'｜'+new Date(x.created).toLocaleString('zh-TW'),x.id)));
   info('共 '+items.length+' 個雲端草稿版本。');
 };
 const connected=()=>{
   const linked=Boolean(getKey());
   $('wordUnlink').hidden=!linked;$('wordLink').hidden=linked;$('wordKey').hidden=linked;
   info(linked?'已記住連線。景點套用後自動收錄；草稿需按「另存雲端草稿」。':'尚未連線，可使用官網補全及本機草稿。');
 };
 connected();
 action('wordLink',async()=>{
   const key=$('wordKey').value.trim();
   const rows=await call('spot',{},null,key);
   localStorage.setItem(keyName,key);$('wordKey').value='';connected();info('連線成功，已收錄 '+rows.length+' 筆景點圖文。');
 });
 action('wordUnlink',async()=>{localStorage.removeItem(keyName);$('wordVersions').replaceChildren();connected()});
 action('wordSaveCloud',async()=>{
   const state=current(),name=prompt('草稿名稱（每次儲存都會新增版本）',state.title);
   if(!name?.trim()){connected();return}
   await call('draft',{}, {name,state});await refresh();info('已另存雲端版本：'+name);
 });
 action('wordListCloud',refresh);
 action('wordLoadCloud',async()=>{
   const id=$('wordVersions').value;
   if(!id)throw Error('請先讀取版本清單並選擇草稿。');
   const value=await call('draft',{id});
   if(confirm('以「'+value.name+'」取代目前編輯內容？')){load(value.state);info('已載入 '+value.name)}
   else connected();
 });
}
root.WordLibrary={getKey,lookup,pick,saveSpot,mount};
})(globalThis);
