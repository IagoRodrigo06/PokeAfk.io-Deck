'use strict';
// Observações locais de ofertas: não representa vendas ou todo o mercado.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const DAY=86400000,MAX=30000,MIN_PEERS=5,RETENTION=30,MAX_PEERS=1000;
const PROFILES={any:[0,0,0,0,0,0],physical:[0,29,0,0,0,25],special:[0,0,0,29,0,25],defense:[29,0,29,0,29,0],perfect:[31,31,31,31,31,31]};
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:null;
const label=v=>typeof v==='string'&&/^[a-z0-9_-]{1,80}$/i.test(v)?v:null;
const day=t=>new Date(t).toISOString().slice(0,10);
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex').slice(0,32);
function normalize(l,at){
 if(!l||typeof l.id!=='string'||!l.id||l.id.length>512||l.id.startsWith('teste-')||l.soon>0||l.expires&&l.expires<=at)return null;
 const kind=l.kind==='mon'?'mon':l.kind==='item'?'item':null;
 const dex=num(l.dex,1,100000),item=label(l.item);
 if(!kind||kind==='mon'&&!Number.isInteger(dex)||kind==='item'&&!item)return null;
 const price=num(l.price,1,1e15),gems=num(l.gems,1,1e12);
 if(price===null&&gems===null)return null;
 const ivs=Array.isArray(l.ivs)&&l.ivs.length===6&&l.ivs.every(v=>Number.isInteger(v)&&v>=0&&v<=31)?l.ivs.slice():null;
 const iv=ivs?ivs.reduce((s,v)=>s+v,0):num(l.iv,0,186);
 return {id:hash(kind+'|'+l.id),kind,dex:kind==='mon'?dex:null,item:kind==='item'?item:null,form:label(l.form)??num(l.form,0,10000),shiny:!!l.shiny,lv:num(l.lv,1,1000000),iv,ivs,nature:num(l.nature,0,24),price,gems,at,day:day(at)};
}
function filters(input={}){
 const ivs=Object.hasOwn(PROFILES,input.profile)?PROFILES[input.profile]:PROFILES.any;
 return {dex:Number.isInteger(+input.dex)&&+input.dex>0&&+input.dex<=100000?+input.dex:null,kind:input.kind==='item'?'item':'mon',item:label(input.item),currency:input.currency==='gems'?'gems':'price',shiny:['yes','no'].includes(input.shiny)?input.shiny:'any',profile:Object.hasOwn(PROFILES,input.profile)?input.profile:'any',mins:Array.from({length:6},(_,i)=>Math.max(ivs[i],Math.min(31,Math.max(0,Math.floor(+input.mins?.[i]||0))))),minIv:Math.min(186,Math.max(0,Math.floor(+input.minIv||0))),minLv:Math.min(1000000,Math.max(0,Math.floor(+input.minLv||0))),maxPrice:Math.min(1e15,Math.max(0,+input.maxPrice||0)),discount:Math.min(95,Math.max(5,Math.round(+input.discount||30))),days:[7,14,30].includes(+input.days)?+input.days:14};
}
function matches(r,f,ceiling=true){
 if(r.kind!==f.kind||r[f.currency]===null||f.kind==='item'&&f.item&&r.item!==f.item||ceiling&&f.maxPrice&&r[f.currency]>f.maxPrice)return false;
 if(r.kind==='item')return true;
 return (!f.dex||r.dex===f.dex)&&(f.shiny==='any'||r.shiny===(f.shiny==='yes'))&&(!f.minIv||r.iv!==null&&r.iv>=f.minIv)&&(!f.minLv||r.lv!==null&&r.lv>=f.minLv)&&(!f.mins.some(Boolean)||r.ivs&&f.mins.every((m,i)=>r.ivs[i]>=m));
}
const group=r=>r.kind==='item'?'i|'+r.item:JSON.stringify(['m',r.dex,r.form,r.shiny]);
function comparable(a,b,sameGroup=false){
 if((!sameGroup&&group(a)!==group(b))||a.id===b.id)return false;
 if(a.kind==='item')return true;
 if(a.lv===null||b.lv===null||a.iv===null||b.iv===null)return false;
 const max=Math.max(a.lv,b.lv),min=Math.min(a.lv,b.lv);
 if(max-min>Math.max(5,min*.20)||Math.abs(a.iv-b.iv)>12)return false;
 return true;
}
function uniqueLatest(rows){const m=new Map();for(const r of rows){const old=m.get(r.id);if(!old||r.at>=old.at)m.set(r.id,r);}return [...m.values()];}
function stats(rows,currency){const ps=rows.map(r=>r[currency]).filter(Number.isFinite);return {count:ps.length,median:median(ps),min:ps.length?Math.min(...ps):null,max:ps.length?Math.max(...ps):null};}
function cleanSaved(r){
 if(!r||!r.id||!/^[a-f0-9]{32}$/.test(r.id)||!Number.isFinite(r.at)||r.at<0||r.at>8640000000000000)return null;
 const v=normalize({...r,id:'safe',expires:null,soon:0},r.at);
 return v?{...v,id:r.id}:null;
}
class MarketIntel{
 constructor({dir,market,now=Date.now}){this.file=path.join(dir,'mercado-inteligencia-v1.json');this.market=market;this.now=now;this.rows=new Map();this.cfg={enabled:false,filters:filters()};this.dirty=false;this.error=null;this.lastAlert=0;this.alerted=new Set();
  try{const raw=JSON.parse(fs.readFileSync(this.file,'utf8'));if(raw.v!==1)throw Error('Formato de histórico não reconhecido.');for(const v of (Array.isArray(raw.rows)?raw.rows:[]).slice(-MAX)){const r=cleanSaved(v);if(r)this.rows.set(r.day+'|'+r.id,r);}this.cfg={enabled:raw.config?.enabled===true,filters:filters(raw.config?.filters||{})};}catch(e){if(e.code!=='ENOENT'){this.error='Não foi possível ler o histórico anterior.';this.readFailed=true;}}
  this.prune();this.timer=setInterval(()=>this.flush(),30000);this.timer.unref?.();
 }
 prune(){const cutoff=day(this.now()-(RETENTION-1)*DAY);for(const [k,r] of this.rows)if(r.day<cutoff||r.at>this.now()+DAY){this.rows.delete(k);this.dirty=true;}if(this.rows.size>MAX){const excess=[...this.rows].sort((a,b)=>a[1].at-b[1].at).slice(0,this.rows.size-MAX);for(const [k] of excess)this.rows.delete(k);this.dirty=true;}}
 observe(list){const now=this.now();for(const l of list){const r=normalize(l,now);if(!r)continue;const k=r.day+'|'+r.id,old=this.rows.get(k);if(old&&old.price===r.price&&old.gems===r.gems&&old.lv===r.lv&&old.iv===r.iv&&old.nature===r.nature&&now-old.at<60000)continue;this.rows.set(k,r);this.dirty=true;}if(this.rows.size>MAX+250)this.prune();}
 flush(){if(!this.dirty)return;this.prune();if(this.readFailed)return;try{fs.mkdirSync(path.dirname(this.file),{recursive:true});const temp=this.file+'.tmp';fs.writeFileSync(temp,JSON.stringify({v:1,config:this.cfg,rows:[...this.rows.values()]}));fs.renameSync(temp,this.file);this.dirty=false;this.error=null;}catch{this.error='Não foi possível gravar o histórico local.';}}
 configure(p){this.cfg={enabled:p.enabled===true,filters:filters(p.filters||{})};this.dirty=true;this.flush();return this.cfg;}
 state(){return {records:this.rows.size,firstAt:[...this.rows.values()].reduce((t,r)=>t===null?r.at:Math.min(t,r.at),null),retention:RETENTION,maxRecords:MAX,error:this.error,config:this.cfg};}
 query(opts={}){
  this.prune();const f=filters(opts),now=this.now(),since=day(now-(f.days-1)*DAY);
  const inPeriod=[...this.rows.values()].filter(r=>r.day>=since);
  const observations=inPeriod.filter(r=>matches(r,f,false));
  const latest=uniqueLatest(inPeriod).filter(r=>matches(r,f,false)),groups=new Map();
  for(const r of latest){const k=group(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
  for(const [k,rs] of groups)if(rs.length>MAX_PEERS)groups.set(k,rs.sort((a,b)=>b.at-a.at).slice(0,MAX_PEERS));
  const active=this.market().filter(l=>Number.isFinite(l.seenAt)&&now-l.seenAt<=1800000&&(!l.expires||l.expires>now)).map(l=>({r:normalize(l,l.seenAt),l})).filter(x=>x.r&&matches(x.r,f));
  const evaluated=active.map(({r,l})=>{
    const peers=(groups.get(group(r))||[]).filter(p=>comparable(r,p,true));
    const s=stats(peers,f.currency),ref=s.count>=MIN_PEERS?s.median:null;
    const discount=ref!==null?Math.round((1-r[f.currency]/ref)*1000)/10:null;
    return {...r,seenAt:l.seenAt,account:Number.isInteger(l.account)?l.account+1:null,priceValue:r[f.currency],reference:ref,peerCount:s.count,discount,confidence:s.count>=15?'alta':s.count>=MIN_PEERS?'moderada':'insuficiente'};
  });
  evaluated.sort((a,b)=>(b.discount??-Infinity)-(a.discount??-Infinity)||a.priceValue-b.priceValue);
  const deals=evaluated.filter(r=>r.discount!==null&&r.discount>=f.discount);
  // Série por espécie/item escolhido E variante homogênea; não faz mediana entre espécies ou shiny/forma.
  const chosen=latest.filter(r=>f.kind==='mon'?f.dex===r.dex:!!f.item&&f.item===r.item);
  const variants=new Set(chosen.map(group));let daily=[],summary=null;
  // Uma opção de variante concreta é exigida quando há mistura de variantes.
  const chosenGroup=typeof opts.variant==='string'&&variants.has(opts.variant)?opts.variant:variants.size===1?[...variants][0]:null;
  if(chosenGroup){const rr=observations.filter(r=>group(r)===chosenGroup);summary=stats(latest.filter(r=>group(r)===chosenGroup),f.currency);const days=new Map();for(const r of rr){if(!days.has(r.day))days.set(r.day,[]);days.get(r.day).push(r);}daily=[...days].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,rs])=>({date,...stats(rs,f.currency)}));}
  const catalog=[...new Map([...uniqueLatest(inPeriod),...active.map(x=>x.r)].map(r=>[r.kind==='mon'?'m'+r.dex:'i'+r.item,{dex:r.dex,item:r.item}])).values()];
  return {filters:f,status:this.state(),active:evaluated.length,qualified:evaluated.filter(r=>r.reference!==null).length,opportunities:deals.length,rows:evaluated.slice(0,250),daily,summary,variants:[...variants].map(k=>{const r=chosen.find(r=>group(r)===k);return {key:k,shiny:r.shiny,form:r.form};}),variant:chosenGroup,catalog:catalog.slice(0,2000)};
 }
 alert(){const now=this.now();if(!this.cfg.enabled||now-this.lastAlert<60000)return null;const q=this.query(this.cfg.filters);const r=q.rows.find(x=>x.discount!==null&&x.discount>=q.filters.discount&&now-x.seenAt<=120000&&!this.alerted.has(x.id+'|'+x.priceValue));if(!r)return null;this.lastAlert=now;this.alerted.add(r.id+'|'+r.priceValue);if(this.alerted.size>5000)this.alerted.delete(this.alerted.values().next().value);return r;}
 exportData(){this.prune();return {version:1,generatedAt:this.now(),note:'Preços de anúncios observados; não são vendas.',rows:[...this.rows.values()]};}
 stop(){clearInterval(this.timer);this.flush();}
}
module.exports={MarketIntel,filters,normalize,comparable,median,MIN_PEERS};
