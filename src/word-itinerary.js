/* Travel Assistant Pro - editable Word itinerary generator with embedded images */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.TravelWordItinerary=api})(typeof globalThis!=='undefined'?globalThis:this,function(root){
'use strict';
const DAY_KEYS=['route','flight','breakfast','lunch','dinner','hotel'],enc=new TextEncoder();
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const blankAttraction=()=>({name:'',description:'',image:null});
const blankDay=()=>({...Object.fromEntries(DAY_KEYS.map(key=>[key,''])),attractions:[]});
const blankState=(days=5)=>({region:'',title:'',subtitle:'',notes:'',days:Array.from({length:days},blankDay)});
function normalizeImage(image){if(!image||typeof image!=='object'||!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*$/i.test(String(image.data||'')))return null;return{data:String(image.data),name:String(image.name||'景點圖片'),type:/^data:image\/png/i.test(image.data)?'image/png':'image/jpeg',width:Math.max(1,Number(image.width)||1200),height:Math.max(1,Number(image.height)||800)}}
function normalizeState(value){if(!value||typeof value!=='object'||!Array.isArray(value.days)||value.days.length<1||value.days.length>60)throw Error('天數須為 1～60 天');const state={region:String(value.region||''),title:String(value.title||''),subtitle:String(value.subtitle||''),notes:String(value.notes||''),days:value.days.map(day=>{const row=blankDay();DAY_KEYS.forEach(key=>row[key]=String(day?.[key]||''));row.attractions=Array.isArray(day?.attractions)?day.attractions.map(item=>({name:String(item?.name||''),description:String(item?.description||''),image:normalizeImage(item?.image),...(item?.code?{code:String(item.code),day:Number(item.day)||null}:{}),...(item?.season?{season:String(item.season)}:{})})):[];return row})};return state}
const searchKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
function matchesSpot(name,key){
  const value=searchKey(name);
  return value.includes(key)||(/^(流星瀑布|銀河瀑布|銀河流星瀑布|流星銀河瀑布)$/.test(key)&&/(流星銀河|銀河流星)(冰瀑布?|瀑布)/.test(value));
}
const REGION_RULES={
  日本:{codes:['TOM','SHI','TYO','NRT','HND','OSA','KIX','UKB','NGO','SPK','CTS','HKD','AKJ','AXT','KUH','OBO','MMB','SHB','SDJ','FUK','KMJ','OKA','AOJ','TOY','HIJ','TAK','KOJ','MYJ','KCZ','FSZ','HNA','KMQ','OKJ','KMI','OIT','NGS','YGJ','IZO','KMQ','ASJ','ISG'],terms:['日本','東京','大阪','北海道','日本東北','九州','沖繩','關西','北陸','名古屋','四國','廣島','岡山','富山','立山','黑部']},
  韓國:{codes:['SEL','ICN','GMP','PUS','CJU','TAE','CJJ','MWX','YNY'],terms:['韓國','首爾','釜山','濟州','仁川','江原道']},
  中國:{codes:['PEK','PKX','PVG','SHA','CAN','SZX','CTU','TFU','CKG','KMG','XIY','CSX','DYG','XNN','URC','LXA','HGH','NKG','WUH','CGO','TAO','TNA','HRB','DLC','SHE','FOC','XMN','KWL','HAK','SYX','KHN','HFE','TYN','LJG','KWE','INC','HET','DSN','LHW','JHG','NNG','ZUH','SWA'],terms:['中國','北京','上海','江南','廣州','深圳','重慶','成都','西安','雲南','昆明','山東','新疆','西藏','張家界']},
  東南亞:{codes:['BIN','SK2','KS2','MPH','SMM','JKT','CRK','BBT','BKK','CNX','CEI','HKT','USM','KBV','DAD','HAN','SGN','PQC','CXR','SIN','KUL','BKI','PEN','DPS','CGK','BTH','SUB','JOG','MNL','CEB','PNH','REP','RGN','BWN','VTE'],terms:['泰國','越南','新加坡','馬來西亞','印尼','峇里島','菲律賓','柬埔寨','寮國','緬甸','汶萊','東南亞']},
  歐洲:{codes:['KEF','HEL','ARN','OSL','CPH','CDG','FRA','MUC','VIE','PRG','FCO','MXP','LHR','AMS','ZRH','MAD','BCN','ATH','BUD','WAW'],terms:['冰島','丹麥','瑞典','挪威','芬蘭','歐洲','義大利','法國','德國','瑞士','奧地利','捷克','西班牙','葡萄牙','荷蘭','比利時','英國','愛爾蘭','北歐','東歐','南歐','希臘','克羅埃西亞','匈牙利','波蘭']},
  美加:{codes:['LAX','SFO','SEA','JFK','EWR','BOS','ORD','LAS','YVR','YYZ','YUL','YYC'],terms:['美國','加拿大','美加','洛杉磯','紐約','溫哥華','多倫多','阿拉斯加']},
  紐澳:{codes:['SYD','MEL','BNE','PER','CNS','AKL','CHC','ZQN'],terms:['澳洲','澳大利亞','紐西蘭','紐澳','雪梨','墨爾本','奧克蘭']},
  台灣:{codes:['TXG','YHN','THM','TKY','KIS'],terms:['台灣','臺灣']},
  南亞:{codes:['DEL','BOM','CCU','CMB','KTM','MLE','DAC','PBH'],terms:['尼泊爾','馬爾地夫','斯里蘭卡','不丹','孟加拉']},
  蒙古:{codes:['UBN','ULN'],terms:['蒙古國']},
  亞洲郵輪:{codes:['MBE'],terms:[]},
  中亞:{codes:['TAS','ALA','FRU','DYU','NQZ'],terms:['中亞','哈薩克','烏茲別克','吉爾吉斯','塔吉克','土庫曼']},
  中東非洲:{codes:['TUR','IST','DXB','AUH','DOH','CAI','AMM','TLV','CMN','JNB','CPT','NBO'],terms:['土耳其','杜拜','阿聯酋','埃及','約旦','以色列','摩洛哥','南非','肯亞','中東','非洲']}
};
function tripMatchesRegion(trip,region){if(!region||!REGION_RULES[region])return true;const rule=REGION_RULES[region],code=String(trip?.code||'').trim().toUpperCase(),text=searchKey([trip?.title,trip?.mainTitle,trip?.subtitle,trip?.destination].join(' '));const known=Object.keys(REGION_RULES).find(area=>REGION_RULES[area].codes.includes(code.slice(0,3)));if(known)return known===region;return rule.terms.some(term=>text.includes(searchKey(term)))}
function inferRegion(trip){
 const matches=Object.keys(REGION_RULES).filter(region=>tripMatchesRegion(trip,region));
 return matches.length===1?matches[0]:'';
}
function tourDateValue(code,now=new Date()){const match=String(code||'').match(/(\d{2})(\d{2})(\d{2})/);if(!match)return Number.MAX_SAFE_INTEGER;const value=new Date(2000+Number(match[1]),Number(match[2])-1,Number(match[3])).getTime(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime(),distance=value-today;return distance>=0?distance:Math.abs(distance)+366*86400000}
function catalogCandidates(trips,query,limit=50,region,deep=false){if(region===undefined&&typeof document!=='undefined')region=document.getElementById('wordRegion')?.value||'';const key=searchKey(query);if(!key)return[];const pool=(trips||[]).filter(trip=>tripMatchesRegion(trip,region)),ranked=pool.map(trip=>{const names=[...(trip.highlights||[]),...(trip.contentMatches||[]).flatMap(item=>[item.title,item.excerpt,...(item.attractions||[]),...(item.attractionDetails||[]).map(detail=>detail.name)])],text=searchKey([trip.title,trip.mainTitle,trip.subtitle,trip.destination,trip.raw,trip.fullContent,...names].join(' '));let score=text.includes(key)?100:0;names.forEach(name=>{const value=searchKey(name);if(value===key)score=Math.max(score,1000);else if(value.startsWith(key))score=Math.max(score,850);else if(value.includes(key))score=Math.max(score,700)});return{code:String(trip.code||'').trim().toUpperCase(),score}}).filter(item=>item.code),matched=ranked.filter(item=>item.score).sort((a,b)=>b.score-a.score),seen=new Set(matched.map(item=>item.code));if(region||deep)ranked.filter(item=>!seen.has(item.code)).sort((a,b)=>tourDateValue(a.code)-tourDateValue(b.code)).forEach(item=>{if(matched.length<limit){matched.push(item);seen.add(item.code)}});return [...new Set(matched.map(item=>item.code))].slice(0,limit)}
function seasonalLabel(item){
 const name=item?.name||'',text=name+' '+(item?.description||'');
 if(/芝櫻|紫藤|薰衣草|繡球|花海/.test(name))return '花季限定';
 if(/賞櫻|桜祭|櫻花季|櫻花祭/.test(text)||/櫻花|桜/.test(name))return '賞櫻／花季';
 if(/賞楓|紅葉季|楓紅限定/.test(text)||/楓|紅葉/.test(name))return '賞楓／紅葉';
 if(/冬季限定|冰雪祭|流冰|冰瀑|[（(]冬[)）]|玩雪|賞雪/.test(name))return '冬季限定';
 return '一般行程';
}
const complete=item=>item.source==='view'&&item.description?.trim()&&item.imageUrl;
function attractionChoices(results,query){const key=searchKey(query),choices=[];(results||[]).forEach(result=>(result.matches||[]).forEach(match=>{const details=match.attractionDetails||[];if(details.length)details.forEach(item=>choices.push({code:result.code,day:match.day,name:item.name,description:item.description||'',imageUrl:item.image||'',source:item.source||''}));else(match.attractions||[]).forEach(name=>choices.push({code:result.code,day:match.day,name,description:'',imageUrl:'',source:''}))}));const ranked=choices.map(item=>{const name=searchKey(item.name),description=searchKey(item.description),nameScore=name===key?1000:name.startsWith(key)?850:matchesSpot(name,key)?700:0,quality=(complete(item)?500:0)+(item.source==='view'?80:0)+(item.description?20:0)+(item.imageUrl?10:0);return{...item,season:seasonalLabel(item),score:nameScore?nameScore+quality:0}}).filter(item=>item.score).sort((a,b)=>b.score-a.score||String(a.name).length-String(b.name).length),seen=new Set;return ranked.filter(item=>{const identity=[searchKey(item.name),searchKey(item.description),item.imageUrl].join('|');if(seen.has(identity))return false;seen.add(identity);return true}).slice(0,30)}
function bestAttractionMatch(results,query){return attractionChoices(results,query)[0]||null}
function filename(state){return(String(state.title||'行程表').trim()||'行程表').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,90)}
function buildBrochureDocx(input){
  const state=normalizeState(input),media=[],relationships=[];let imageId=1,rows='';
  const cell=(content,width,options={})=>`<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${options.span?`<w:gridSpan w:val="${options.span}"/>`:''}${options.merge?`<w:vMerge w:val="${options.merge}"/>`:''}<w:vAlign w:val="center"/></w:tcPr>${content||paragraph('')}</w:tc>`;
  const attractionText=item=>`<w:p><w:pPr><w:spacing w:after="70"/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Microsoft JhengHei" w:hAnsi="Microsoft JhengHei" w:eastAsia="微軟正黑體"/><w:b/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">【${esc(item.name||'景點')}】：</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Microsoft JhengHei" w:hAnsi="Microsoft JhengHei" w:eastAsia="微軟正黑體"/><w:sz w:val="21"/></w:rPr><w:t xml:space="preserve">${esc(item.description||'')}</w:t></w:r></w:p>`;
  state.days.forEach((day,dayIndex)=>{
    const attractions=day.attractions.filter(item=>item.name||item.description||item.image),rowCount=3+attractions.length;let current=0;
    const dayCell=()=>cell(paragraph(`第\n${dayIndex+1}\n天`,{bold:true,center:true,size:22}),520,{merge:current++===0?'restart':'continue'});
    rows+=`<w:tr>${dayCell()}${cell(paragraph(day.route||'每日行程待填',{bold:true,size:22})+(day.flight?paragraph(day.flight,{size:21,color:'333333'}):''),9480,{span:2})}</w:tr>`;
    attractions.forEach(item=>{if(item.image){const ext=item.image.type==='image/png'?'png':'jpg',relId=`rIdImage${imageId}`,mediaPath=`media/image${imageId}.${ext}`;media.push({name:`word/${mediaPath}`,data:dataUrlBytes(item.image.data)});relationships.push(`<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${mediaPath}"/>`);rows+=`<w:tr>${dayCell()}${cell(drawing(relId,item.image,imageId),3000)}${cell(attractionText(item),6480)}</w:tr>`;imageId++}else rows+=`<w:tr>${dayCell()}${cell(attractionText(item),9480,{span:2})}</w:tr>`});
    rows+=`<w:tr>${dayCell()}${cell(paragraph(`早餐：${day.breakfast}　　中餐：${day.lunch}　　晚餐：${day.dinner}`,{size:20}),9480,{span:2})}</w:tr><w:tr>${dayCell()}${cell(paragraph(`住宿：${day.hotel}`,{size:20}),9480,{span:2})}</w:tr>`;
    if(current!==rowCount)throw Error('Word 行程列數不一致');
  });
  const borders=['top','left','bottom','right','insideH','insideV'].map(key=>`<w:${key} w:val="single" w:sz="6" w:color="555555"/>`).join(''),heading=paragraph('行程內容',{bold:true,center:true,size:34,color:'FF0000'}),identity=state.title?paragraph(state.title,{bold:true,center:true,size:24}):'',sub=state.subtitle?paragraph(state.subtitle,{center:true,size:20}):'';
  const document=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${heading}${identity}${sub}<w:tbl><w:tblPr><w:tblW w:w="10000" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${borders}</w:tblBorders><w:tblCellMar><w:top w:w="65" w:type="dxa"/><w:left w:w="75" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:right w:w="75" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="520"/><w:gridCol w:w="3000"/><w:gridCol w:w="6480"/></w:tblGrid>${rows}</w:tbl>${state.notes?paragraph(state.notes,{size:19}):''}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="650" w:right="700" w:bottom="650" w:left="700"/></w:sectPr></w:body></w:document>`,contentTypes=`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,rels=`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships.join('')}</Relationships>`;
  return zip([{name:'[Content_Types].xml',data:contentTypes},{name:'_rels/.rels',data:'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},{name:'word/document.xml',data:document},{name:'word/_rels/document.xml.rels',data:rels},...media]);
}
const crcTable=Array.from({length:256},(_,value)=>{for(let index=0;index<8;index++)value=(value&1)?0xedb88320^(value>>>1):value>>>1;return value>>>0});
function crc(bytes){let value=0xffffffff;for(const byte of bytes)value=crcTable[(value^byte)&255]^(value>>>8);return(value^0xffffffff)>>>0}
function asBytes(value){return value instanceof Uint8Array?value:enc.encode(String(value))}
function zip(entries){let offset=0;const chunks=[],central=[];const record=(size,values)=>{const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);for(const [at,value,width]of values)width===2?view.setUint16(at,value,true):view.setUint32(at,value,true);return bytes};for(const entry of entries){const name=enc.encode(entry.name),body=asBytes(entry.data),checksum=crc(body),header=record(30,[[0,0x04034b50,4],[4,20,2],[6,0x800,2],[14,checksum,4],[18,body.length,4],[22,body.length,4],[26,name.length,2]]);chunks.push(header,name,body);central.push(record(46,[[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x800,2],[16,checksum,4],[20,body.length,4],[24,body.length,4],[28,name.length,2],[42,offset,4]]),name);offset+=30+name.length+body.length}const centralSize=central.reduce((sum,item)=>sum+item.length,0);return new Blob([...chunks,...central,record(22,[[0,0x06054b50,4],[8,entries.length,2],[10,entries.length,2],[12,centralSize,4],[16,offset,4]])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})}
function dataUrlBytes(data){const base64=String(data).split(',')[1]||'',binary=typeof atob==='function'?atob(base64):Buffer.from(base64,'base64').toString('binary'),bytes=new Uint8Array(binary.length);for(let index=0;index<binary.length;index++)bytes[index]=binary.charCodeAt(index);return bytes}
function paragraph(text,{bold=false,center=false,size=22,after=60,color=''}={}){const runs=String(text??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').split('\n').map((part,index)=>(index?'<w:br/>':'')+`<w:t xml:space="preserve">${esc(part)}</w:t>`).join('');return`<w:p><w:pPr><w:spacing w:after="${after}"/>${center?'<w:jc w:val="center"/>':''}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Microsoft JhengHei" w:hAnsi="Microsoft JhengHei" w:eastAsia="微軟正黑體"/>${bold?'<w:b/>':''}${color?`<w:color w:val="${color}"/>`:''}<w:sz w:val="${size}"/></w:rPr>${runs}</w:r></w:p>`}
function drawing(relId,image,id,limits={}){const maxCx=limits.maxCx||2200000,maxCy=limits.maxCy||1750000,ratio=image.width/image.height;let cx=maxCx,cy=Math.round(cx/ratio);if(cy>maxCy){cy=maxCy;cx=Math.round(cy*ratio)}return`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="40"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${esc(image.name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(image.name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`}
const buildDocx=buildBrochureDocx;
function install(){if(typeof document==='undefined'||document.getElementById('wordItinerarySection'))return;const panel=document.querySelector('.wrap > .panel');if(!panel)return;let state=blankState(),saveTimer=null;const section=document.createElement('section');section.id='wordItinerarySection';section.className='section';section.innerHTML=`<h2>行程 Word 產生器 <span class="badge">可編輯 .docx</span></h2><div class="hint">建立每日行程、航班、餐食、飯店與圖文景點。上傳的 JPG／PNG 會真正嵌入 Word，離線開啟也看得到。</div><div class="btnrow"><button class="primary" id="wordDownload">下載 Word .docx</button><button id="wordUseCurrent">帶入目前行程</button><button id="wordAddDay">＋ 增加一天</button><button id="wordExport">匯出草稿</button><label style="display:inline-flex;margin:0"><span class="word-file-button">匯入草稿</span><input id="wordImport" type="file" accept=".json" style="display:none"></label><button id="wordReset">清空重填</button></div><div id="wordStatus" class="status"></div><div class="small" id="wordSaved"></div><div class="word-layout"><div><div class="hint word-basic"><label>行程標題</label><input id="wordTitle" placeholder="例如：首爾冬日玩雪五日"><label>出發日期／團號／補充說明</label><input id="wordSubtitle"><label>行程備註</label><textarea id="wordNotes"></textarea></div><div id="wordDays"></div><button id="wordAddDayBottom">＋ 增加一天</button></div><div class="word-preview-wrap"><b>行程表預覽</b><div id="wordPreview" class="word-paper"></div></div></div>`;panel.appendChild(section);const style=document.createElement('style');style.textContent=`.word-file-button{display:inline-block;border-radius:9px;padding:10px 14px;font-weight:700;cursor:pointer;background:#e9eef6;color:#22314a}.word-layout{display:grid;grid-template-columns:minmax(360px,1.08fr) minmax(320px,.92fr);gap:16px;margin-top:14px}.word-day{margin-top:12px}.word-day-head,.word-attraction-head{display:flex;justify-content:space-between;gap:8px;align-items:center}.word-day-head h3,.word-attraction-head b{margin:0}.word-attraction{border:1px solid #dce7e5;border-radius:10px;padding:10px;margin-top:9px;background:#fbfefd}.word-attraction img{display:block;max-width:220px;max-height:150px;margin-top:8px;border-radius:8px}.word-preview-wrap{position:sticky;top:92px;align-self:start}.word-paper{margin-top:8px;background:#fff;border:1px solid #dce3e7;padding:20px;box-shadow:0 4px 18px #20304012;color:#172033}.word-paper h1{text-align:center;font-size:20px}.word-paper table{width:100%;border-collapse:collapse}.word-paper td{border:1px solid #94a3b8;padding:7px;vertical-align:top;white-space:pre-wrap}.word-paper .day{width:48px;text-align:center;font-weight:700;vertical-align:middle}.word-paper .word-preview-attraction{padding:8px;border-top:1px dashed #cbd5e1}.word-paper img{display:block;max-width:100%;max-height:220px;margin:7px auto;border-radius:6px}@media(max-width:900px){.word-layout{grid-template-columns:1fr}.word-preview-wrap{position:static}}`;document.head.appendChild(style);const byId=id=>document.getElementById(id),show=(message,type='ok')=>{const box=byId('wordStatus');box.textContent=message;box.className='status show '+type},download=(blob,name)=>{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)},textState=()=>JSON.parse(JSON.stringify(state,(key,value)=>key==='image'&&value?{...value,data:''}:value));
  async function persist(){state.region=byId("wordRegion")?.value||state.region;clearTimeout(saveTimer);saveTimer=setTimeout(async()=>{try{if(!root.indexedDB)localStorage.setItem('travel-word-v2-text',JSON.stringify(textState()));if(root.indexedDB){await new Promise((resolve,reject)=>{const request=indexedDB.open('travel-assistant-word',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const tx=request.result.transaction('drafts','readwrite');tx.objectStore('drafts').put(state,'current');tx.oncomplete=()=>{request.result.close();resolve()};tx.onerror=()=>reject(tx.error)}})}byId('wordSaved').textContent=root.indexedDB?'本機草稿已暫存 '+new Date().toLocaleTimeString():'僅暫存文字，請匯出草稿保存圖片'}catch(error){show('暫存失敗，請先匯出草稿：'+error.message,'warn')}},400)}
  function preview(only){let html=`<h1>${esc(state.title||'行程標題')}</h1>${state.subtitle?`<p>${esc(state.subtitle)}</p>`:''}<table>`;state.days.forEach((day,index)=>{if(only&&only!==day)return;const attractions=day.attractions.filter(item=>item.name||item.description||item.image),span=3+attractions.length;html+=`<tbody><tr><td class="day" rowspan="${span}">第<br>${index+1}<br>天</td><td><b>${esc(day.route||'每日行程待填')}</b>${day.flight?`<br>${esc(day.flight)}`:''}</td></tr>`;attractions.forEach(item=>html+=`<tr><td><div class="word-preview-attraction"><b>${esc(item.name||'景點')}</b>${item.description?`<p>${esc(item.description)}</p>`:''}${item.image?`<img src="${item.image.data}" alt="${esc(item.name)}">`:''}</div></td></tr>`);html+=`<tr><td>早餐：${esc(day.breakfast)}　中餐：${esc(day.lunch)}　晚餐：${esc(day.dinner)}</td></tr><tr><td>住宿：${esc(day.hotel)}</td></tr></tbody>`});html+='</table>';if(state.notes)html+=`<p>${esc(state.notes)}</p>`;const box=byId('wordPreview');if(only&&box.querySelector('table')){const frag=document.createElement('div');frag.innerHTML=html;box.querySelectorAll('tbody')[state.days.indexOf(only)].replaceWith(frag.querySelector('tbody'))}else box.innerHTML=html}
  function attractionHtml(item,dayIndex,itemIndex){return`<div class="word-attraction"><div class="word-attraction-head"><b draggable="true" style="cursor:grab" data-day="${dayIndex}" data-drag="${itemIndex}">⠿ 景點 ${itemIndex+1}</b><button type="button" data-action="delete-attraction" data-day="${dayIndex}" data-attraction="${itemIndex}">刪除景點</button></div><label>景點名稱</label><div class="word-attraction-search" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px"><input data-day="${dayIndex}" data-attraction="${itemIndex}" data-attraction-key="name" value="${esc(item.name)}" placeholder="輸入部分名稱，例如：綠山國家"><button type="button" data-action="complete-attraction" data-day="${dayIndex}" data-attraction="${itemIndex}">從行程資料庫補全</button></div><div class="small">只使用行程資料庫與官網既有內容，不會自行編造。</div><div class="btnrow"><button data-action="star-spot" data-day="${dayIndex}" data-attraction="${itemIndex}">★ 收藏清單</button><button data-action="save-spot" data-day="${dayIndex}" data-attraction="${itemIndex}">另存景點版本</button></div><label>詳細介紹</label><textarea data-day="${dayIndex}" data-attraction="${itemIndex}" data-attraction-key="description">${esc(item.description)}</textarea><label>景點圖片（JPG／PNG，會嵌入 Word）</label><input type="file" accept="image/png,image/jpeg" data-image-day="${dayIndex}" data-image-attraction="${itemIndex}">${item.image?`<img src="${item.image.data}" alt="${esc(item.name)}"><button type="button" data-action="remove-image" data-day="${dayIndex}" data-attraction="${itemIndex}">移除圖片</button>`:''}</div>`}
  const library=root.WordLibrary;
  const region=()=>byId('wordRegion')?.value||'';
  const current=()=>({...state,region:region()});
  library?.mount(section,current,value=>{
    state=normalizeState(value);byId('wordRegion').value=state.region;render();persist();
  },show);
  async function findOfficial(database,query,area,button,signal){
    const codes=catalogCandidates(database,query,1000,area,true);
    if(!codes.length)throw Error('尚無此區行程，請先同步相關地區。');
    let checked=0,failed=0,found=-1,limit=Math.min(300,codes.length);
    const all=[];
    for(let offset=0;offset<limit;offset+=50){
      const batch=codes.slice(offset,offset+50);
      button.textContent='停止查詢 '+Math.min(offset+50,limit)+'/'+limit;
      const params=new URLSearchParams({codes:batch.join(','),keywords:['流星瀑布','銀河瀑布','銀河流星瀑布','流星銀河瀑布'].includes(searchKey(query))?query+',流星銀河,銀河流星':query});
      let data;
      for(let attempt=0;attempt<2;attempt++){
        signal.throwIfAborted();
        try{
          const response=await fetch('/api/besttour/content-search?'+params,{signal:AbortSignal.any([signal,AbortSignal.timeout(55000)])});
          const payload=await response.json();
          if(!response.ok||!payload.ok)throw Error(payload.error?.message||'官網讀取失敗');
          data=payload.data;
          if(data.checked>0||attempt)break;
        }catch(error){signal.throwIfAborted();if(attempt)throw Error('官網連線中斷，已成功檢查 '+checked+' 團：'+error.message)}
      }
      checked+=data.checked??0;failed+=data.failed??0;all.push(...(data.results||[]));
      const choices=attractionChoices(all,query).filter(complete);
      if(choices.length){
        if(found>=0)return choices;
        found=offset;
      }
      if(offset+50>=limit&&limit<codes.length&&found<0)limit=codes.length;
      show('已成功檢查 '+checked+' 團、失敗 '+failed+' 團｜本次上限 '+limit+' 團','warn');
      if(!checked&&failed>=100)throw Error('連續兩批查詢失敗，請稍後再試。未判定為查無景點。');
    }
    const choices=attractionChoices(all,query).filter(complete);
    if(!choices.length)throw Error('已成功檢查 '+checked+' 團、失敗 '+failed+' 團。已讀取的資料中沒有「'+query+'」的完整對應圖文。');
    return choices;
  }
  const jobs=new WeakMap();
  byId('wordDays').addEventListener('click',async event=>{
    const button=event.target.closest('button[data-action]');
    if(!button)return;
    const {action,day,attraction}=button.dataset;
    if(!['complete-attraction','save-spot','star-spot'].includes(action))return;
    event.stopImmediatePropagation();
    await completeSpot(button);
  },true);
  async function completeSpot(button){
    const {action,day,attraction}=button.dataset;
    const item=state.days[day]?.attractions[attraction],query=item?.name.trim(),area=region();
    if(!item)return;
    if(jobs.has(item)){jobs.get(item).abort();return}
    const original=button.textContent,controller=new AbortController(),signal=controller.signal;
    const before={...item};
    jobs.set(item,controller);
    try{
      if(action==='save-spot'){
        if(!query||!item.description.trim()||!item.image)throw Error('請先填入完整景點名稱、介紹與圖片。');
        button.disabled=true;
        await library.saveSpot(item,area);show('已儲存景點版本：'+item.name);return;
      }
      const stars=action==='star-spot';
      if(!stars&&!query)throw Error('請先輸入景點名稱。');
      button.textContent='查詢中…';
      let match='official';
      if(library.getKey()){
        try{match=await library.lookup(stars?'':query,area,stars)}
        catch(error){if(stars||!confirm(error.message+' 改查官網？'))throw error}
      }
      signal.throwIfAborted();
      if(match==='official'){
        if(stars)throw Error('此區尚無已連線的收藏景點。');
        await root.TravelTripStorage.ready;
        const choices=await findOfficial(root.TravelTripStorage.read(),query,area,button,signal);
        match=await library.pick(choices,query,true);
      }
      if(!match)return;
      signal.throwIfAborted();
      if(area!==region()||state.days[day]?.attractions[attraction]!==item||Object.keys(before).some(k=>item[k]!==before[k]))throw Error('編輯內容已變更，未覆蓋原資料。');
      const {name,description,image,code,day:sourceDay,season}=match;
      Object.assign(item,{name,description,image,code,day:sourceDay,season});render();persist();
      show('已套用：'+name);
      if(match.source==='view'&&library.getKey()&&area){
        try{await library.saveSpot(item,area);show('已套用並收錄於雲端：'+name)}
        catch(error){show('已套用，雲端未儲存：'+error.message,'warn')}
      }
    }catch(error){show(signal.aborted?'已停止查詢。':error.message,'warn')}
    finally{jobs.delete(item);button.disabled=false;button.textContent=original}
  }
  function checkMissing(){
    const missing=[];
    state.days.forEach((day,i)=>{
      const fields=[];
      if(!day.route.trim())fields.push('路線');
      if(!day.breakfast||!day.lunch||!day.dinner)fields.push('餐食');
      if(!day.hotel&&i<state.days.length-1)fields.push('住宿');
      if(!day.attractions.length||day.attractions.some(item=>!item.name||!item.description||!item.image))fields.push('景點圖文');
      if(fields.length)missing.push('第 '+(i+1)+' 天：'+fields.join('、'));
    });
    return !missing.length||confirm('以下資料尚未填完整，仍要下載嗎？\n'+missing.join('\n'));
  }
  let dragging;
  const container=byId('wordDays');
  container.addEventListener('dragstart',e=>{
    const handle=e.target.closest('[data-drag]');
    if(!handle)return;
    dragging=handle.dataset;e.dataTransfer.setData('text/plain',dragging.drag);
  });
  container.addEventListener('dragover',e=>{if(dragging&&e.target.closest('.word-attraction'))e.preventDefault()});
  container.addEventListener('dragend',()=>{dragging=null});
  container.addEventListener('drop',e=>{
    const dest=e.target.closest('.word-attraction')?.querySelector('[data-drag]')?.dataset;
    if(!dest||!dragging)return;
    e.preventDefault();
    const [item]=state.days[dragging.day].attractions.splice(Number(dragging.drag),1);
    state.days[dest.day].attractions.splice(Number(dest.drag),0,item);
    dragging=null;render();persist();
  });
  container.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-action]');
    if(!button)return;
    const {action,day}=button.dataset;
    if(!['duplicate','split'].includes(action))return;
    event.stopImmediatePropagation();
    const row=state.days[day];
    if(action==='duplicate'){
      if(state.days.length>=60)return show('最多 60 天','warn');
      state.days.splice(Number(day)+1,0,structuredClone(row));
    }else{
      const names=row.route.split(/(?:→|➜|➡|⇒|→|、|｜|；|\n|->|—|～|→)+/).map(s=>s.trim()).filter(Boolean);
      const existing=new Set(row.attractions.map(a=>searchKey(a.name)));
      const added=[...new Set(names)].filter(n=>!existing.has(searchKey(n))).map(name=>({...blankAttraction(),name}));
      if(!added.length)return show('請先輸入路線，以 → 或、分隔景點。','warn');
      row.attractions.push(...added);render();persist();
      if(!confirm('已拆出 '+added.length+' 個景點，是否依序查詢並預覽？'))return;
      for(const spot of added){
        const n=state.days.indexOf(row),index=row.attractions.indexOf(spot);
        const target=container.querySelector('[data-action="complete-attraction"][data-day="'+n+'"][data-attraction="'+index+'"]');
        if(!target)break;
        await completeSpot(target);
        if(!spot.image)break;
      }
      return;
    }
    render();persist();
  },true);
  function render(){byId('wordTitle').value=state.title;byId('wordSubtitle').value=state.subtitle;byId('wordNotes').value=state.notes;byId('wordDays').innerHTML=state.days.map((day,index)=>`<div class="hint word-day"><div class="word-day-head"><h3>第 ${index+1} 天</h3><div><button data-day="${index}" data-action="duplicate">複製此天</button><button type="button" data-action="up" data-day="${index}" ${index===0?'disabled':''}>↑</button><button type="button" data-action="down" data-day="${index}" ${index===state.days.length-1?'disabled':''}>↓</button><button type="button" data-action="delete-day" data-day="${index}" ${state.days.length===1?'disabled':''}>刪除此天</button></div></div><label>當日行程／路線</label><textarea data-day="${index}" data-day-key="route">${esc(day.route)}</textarea><label>當日航班（可多行）</label><textarea data-day="${index}" data-day-key="flight">${esc(day.flight)}</textarea><div class="grid3">${[['breakfast','早餐'],['lunch','中餐'],['dinner','晚餐']].map(([key,label])=>`<div><label>${label}</label><input data-day="${index}" data-day-key="${key}" value="${esc(day[key])}"></div>`).join('')}</div><label>住宿飯店</label><input data-day="${index}" data-day-key="hotel" value="${esc(day.hotel)}"><div class="btnrow"><button type="button" data-action="add-attraction" data-day="${index}">＋ 新增景點圖文</button><button data-day="${index}" data-action="split">拆分路線並查詢</button></div>${day.attractions.map((item,itemIndex)=>attractionHtml(item,index,itemIndex)).join('')}</div>`).join('');preview()}
  ['Title','Subtitle','Notes'].forEach(name=>byId('word'+name).addEventListener('input',()=>{state[name.toLowerCase()]=byId('word'+name).value;preview();persist()}));byId('wordDays').addEventListener('input',event=>{const day=state.days[Number(event.target.dataset.day)];if(!day)return;if(event.target.dataset.dayKey)day[event.target.dataset.dayKey]=event.target.value;if(event.target.dataset.attractionKey){const item=day.attractions[Number(event.target.dataset.attraction)];if(item)item[event.target.dataset.attractionKey]=event.target.value}preview(day);persist()});byId('wordDays').addEventListener('change',async event=>{if(event.target.dataset.imageDay===undefined)return;const file=event.target.files?.[0];if(!file)return;if(!['image/png','image/jpeg'].includes(file.type)){show('圖片僅支援 JPG 或 PNG。','warn');return}if(file.size>8*1024*1024){show('單張圖片不可超過 8 MB。','warn');return}try{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)}),dimensions=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve({width:image.naturalWidth,height:image.naturalHeight});image.onerror=()=>reject(Error('圖片無法讀取'));image.src=data});state.days[Number(event.target.dataset.imageDay)].attractions[Number(event.target.dataset.imageAttraction)].image={data,name:file.name,type:file.type,...dimensions};render();persist();show('圖片已加入，下載 Word 時會直接嵌入。')}catch(error){show('圖片加入失敗：'+error.message,'err')}});byId('wordDays').addEventListener('click',event=>{const button=event.target.closest('button[data-action]');if(!button)return;const dayIndex=Number(button.dataset.day),action=button.dataset.action,day=state.days[dayIndex];if(action==='add-attraction')day.attractions.push(blankAttraction());if(action==='delete-attraction')day.attractions.splice(Number(button.dataset.attraction),1);if(action==='remove-image')day.attractions[Number(button.dataset.attraction)].image=null;if(action==='delete-day'){if(state.days.length===1)return;if(!confirm(`刪除第 ${dayIndex+1} 天及其內容？`))return;state.days.splice(dayIndex,1)}if(action==='up'||action==='down'){const next=dayIndex+(action==='up'?-1:1);if(next<0||next>=state.days.length)return;[state.days[dayIndex],state.days[next]]=[state.days[next],state.days[dayIndex]]}render();persist()});const addDay=()=>{if(state.days.length>=60)return show("最多 60 天","warn");state.days.push(blankDay());render();persist()};byId('wordAddDay').onclick=addDay;byId('wordAddDayBottom').onclick=addDay;byId('wordUseCurrent').onclick=()=>{const title=document.getElementById('mainTitle')?.value.trim()||'',code=document.getElementById('code')?.value.trim()||'',dates=document.getElementById('dates')?.value.trim()||'',days=Number((document.getElementById('days')?.value.match(/\d+/)||[])[0])||state.days.length;if(title)state.title=title;state.subtitle=[code,dates].filter(Boolean).join('｜');while(state.days.length<days)state.days.push(blankDay());if(state.days.length>days&&confirm(`目前設定 ${state.days.length} 天，是否調整成 ${days} 天？`))state.days=state.days.slice(0,days);render();persist();show('已帶入目前行程的標題、團號、日期與天數。')};byId('wordExport').onclick=()=>download(new Blob([JSON.stringify({version:2,...current()},null,2)],{type:'application/json'}),filename(state)+'-Word草稿.json');byId('wordImport').onchange=async event=>{try{const file=event.target.files?.[0];if(!file)return;if(file.size>60*1024*1024)throw Error('草稿檔案過大');const value=normalizeState(JSON.parse(await file.text()));if(!confirm('以匯入草稿取代目前 Word 行程內容？'))return;state=value;byId("wordRegion").value=state.region;render();persist();show('草稿已匯入。')}catch(error){show('無法匯入草稿：'+error.message,'err')}finally{event.target.value=''}};byId('wordReset').onclick=()=>{if(confirm('清空全部內容並重設為五天？')){state=blankState();render();persist()}};byId('wordDownload').onclick=()=>{try{if(!state.title.trim()){show('請先填寫行程標題。','warn');byId('wordTitle').focus();return}if(!checkMissing())return;download(buildDocx(state),filename(state)+'.docx');show('Word 已產生；景點圖片已嵌入文件。')}catch(error){show('Word 產生失敗：'+error.message,'err')}};
  async function restore(){section.inert=true;try{if(root.indexedDB){const saved=await new Promise((resolve,reject)=>{const request=indexedDB.open('travel-assistant-word',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('drafts'),get=tx.objectStore('drafts').get('current');get.onsuccess=()=>{db.close();resolve(get.result)};get.onerror=()=>reject(get.error)}});if(saved)state=normalizeState(saved);else{const text=localStorage.getItem('travel-word-v2-text');if(text)state=normalizeState(JSON.parse(text))}}else{const text=localStorage.getItem("travel-word-v2-text");if(text)state=normalizeState(JSON.parse(text))}}catch(error){show('無法讀取舊草稿：'+error.message,'warn')}finally{if(state.region)byId("wordRegion").value=state.region;render();section.inert=false}}restore()
}
function installRegionControl(){if(typeof document==='undefined'||document.getElementById('wordRegion'))return;const title=document.getElementById('wordTitle');if(!title)return;const label=document.createElement('label');label.textContent='行程國家／區域（限制景點資料庫）';const select=document.createElement('select');select.id='wordRegion';select.innerHTML='<option value="">不限地區</option><option>日本</option><option>韓國</option><option>中國</option><option>東南亞</option><option>台灣</option><option>南亞</option><option>蒙古</option><option>亞洲郵輪</option><option>中亞</option><option>歐洲</option><option>美加</option><option>紐澳</option><option>中東非洲</option>';select.value=localStorage.getItem('travel-word-region')||'';const note=document.createElement('div');note.className='small';note.textContent='選定區域後只查該區行程；同一景點若有一般、賞櫻、賞楓或季節限定版本，會顯示選單讓你選擇。';select.addEventListener('change',()=>localStorage.setItem('travel-word-region',select.value));title.parentNode.insertBefore(note,title.previousElementSibling);title.parentNode.insertBefore(select,note);title.parentNode.insertBefore(label,select)}
function installWidePreview(){if(typeof document==='undefined'||document.getElementById('wordWidePreviewStyle'))return;const style=document.createElement('style');style.id='wordWidePreviewStyle';style.textContent='.wrap{max-width:1500px}.word-layout{width:100%;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:18px}.word-layout>*,.word-preview-wrap,.word-paper{min-width:0;max-width:100%}.word-preview-wrap{top:82px;max-height:calc(100vh - 100px);overflow-y:auto;overscroll-behavior:contain;padding-right:6px;scrollbar-gutter:stable}.word-preview-wrap>b{position:sticky;top:0;z-index:2;display:block;background:#fff;padding:4px 0 9px}.word-paper{width:100%;padding:20px;overflow:hidden;overflow-wrap:anywhere}.word-paper table{table-layout:fixed}.word-paper .word-preview-attraction{font-size:15px;line-height:1.65}@media(max-width:1050px){.word-layout{grid-template-columns:1fr}.word-preview-wrap{position:static;max-height:none;overflow:visible;padding-right:0}.word-preview-wrap>b{position:static}}';document.head.appendChild(style)}
function start(){install();installRegionControl();installWidePreview()}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start()}
return{blankAttraction,blankDay,blankState,normalizeState,matchesSpot,searchKey,tripMatchesRegion,inferRegion,catalogCandidates,seasonalLabel,attractionChoices,bestAttractionMatch,filename,zip,buildDocx,install};
});
