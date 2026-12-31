'use strict';
// Monitor passivo: apenas bolsas completas recebidas pelo cliente e ovos já lidos.
const {createHash}=require('node:crypto');
const HOUR=3600000,WINDOW=2*HOUR,FRESH=30*60000,MIN_SPAN=10*60000,BUCKET=5*60000;
const EGG_MS={mystery:48*HOUR,'old-incubator':48*HOUR,'egg-incubator':24*HOUR,'fast-incubator':12*HOUR};
const BASIC={'poke-ball':['Poké Ball','ball'],'great-ball':['Great Ball','ball'],'ultra-ball':['Ultra Ball','ball'],'net-ball':['Super Ball','ball'],'afk-ball':['AFK Ball','ball'],potion:['Poção','heal'],'super-potion':['Superpoção','heal'],'hyper-potion':['Hiperpoção','heal'],revive:['Reviver','heal'],'sacred-potion':['Poção Sagrada','heal'],'sacred-revive':['Reviver Sagrado','heal'],'mist-potion':['Poção da Névoa','heal']};
const DEFAULT={notify:true,ball:100,heal:20,berry:10,other:2,hours:2};
const validSlot=i=>Number.isInteger(i)&&i>=0&&i<4;
const keyOk=k=>typeof k==='string'&&/^[a-z0-9-]{1,40}$/.test(k)&&!['constructor','prototype'].includes(k);
const qty=v=>Number.isSafeInteger(v)&&v>=0;
const stamp=v=>Number.isFinite(v)&&v>0;
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function cleanStock(v){if(!obj(v))return null;const out=Object.create(null);for(const [k,n] of Object.entries(v).slice(0,600))if(keyOk(k)&&qty(n)&&n>0)out[k]=n;return out;}
function cleanConfig(p={}){const c={...DEFAULT};if(p.notify===false)c.notify=false;for(const k of ['ball','heal','berry','other'])if(qty(p[k])&&p[k]<=1000000)c[k]=p[k];if(typeof p.hours==='number'&&Number.isFinite(p.hours)&&p.hours>=0&&p.hours<=48)c.hours=p.hours;return c;}
function itemInfo(k,catalog){const v=catalog?.items?.[k]||BASIC[k],name=Array.isArray(v)&&typeof v[0]==='string'?v[0].slice(0,100):k.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 const cat=Array.isArray(v)&&typeof v[1]==='string'?v[1]:/-ball$/.test(k)?'ball':/-berry$/.test(k)?'berry':/potion|revive/.test(k)?'heal':'misc';return {name,category:cat};}
function eggInfo(e,now){
 if(!e)return null;const eggs=Array.isArray(e.eggs)?e.eggs:[],inc=eggs.filter(x=>x?.inc),times=[];
 for(const g of inc)if(stamp(g.incAt)&&EGG_MS[g.inc])times.push(g.incAt+EGG_MS[g.inc]);
 if(stamp(e.incubator?.at))times.push(e.incubator.at+EGG_MS.mystery);
 const mystery=stamp(e.incubator?.at)?1:0,ready=times.filter(t=>t<=now).length,next=times.filter(t=>t>now).sort((a,b)=>a-b)[0]??null;
 return {total:eggs.length+mystery,incubating:inc.length+mystery,waiting:eggs.length-inc.length,ready,next,unknown:inc.length+mystery-times.length,at:e.at??null};
}
function newSlot(){return {stock:null,at:null,start:null,seen:new Set(),drops:new Map(),lastDrop:new Map(),alerted:new Set(),lastNotice:null,eggs:null,live:false,eggLive:false,identity:null};}
class ResourceWatch{
 constructor({store,accounts,catalog=()=>null,now=Date.now}){
  this.store=store;this.accounts=accounts;this.catalog=catalog;this.now=now;this.config=cleanConfig(store.get().resourceWatchConfig);
  this.slots=Array.from({length:4},(_,i)=>{const s=newSlot(),old=store.get().resourceWatchCache?.[i];if(old){s.identity=typeof old.identity==='string'?old.identity:null;s.stock=cleanStock(old.items);s.at=stamp(old.at)?old.at:null;s.eggs=obj(old.eggs)?old.eggs:null;for(const k of Array.isArray(old.seen)?old.seen.slice(0,600):[])if(keyOk(k))s.seen.add(k);}
   else{const b=store.get().bags?.[i];s.stock=cleanStock(b?.items);s.eggs=store.get().eggs?.[i]||null;}
   for(const k of Object.keys(s.stock||{}))s.seen.add(k);return s;});
 }
 save(i){const s=this.slots[i],cache=this.store.get().resourceWatchCache||{};cache[i]={identity:s.identity,items:s.stock,at:s.at,seen:[...s.seen].slice(-600),eggs:s.eggs};this.store.set('resourceWatchCache',cache);}
 configure(p){this.config=cleanConfig({...this.config,...p});this.store.set('resourceWatchConfig',this.config);return this.query();}
 gap(i){if(!validSlot(i))return;const s=this.slots[i];s.live=false;s.eggLive=false;s.start=null;s.drops.clear();s.lastDrop.clear();}
 welcome(i,msg){if(!validSlot(i))return;this.gap(i);const own=Array.isArray(msg?.ents)&&msg.ents.find(e=>e?.id===msg.you),name=own?.n;if(typeof name==='string'&&name.trim()){const id=createHash('sha256').update(name).digest('hex');if(this.slots[i].identity&&this.slots[i].identity!==id)this.reset(i);this.slots[i].identity=id;this.save(i);}}
 reset(i){if(!validSlot(i))return;this.slots[i]=newSlot();this.save(i);}
 observe(i,items){
  if(!validSlot(i))return;const stock=cleanStock(items);if(!stock)return;
  const s=this.slots[i],now=this.now();
  if(!s.live||!s.at||now<s.at||now-s.at>FRESH){s.start=now;s.drops.clear();s.lastDrop.clear();}
  else{
   for(const [k,old] of Object.entries(s.stock||{})){
    const n=stock[k]||0;if(old<=n)continue;
    const b=Math.floor(now/BUCKET)*BUCKET,rows=s.drops.get(k)||[];
    if(rows.at(-1)?.at===b){rows.at(-1).n+=old-n;rows.at(-1).events++;}
    else rows.push({at:b,n:old-n,events:1});
    while(rows.length&&rows[0].at<now-WINDOW)rows.shift();
    s.drops.set(k,rows);s.lastDrop.set(k,now);
   }
  }
  for(const k of Object.keys(stock)){if(s.seen.size>=600&&!s.seen.has(k)){const old=[...s.seen].find(x=>!own(stock,x));if(old){s.seen.delete(old);s.drops.delete(old);s.lastDrop.delete(old);s.alerted.delete(old);}}if(s.seen.size<600)s.seen.add(k);}
  s.live=true;s.stock=stock;s.at=now;this.save(i);
 }
 observeEggs(i,e){if(!validSlot(i)||!obj(e))return;const s=this.slots[i];s.eggs={...(s.eggs||{}),...e,at:this.now()};s.eggLive=true;this.save(i);}
 row(s,k,now,fresh){
  const {name,category}=itemInfo(k,this.catalog()),quantity=s.stock===null?null:s.stock[k]||0;
  const rows=(s.drops.get(k)||[]).filter(r=>r.at>=now-WINDOW),start=Math.max(s.start??now,now-WINDOW),span=(s.at??now)-start,events=rows.reduce((n,r)=>n+r.events,0),decreased=rows.reduce((n,r)=>n+r.n,0);
  const rate=fresh&&now-(s.at??0)<=FRESH&&span>=MIN_SPAN&&events>=2&&now-(s.lastDrop.get(k)??0)<=FRESH?decreased/(span/HOUR):null;
  const hours=rate&&quantity!==null?quantity/rate:null;
  const group=['ball','heal','berry'].includes(category)?category:'other';
  // Itens raros/variados não alertam apenas por existirem em pouca quantidade.
  const monitored=s.live&&s.seen.has(k)&&(group==='ball'||group==='heal'||group==='berry'||decreased>0);
  const threshold=this.config[group],low=monitored&&quantity!==null&&((threshold>0&&quantity<=threshold)||(this.config.hours>0&&hours!==null&&hours<=this.config.hours));
  const level=!fresh?'stale':low?(quantity===0||hours!==null&&hours<=.5?'critical':'low'):'ok';
  return {key:k,name,category,quantity,rate,hours,threshold,monitored,level,decreased:fresh?decreased:null};
 }
 query(){
  const now=this.now(),accounts=this.accounts(),result=this.slots.map((s,i)=>{
   const a=accounts[i]||{},connected=!!a.loaded&&!!a.ws,has=s.stock!==null,fresh=connected&&s.live&&stamp(s.at)&&now>=s.at;
   const keys=new Set([...s.seen,...Object.keys(s.stock||{})]);
   const items=[...keys].map(k=>this.row(s,k,now,fresh)).sort((a,b)=>({critical:0,low:1,ok:2,stale:3}[a.level]-{critical:0,low:1,ok:2,stale:3}[b.level])||a.name.localeCompare(b.name));
   const totals=Object.fromEntries(['ball','heal','berry','other'].map(c=>[c,has?items.reduce((sum,r)=>sum+((c==='other'?!['ball','heal','berry'].includes(r.category):r.category===c)?r.quantity:0),0):null]));
   return {account:i+1,name:this.store.get().accounts?.[i]?.name||'Conta '+(i+1),connected,has,fresh,at:s.at,totals,items,eggs:eggInfo(s.eggs,now),eggFresh:connected&&s.eggLive,alerts:items.filter(r=>r.level==='low'||r.level==='critical').length};
  });
  return {version:1,generatedAt:now,config:{...this.config},accounts:result,alertCount:result.reduce((n,a)=>n+a.alerts,0)};
 }
 poll(){
  const q=this.query(),notices=[];for(const a of q.accounts){
   const s=this.slots[a.account-1];if(!a.fresh)continue;
   const low=a.items.filter(r=>r.level==='low'||r.level==='critical'),keys=new Set(low.map(r=>r.key));
   for(const k of s.alerted)if(!keys.has(k))s.alerted.delete(k);
   if(!this.config.notify||s.lastNotice!==null&&q.generatedAt-s.lastNotice<5*60000)continue;
   const fresh=low.filter(r=>!s.alerted.has(r.key));if(!fresh.length)continue;
   for(const r of fresh)s.alerted.add(r.key);s.lastNotice=q.generatedAt;
   notices.push({account:a.account,name:a.name,items:fresh.map(({name,quantity,hours})=>({name,quantity,hours}))});
  }return {count:q.alertCount,notices};
 }
}
module.exports={ResourceWatch,cleanConfig,eggInfo,EGG_MS};
