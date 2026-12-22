'use strict';
const crypto = require('node:crypto');
const {accessToken,GoogleDriveError} = require('./google-drive-store');
const FOLDER='旅遊助手｜獨立景點資料庫';
const fail=(message,status=502)=>{throw new GoogleDriveError('WORD_CLOUD',message,status)};
const root='https://www.googleapis.com/drive/v3/files';
const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const clean=(value,n)=>String(value||'').trim().slice(0,n);
function record(kind, input) {
  if(!['spot','draft'].includes(kind))fail('資料類型不正確',400);
  const name=clean(input?.name,180);
  if(!name)fail('請輸入名稱',400);
  if(kind==='draft'){
    if(!Array.isArray(input.state?.days)||!input.state.days.length||input.state.days.length>60)fail('草稿格式錯誤',400);
    return {kind,name,state:input.state};
  }
  const data=input.image?.data;
  if(!input.region||!input.description?.trim()||typeof data!=='string'||data.length>11200000||!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(data))fail('請確認地區、介紹和 JPG／PNG 圖片完整',400);
  return {kind,name,region:clean(input.region,20),season:clean(input.season,40),description:clean(input.description,30000),
    code:clean(input.code,24),day:Number(input.day)||null,image:{data,name:clean(input.image.name,150)}};
}
async function openLibrary(config,key,request=fetch){
  const denied=()=>fail('請輸入 Drive 景點資料夾內的 Word 連線碼。',403);
  if(!/^[a-f0-9]{64}$/.test(key||''))denied();
  if(!config.configured)fail('Drive 尚未連線',503);
  const token=(await accessToken(config,request)).access_token;
  const headers={authorization:'Bearer '+token};
  async function get(url){
    const res=await request(url,{headers,signal:AbortSignal.timeout(25000)});
    if(!res.ok)fail('Drive 讀取失敗，請稍後重試');
    return res;
  }
  async function list(parent,filter){
    const files=[];
    let pageToken='';
    do{
      const params=new URLSearchParams({q:"'"+parent+"' in parents and trashed = false and "+filter,
        fields:'nextPageToken,files(id,name,createdTime,description)',pageSize:'1000',orderBy:'createdTime desc'});
      if(pageToken)params.set('pageToken',pageToken);
      const result=await (await get(root+'?'+params)).json();
      files.push(...(result.files||[]));pageToken=result.nextPageToken;
    }while(pageToken);
    return files;
  }
  const folders=await list(config.folderId,"name = '"+FOLDER+"' and mimeType = 'application/vnd.google-apps.folder'");
  if(folders.length!==1)fail('請確認 Drive 內只有一個「'+FOLDER+'」資料夾');
  const folder=folders[0].id;
  const keys=await list(folder,"name = 'Word 連線碼.txt' and mimeType = 'text/plain'");
  if(keys.length!==1)denied();
  const secret=(await (await get(root+'/'+keys[0].id+'?alt=media')).text()).trim();
  if(!/^[a-f0-9]{64}$/.test(secret)||!crypto.timingSafeEqual(Buffer.from(secret),Buffer.from(key)))denied();
  const files=async kind=>list(folder,"name contains 'ta-"+kind+"-' and mimeType = 'application/json'");
  return {
    async search(kind,query='',region=''){
      const key=normalize(query);
      return (await files(kind)).flatMap(file=>{
        let meta;try{meta=JSON.parse(file.description)}catch{return []}
        if(meta?.kind!==kind||(region&&region!==meta.region)||!normalize(meta.name).includes(key))return [];
        return [{id:file.id,created:file.createdTime,name:meta.name,code:meta.code,day:meta.day,region:meta.region,season:meta.season}];
      });
    },
    async read(kind,id){
      if(!(await files(kind)).some(f=>f.id===id))fail('找不到此版本',404);
      return record(kind,await (await get(root+'/'+encodeURIComponent(id)+'?alt=media')).json());
    },
    async save(kind,input){
      const value=record(kind,input);
      const body=Buffer.from(JSON.stringify(value));
      const identity=kind==='spot'?crypto.createHash('sha256').update(JSON.stringify([value.region,value.season,value.name,value.description,value.image.data])).digest('hex'):crypto.randomUUID();
      const name='ta-'+kind+'-'+identity+'.json';
      if(kind==='spot'){
        const existing=await list(folder,"name = '"+name+"'");
        if(existing.length)return {id:existing[0].id,existing:true};
      }
      const {state,description,image,...meta}=value;
      const start=await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',{
        method:'POST',headers:{...headers,'content-type':'application/json','x-upload-content-type':'application/json','x-upload-content-length':String(body.length)},
        body:JSON.stringify({name,description:JSON.stringify(meta),parents:[folder],mimeType:'application/json'})});
      const url=start.headers.get('location');
      if(!start.ok||!url)fail('Drive 無法建立版本');
      const saved=await request(url,{method:'PUT',headers:{'content-type':'application/json'},body,signal:AbortSignal.timeout(90000)});
      if(!saved.ok)fail('Drive 儲存失敗');
      const result=await saved.json();
      if(!result.id)fail('未取得儲存結果');
      return {id:result.id};
    }
  };
}
module.exports={openLibrary,record};
