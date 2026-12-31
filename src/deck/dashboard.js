'use strict';
// Dados observados no jogo. Nenhuma ação ou requisição adicional ao servidor.
const fs=require('node:fs'),path=require('node:path');
const {leadOf,pctOf}=require('../lib/farm');
const BUCKET=15*60000,KEEP_DAYS=90,MAX_ROWS=4*96*KEEP_DAYS+4;
const COINS=['money','gems','diamonds'];
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const arr=v=>Array.isArray(v)?v:[];
const txt=v=>typeof v==='string'?v.slice(0,160):null;
const time=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<8640000000000000?v:null;
function localDay(t){const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function periodStart(now,days){const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-(days-1));return +d;}
const atSlot=(o,i)=>o?.[i]||null;
function pointsFor(log,curve,now){
 const by=new Map();
 for(const x of arr(log)){
  if(!Array.isArray(x))continue;const [t,lv,xp]=x;
  if(!time(t)||t>now||!Number.isInteger(lv)||lv<1||lv>5000)continue;
  // pctOf usa XP total e curva acumulada. Se a leitura não corresponder à
  // curva, não inferimos XP a partir de uma hipótese sobre a unidade.
  const pct=pctOf(curve,lv,xp);
  by.set(t,{at:t,level:lv,xp:pct===null?null:num(xp),progress:pct});
 }
 return [...by.values()].sort((a,b)=>a.at-b.at);
}
function delta(points,field){
 const valid=points.filter(x=>num(x[field])!==null);
 if(valid.length<2)return {value:null,firstAt:valid[0]?.at??null,lastAt:valid[0]?.at??null,samples:valid.length,reason:'sem_amostra'};
 // Quedas em XP ou nível indicam inconsistência, mudança de conta ou reset.
 if(valid.some((x,i)=>i>0&&x[field]<valid[i-1][field]))return {value:null,firstAt:valid[0].at,lastAt:valid.at(-1).at,samples:valid.length,reason:'queda'};
 return {value:valid.at(-1)[field]-valid[0][field],firstAt:valid[0].at,lastAt:valid.at(-1).at,samples:valid.length,reason:null};
}
function coinDelta(points){if(points.length<2)return {value:null,samples:points.length,firstAt:points[0]?.at??null,lastAt:points[0]?.at??null};return {value:points.at(-1).value-points[0].value,samples:points.length,firstAt:points[0].at,lastAt:points.at(-1).at};}
function total(values){const known=values.filter(v=>typeof v==='number'&&Number.isFinite(v));return {value:known.length?known.reduce((s,n)=>s+n,0):null,known:known.length,selected:values.length};}
function ivPerfect(m){return Array.isArray(m?.ivs)&&m.ivs.length===6&&m.ivs.every(v=>v===31);}
function collection(team,box){
 const knownTeam=Array.isArray(team),knownBox=Array.isArray(box);
 const mons=[...arr(team),...arr(box)].filter(m=>m&&num(m.dex)!==null);
 // Em troca time/PC, um UID pode aparecer temporariamente em ambas as listas.
 const seen=new Set(),unique=mons.filter(m=>{if(m.uid===null||m.uid===undefined)return true;const id=String(m.uid);if(seen.has(id))return false;seen.add(id);return true;});
 return {team:knownTeam?team.length:null,box:knownBox?box.length:null,total:knownTeam&&knownBox?unique.length:null,shiny:knownTeam&&knownBox?unique.filter(m=>m.shiny).length:null,perfect:knownTeam&&knownBox?unique.filter(ivPerfect).length:null,ivKnown:knownTeam&&knownBox?unique.filter(m=>Array.isArray(m.ivs)&&m.ivs.length===6&&m.ivs.every(v=>Number.isInteger(v)&&v>=0&&v<=31)).length:null};
}
function mon(m){return m?{dex:num(m.dex),level:num(m.lv),shiny:!!m.shiny,form:typeof m.form==='number'?m.form:txt(m.form)}:null;}
function validSlot(i){return Number.isInteger(i)&&i>=0&&i<4;}
class Dashboard{
 constructor({dir,store,accounts,curve,now=Date.now,lives=()=>[]}){
  this.file=path.join(dir,'dashboard-contas-v1.json');this.store=store;this.accounts=accounts;this.curve=curve;this.now=now;this.lives=lives;
  this.rows=new Map();this.dirty=false;this.error=null;this.readFailed=false;this.latest=Array.from({length:4},()=>({}));this.versions=[0,0,0,0];
  try{const old=JSON.parse(fs.readFileSync(this.file,'utf8'));if(old.v!==1)throw Error('Formato desconhecido');
   for(let i=0;i<4;i++)this.versions[i]=Number.isSafeInteger(old.versions?.[i])&&old.versions[i]>=0?old.versions[i]:0;
   for(const r of arr(old.rows).slice(-MAX_ROWS)){
    if(!r||!validSlot(r.slot)||!time(r.bucket)||r.bucket!==Math.floor(r.bucket/BUCKET)*BUCKET||r.bucket>now()||r.epoch!==this.versions[r.slot])continue;
    const clean={slot:r.slot,bucket:r.bucket,epoch:r.epoch,coins:{}};
    for(const k of COINS){const p=r.coins?.[k];if(p&&time(p.at)&&p.at>=r.bucket&&p.at<r.bucket+BUCKET&&p.at<=now()&&num(p.value)!==null){clean.coins[k]={at:p.at,value:p.value};this.putLatest(r.slot,k,clean.coins[k]);}}
    if(Object.keys(clean.coins).length)this.rows.set(r.slot+'|'+r.bucket,clean);
   }
   // Últimos valores sobrevivem à janela de retenção, com seus horários.
   for(let i=0;i<4;i++)for(const k of COINS){const p=old.latest?.[i]?.[k];if(p&&num(p.value)!==null&&time(p.at)&&p.at<=now())this.putLatest(i,k,{value:p.value,at:p.at});}
  }catch(e){if(e.code!=='ENOENT'){this.error='Histórico local não pôde ser lido. Arquivo anterior preservado.';this.readFailed=true;}}
  this.prune();this.timer=setInterval(()=>this.flush(),30000);this.timer.unref?.();
 }
 putLatest(i,k,p){if(!this.latest[i][k]||p.at>=this.latest[i][k].at)this.latest[i][k]=p;}
 observeBag(i,bag){if(!validSlot(i)||!bag||typeof bag!=='object')return;
  const now=this.now(),bucket=Math.floor(now/BUCKET)*BUCKET,key=i+'|'+bucket;
  for(const k of COINS){const v=num(bag[k]);if(v===null)continue;
   const p={at:now,value:v};this.putLatest(i,k,p);let r=this.rows.get(key);if(!r){r={slot:i,bucket,epoch:this.versions[i],coins:{}};this.rows.set(key,r);}
   const old=r.coins[k];if(!old||old.value!==v||now-old.at>=60000){r.coins[k]=p;this.dirty=true;}
  }
  if(this.rows.size>MAX_ROWS+32)this.prune();
 }
 prune(){const cutoff=periodStart(this.now(),KEEP_DAYS);for(const [k,r] of this.rows)if(r.bucket+BUCKET<=cutoff){this.rows.delete(k);this.dirty=true;}
  if(this.rows.size>MAX_ROWS){const extra=[...this.rows].sort((a,b)=>a[1].bucket-b[1].bucket).slice(0,this.rows.size-MAX_ROWS);for(const [k] of extra)this.rows.delete(k);this.dirty=true;}}
 flush(){if(!this.dirty||this.readFailed)return;this.prune();try{fs.mkdirSync(path.dirname(this.file),{recursive:true});const tmp=this.file+'.tmp';fs.writeFileSync(tmp,JSON.stringify({v:1,versions:this.versions,latest:this.latest,rows:[...this.rows.values()]}));fs.renameSync(tmp,this.file);this.dirty=false;this.error=null;}catch{this.error='Não foi possível gravar o histórico de saldos.';}}
 financeHistory(coin,since){
  this.prune();const d=this.store.get(),accounts=this.accounts(),now=this.now();
  return [0,1,2,3].map(i=>{
   const a=accounts[i]||{},seen=this.latest[i][coin],bag=d.bags?.[i],old=num(bag?.[coin]);
   const points=[...this.rows.values()].filter(r=>r.slot===i&&r.coins[coin]?.at>=since&&r.coins[coin].at<=now).map(r=>r.coins[coin]).sort((a,b)=>a.at-b.at);
   return {account:i+1,name:txt(d.accounts?.[i]?.name)||'Conta '+(i+1),connected:!!a.loaded&&!!a.ws,latest:seen?{...seen}:old!==null?{value:old,at:time(bag?.at)}:null,points};
  });
 }
 query(opts={}){
  const days=[1,7,30].includes(+opts.days)?+opts.days:7,slot=[1,2,3,4].includes(+opts.account)?+opts.account:null,now=this.now(),since=periodStart(now,days),d=this.store.get(),accounts=this.accounts(),lives=this.lives();
  this.prune();
  const filteredRows=Array.from({length:4},()=>[]);for(const r of this.rows.values())if(r.bucket+BUCKET>since&&r.bucket<=now)filteredRows[r.slot].push(r);
  const slots=[0,1,2,3].filter(i=>slot===null||i===slot-1);
  const detail=slots.map(i=>{
   const a=accounts[i]||{},t=d.teams?.[i],team=a.team??t?.team,box=a.box??t?.box,bag=d.bags?.[i],history=pointsFor(d.xpLog?.[i],this.curve,now);
   const p=history.filter(x=>x.at>=since),last=history.at(-1),trainer=a.trainer||null;
   const level=num(trainer?.lv)??last?.level??null,xp=num(trainer?.xp)??(last?.level===level?last?.xp??null:null),progress=level===null?null:pctOf(this.curve,level,xp);
   const collectionInfo=collection(team,box),lead=leadOf(team,level);
   const coins={},coinChanges={},coinDaily={};
   for(const k of COINS){
    const seen=this.latest[i][k],old=num(bag?.[k]);coins[k]=seen?{...seen,source:'observed'}:old!==null?{value:old,at:time(bag?.at),source:'legacy'}:null;
    const pp=filteredRows[i].filter(r=>r.coins[k]?.at>=since&&r.coins[k].at<=now).map(r=>r.coins[k]).sort((x,y)=>x.at-y.at);
    coinChanges[k]=coinDelta(pp);
    const daily=new Map();for(const v of pp)daily.set(localDay(v.at),v);coinDaily[k]=[...daily].map(([date,v])=>({date,...v}));
   }
   const byDay=new Map();for(const x of p)byDay.set(localDay(x.at),x);
   const xpGain=delta(p,'xp'),levelGain=delta(p,'level');
   const catchRows=arr(d.catches?.[i]).filter(c=>c&&time(c.t)&&c.t>=since&&c.t<=now);
   const captures={caught:catchRows.filter(c=>c.kind==='catch').length,shinyCaught:catchRows.filter(c=>c.kind==='catch'&&c.shiny).length,shinySeen:catchRows.filter(c=>c.kind==='shiny').length,escapes:catchRows.filter(c=>c.kind==='escape').length};
   const active=!!a.loaded&&!!a.ws;const h=a.hunt;
   const hAt=time(h?.at),hunt=h?{name:txt(h.name)||txt(h.id),at:hAt,durationMs:num(h.ms),xp:num(h.exp),rate:num(h.xph),recent:!!(active&&hAt&&now-hAt>=0&&now-hAt<=180000)}:null;
   const sessions=arr(d.sessions?.[i]).filter(s=>s&&!s.deleted&&time(s.start??s.t)&& (s.start??s.t)>=since&&(s.start??s.t)<=now);
   // Período contabiliza sessões iniciadas no intervalo, não soma XP de
   // sessões (podem sobrepor-se às medições do treinador).
   return {account:i+1,name:txt(d.accounts?.[i]?.name)||'Conta '+(i+1),status:txt(a.status)||'parado',connected:active,loaded:!!a.loaded,lastFrameAgo:num(a.lastFrameAgo),restarts:num(a.restarts),level,xp,progress,trainerAt:time(a.trainerAt)??last?.at??null,lead:mon(lead),team:arr(team).slice(0,6).map(mon),collection:{...collectionInfo,at:time(t?.at)},coins,coinChanges,coinDaily,xpGain,levelGain,xpDaily:[...byDay].map(([date,v])=>({date,...v})),capture:captureRowsSafe(captures,catchRows),sessions:sessions.length,hunt,eggs:a.eggs?{n:num(a.eggs.n),ready:num(a.eggs.ready),next:time(a.eggs.next)}:null,lives:arr(lives).filter(c=>String(c.slotId)===String(i)&&c.status==='Ao vivo').length};
  });
  const summary={online:detail.filter(a=>a.connected).length,loaded:detail.filter(a=>a.loaded).length,selected:detail.length,lives:detail.reduce((n,a)=>n+a.lives,0),coins:Object.fromEntries(COINS.map(k=>[k,total(detail.map(a=>a.coins[k]?.value))])),coinChanges:Object.fromEntries(COINS.map(k=>[k,total(detail.map(a=>a.coinChanges[k].value))])),collection:Object.fromEntries(['total','shiny','perfect'].map(k=>[k,total(detail.map(a=>a.collection[k]))])),xpGain:total(detail.map(a=>a.xpGain.value)),levelGain:total(detail.map(a=>a.levelGain.value)),huntRate:total(detail.map(a=>a.hunt?.recent?a.hunt.rate:null)),captures:detail.reduce((n,a)=>n+a.capture.caught,0),shinyCaught:detail.reduce((n,a)=>n+a.capture.shinyCaught,0)};
  return {version:1,generatedAt:now,days,since,accounts:detail,summary,history:{records:this.rows.size,retentionDays:KEEP_DAYS,intervalMinutes:15,error:this.error}};
 }
 stop(){clearInterval(this.timer);this.flush();}
}
function captureRowsSafe(c,rows){return {...c,events:rows.length};}
module.exports={Dashboard,pointsFor,delta,collection,periodStart,localDay,total};
