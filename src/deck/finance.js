'use strict';
// Local, passivo. Não envia comandos ao jogo. Saldos e operações confirmadas são visões distintas.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {localDay,periodStart}=require('./dashboard');
const COINS=['money','gems','diamonds'],DAYS=90,MAX_EVENTS=1000,MAX_DEALS=12000;
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const slotOk=i=>Number.isInteger(i)&&i>=0&&i<4;
const arr=v=>Array.isArray(v)?v:[];
const sum=a=>{const b=a.filter(Number.isFinite);return b.length?b.reduce((x,y)=>x+y,0):null;};
const cleanName=s=>typeof s==='string'&&s.length<=160&&s.trim()?s.trim():null;
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
class Finance{
 constructor({dir,dashboard,now=Date.now}){
  this.file=path.join(dir,'financeiro-v1.json');this.dashboard=dashboard;this.now=now;
  this.state={v:1,createdAt:now(),daily:{},events:[],deals:{},cutoff:[0,0,0,0],identity:[null,null,null,null]};
  this.anchors=Array.from({length:4},()=>({}));this.identities=Array.from({length:4},()=>new Set());this.dirty=false;this.error=null;this.readFailed=false;
  try{const s=JSON.parse(fs.readFileSync(this.file,'utf8'));if(s.v!==1||!s.daily||!s.deals||!Array.isArray(s.events)||!Array.isArray(s.cutoff)||!Array.isArray(s.identity))throw Error('Formato desconhecido');this.state=s;}
  catch(e){if(e.code!=='ENOENT'){this.error='Histórico financeiro não pôde ser lido; arquivo anterior preservado.';this.readFailed=true;}}
  this.prune();this.timer=setInterval(()=>this.flush(),30000);this.timer.unref?.();
 }
 gap(i){if(slotOk(i)){this.anchors[i]={};this.identities[i].clear();}}
 reset(i){if(!slotOk(i))return;this.gap(i);this.state.cutoff[i]=this.now();this.state.identity[i]=null;this.dirty=true;}
 welcome(i,msg){
  if(!slotOk(i))return;this.gap(i);
  const id=cleanName(msg?.you),own=arr(msg?.ents).find(e=>id&&e?.id===id),name=cleanName(own?.n);
  // Nome obtido do próprio avatar, não de um anúncio ou de outro jogador.
  if(name){const h=hash(name);if(this.state.identity[i]&&this.state.identity[i]!==h)this.reset(i);this.state.identity[i]=h;this.dirty=true;this.identities[i].add(name);}
  if(id)this.identities[i].add(id);
 }
 observe(i,bag){
  if(!slotOk(i)||!bag||typeof bag!=='object')return;const now=this.now(),date=localDay(now);
  for(const coin of COINS){
   const value=bag[coin];if(!valid(value))continue;
   const key=[i,date,coin].join('|');let r=this.state.daily[key];
   if(!r||r.lastAt<(this.state.cutoff[i]||0))r=this.state.daily[key]={slot:i,date,coin,first:value,firstAt:now,last:value,lastAt:now,samples:0,intervals:0,increase:0,decrease:0,gaps:0};
   const prev=this.anchors[i][coin];r.last=value;r.lastAt=now;r.samples++;
   if(prev&&now>=prev.at){const diff=value-prev.value;r.intervals++;if(diff){if(diff>0)r.increase+=diff;else r.decrease-=diff;this.state.events.push({slot:i,coin,at:now,fromAt:prev.at,before:prev.value,after:value,delta:diff});if(this.state.events.length>MAX_EVENTS)this.state.events.splice(0,this.state.events.length-MAX_EVENTS);}}
   else r.gaps++;
   this.anchors[i][coin]={value,at:now};this.dirty=true;
  }
 }
 observeMessage(i,msg){
  if(!slotOk(i)||!msg)return;
  if(msg.t==='welcome')this.welcome(i,msg);
  if(msg.t!=='marketHistory'||!this.identities[i].size)return;
  // Histórico de vendas pode conter operações alheias. Somente identidade exata
  // da conta autenticada, identificador estável da venda e moeda explícita.
  const ids=this.identities[i],now=this.now(),cutoff=Math.max(periodStart(now,DAYS),this.state.cutoff[i]||0);
  for(const s of arr(msg.sales).slice(0,500)){
   const id=cleanName(s?.id),at=s?.at;
   if(!id||!valid(at)||at<cutoff||at>now)continue;
   const buy=ids.has(s.buyer),sell=ids.has(s.seller);if(buy===sell)continue;
   const key=i+'|'+hash(id),amounts={};
   for(const [coin,gross,net] of [['money','money','netMoney'],['gems','gems','netGems']]){
    const v=s[buy?gross:net];if(valid(v)&&v>0)amounts[coin]=v;
   }
   if(!Object.keys(amounts).length)continue;
   if(!this.state.deals[key]&&Object.keys(this.state.deals).length>=MAX_DEALS)continue;
   this.state.deals[key]={slot:i,at,side:buy?'buy':'sell',amounts,label:cleanName(s.name)||'Mercado'};this.dirty=true;
  }
 }
 prune(){
  const start=periodStart(this.now(),DAYS),day=localDay(start);
  for(const [k,r] of Object.entries(this.state.daily))if(!r||!slotOk(r.slot)||r.date<day||r.lastAt<(this.state.cutoff[r.slot]||0)){delete this.state.daily[k];this.dirty=true;}
  for(const [k,r] of Object.entries(this.state.deals))if(!r||!slotOk(r.slot)||r.at<Math.max(start,this.state.cutoff[r.slot]||0)){delete this.state.deals[k];this.dirty=true;}
  this.state.events=arr(this.state.events).filter(r=>r&&slotOk(r.slot)&&r.at>=Math.max(start,this.state.cutoff[r.slot]||0)).slice(-MAX_EVENTS);
 }
 flush(){if(!this.dirty||this.readFailed)return;this.prune();try{fs.mkdirSync(path.dirname(this.file),{recursive:true});fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.state));fs.renameSync(this.file+'.tmp',this.file);this.dirty=false;this.error=null;}catch{this.error='Não foi possível gravar o histórico financeiro.';}}
 query(opts={}){
  const coin=COINS.includes(opts.coin)?opts.coin:'money',days=[1,7,30,90].includes(+opts.days)?+opts.days:7,account=[1,2,3,4].includes(+opts.account)?+opts.account:null,now=this.now(),since=periodStart(now,days);
  this.prune();const db=this.dashboard.financeHistory(coin,since),bySlot=db.filter(a=>!account||a.account===account);
  const accounts=bySlot.map(a=>{
   const i=a.account-1,cutoff=this.state.cutoff[i]||0,points=a.points.filter(p=>p.at>=Math.max(cutoff,since)),byDay=new Map();
   for(const p of points){const date=localDay(p.at),r=byDay.get(date)||{date,first:p.value,firstAt:p.at,last:p.value,lastAt:p.at,samples:0};r.last=p.value;r.lastAt=p.at;r.samples++;byDay.set(date,r);}
   for(const r of Object.values(this.state.daily))if(r.slot===i&&r.coin===coin&&r.lastAt>=Math.max(since,cutoff)){
    const b=byDay.get(r.date);let first=r.first,firstAt=r.firstAt,last=r.last,lastAt=r.lastAt;
    if(b&&b.firstAt<firstAt){first=b.first;firstAt=b.firstAt;}if(b&&b.lastAt>lastAt){last=b.last;lastAt=b.lastAt;}
    byDay.set(r.date,{...r,first,firstAt,last,lastAt,samples:Math.max(r.samples,b?.samples||0)});
   }
   const daily=[...byDay.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({...r,delta:r.samples>=2?r.last-r.first:null,increase:r.intervals?r.increase:null,decrease:r.intervals?r.decrease:null}));
   const first=daily[0],last=daily.at(-1),samples=daily.reduce((s,r)=>s+r.samples,0);
   const deals=Object.values(this.state.deals).filter(r=>r.slot===i&&r.at>=since&&r.amounts[coin]>0);
   const market={income:sum(deals.filter(r=>r.side==='sell').map(r=>r.amounts[coin])),expense:sum(deals.filter(r=>r.side==='buy').map(r=>r.amounts[coin])),count:deals.length};
   return {account:a.account,name:a.name,connected:a.connected,latest:a.latest?.at>=cutoff?a.latest:null,delta:samples>=2?last.last-first.first:null,samples,firstAt:first?.firstAt??null,lastAt:last?.lastAt??null,increase:sum(daily.map(r=>r.increase)),decrease:sum(daily.map(r=>r.decrease)),gaps:daily.reduce((s,r)=>s+(r.gaps||0),0),daily,market};
  });
  const selected=new Set(accounts.map(a=>a.account-1));
  const movements=this.state.events.filter(r=>selected.has(r.slot)&&r.coin===coin&&r.at>=since).slice(-200).reverse().map(r=>({...r,account:r.slot+1}));
  const market=Object.values(this.state.deals).filter(r=>selected.has(r.slot)&&r.at>=since&&r.amounts[coin]>0).sort((a,b)=>b.at-a.at).slice(0,200).map(r=>({account:r.slot+1,at:r.at,side:r.side,amount:r.amounts[coin],label:r.label}));
  const summary={balance:sum(accounts.map(a=>a.latest?.value)),delta:sum(accounts.map(a=>a.delta)),increase:sum(accounts.map(a=>a.increase)),decrease:sum(accounts.map(a=>a.decrease)),balanceCoverage:accounts.filter(a=>a.latest).length,deltaCoverage:accounts.filter(a=>a.delta!==null).length,flowCoverage:accounts.filter(a=>a.increase!==null).length,marketIncome:sum(accounts.map(a=>a.market.income)),marketExpense:sum(accounts.map(a=>a.market.expense)),marketCount:accounts.reduce((s,a)=>s+a.market.count,0)};
  return {version:1,coin,days,since,generatedAt:now,trackingSince:this.state.createdAt,accounts,summary,movements,market,retentionDays:DAYS,error:this.error||this.dashboard.error||null};
 }
 stop(){clearInterval(this.timer);this.flush();}
}
module.exports={Finance};
