'use strict';
const http=require('node:http'),crypto=require('node:crypto');
const MAX_TYPES=120,MAX_SAMPLES=4;
const RESOURCES=['accounts','pokemon','inventory','market','hunts','economy','events','messages','marketintel','dashboard'];
const number=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const str=x=>typeof x==='string'?x.slice(0,160):null;
const enumStr=x=>typeof x==='string'&&/^[a-z0-9_-]{1,80}$/i.test(x)?x:null;
const arr=x=>Array.isArray(x)?x:[];
const safeKey=k=>/^[A-Za-z_][A-Za-z0-9_-]{0,39}$/.test(k)&&!/(password|passwd|senha|token|secret|cookie|auth|session|email|credential|refresh|bearer|jwt|private|api.?key|login|chat|message|phone|address|device|fingerprint)/i.test(k)&&!/[a-f0-9]{16,}/i.test(k);
function shape(x,depth=0,budget={left:160}){
 if(--budget.left<0)return "truncated";
 if(x===null)return 'null';if(typeof x!=='object')return typeof x;
 if(depth>=3)return Array.isArray(x)?'array':'object';
 if(Array.isArray(x))return {array:x.length?shape(x[0],depth+1,budget):'empty'};
 const keys=Object.keys(x).slice(0,80).filter(safeKey).sort().slice(0,24);
 return Object.fromEntries(keys.map(k=>[k,shape(x[k],depth+1,budget)]));
}
const knownType=t=>typeof t==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(t)&&safeKey(t)?t:'outros';
function mon(m){return {dex:number(m?.dex),level:number(m?.lv),shiny:!!m?.shiny,form:enumStr(m?.form)??number(m?.form),nature:number(m?.nature),ivs:Array.isArray(m?.ivs)?m.ivs.slice(0,6).map(number):null,moves:Array.isArray(m?.moves)?m.moves.slice(0,4).map(number):null};}
function bag(b){if(!b)return null;return {observedAt:number(b.at),money:number(b.money),gems:number(b.gems),diamonds:number(b.diamonds),items:b.items&&typeof b.items==='object'?Object.fromEntries(Object.entries(b.items).filter(([k,v])=>enumStr(k)&&number(v)!==null).slice(0,600)):null};}
function hunt(h){return h?{id:enumStr(h.id),name:str(h.name),durationMs:number(h.ms),xp:number(h.exp),xpPerHour:number(h.xph),observedAt:number(h.at)}:null;}
function session(s){return {start:number(s.start??s.t),hunt:str(s.hunt),pokemon:str(s.mon),minutes:number(s.minutes),kills:number(s.kills),xpTrainer:number(s.xpTrainer),xpPokemon:number(s.xpMon),caught:number(s.caught),shinySeen:number(s.shinySeen),auto:!!s.auto};}
function listing(l){return {kind:l.kind==='mon'?'mon':'item',dex:number(l.dex),item:enumStr(l.item),quantity:number(l.n),level:number(l.lv),shiny:!!l.shiny,form:enumStr(l.form)??number(l.form),nature:number(l.nature),iv:number(l.iv),ivs:Array.isArray(l.ivs)?l.ivs.slice(0,6).map(number):null,price:number(l.price),gems:number(l.gems),seenAt:number(l.seenAt),expires:number(l.expires),account:Number.isInteger(l.account)?l.account+1:null};}
class DataCenter{
 constructor({store,accounts,market,events,marketIntel=()=>null,dashboard=()=>null,version='0.1.25',now=Date.now}){this.store=store;this.accounts=accounts;this.market=market;this.events=events;this.marketIntel=marketIntel;this.dashboard=dashboard;this.version=version;this.now=now;this.started=now();this.rows=new Map();this.enabled=true;this.api=null;this.token=null;this.dirty=false;
  const old=store.get().dataCenter||{};this.enabled=old.enabled!==false;
  for(const r of arr(old.messages).slice(0,MAX_TYPES))if(r&&knownType(r.type)===r.type){this.rows.set(r.type,{type:r.type,count:number(r.count)||0,firstAt:number(r.firstAt),lastAt:number(r.lastAt),accounts:[0,1,2,3].map(i=>number(r.accounts?.[i])||0),samples:arr(r.samples).slice(0,MAX_SAMPLES),sampleAt:0});}
  this.sessionCount=0;this.overflow=0;
  this.timer=setInterval(()=>this.flush(),30000);this.timer.unref?.();
 }
 observe(slot,msg){
  if(!this.enabled||!Number.isInteger(slot)||slot<0||slot>3||!msg||typeof msg!=='object')return;
  const t=knownType(msg.t),at=this.now();this.sessionCount++;
  let r=this.rows.get(t);
  if(!r){if(this.rows.size>=MAX_TYPES){this.overflow++;return;}r={type:t,count:0,firstAt:at,lastAt:at,accounts:[0,0,0,0],samples:[],sampleAt:0};this.rows.set(t,r);}
  r.count++;r.accounts[slot]++;r.lastAt=at;this.dirty=true;
  if(!r.samples.length||at-r.sampleAt>=60000){r.sampleAt=at;const s=shape(msg);if(!r.samples.some(x=>JSON.stringify(x)===JSON.stringify(s))){if(r.samples.length===MAX_SAMPLES)r.samples.shift();r.samples.push(s);}}
 }
 messages(account){return [...this.rows.values()].filter(r=>!account||r.accounts[account-1]>0).map(({sampleAt,...r})=>r).sort((a,b)=>b.lastAt-a.lastAt);}
 flush(){if(!this.dirty)return;this.store.set('dataCenter',{enabled:this.enabled,messages:this.messages()});this.dirty=false;}
 setCapture(on){this.enabled=on===true;this.dirty=true;this.flush();return this.status();}
 clear(){this.rows.clear();this.sessionCount=0;this.overflow=0;this.dirty=true;this.flush();return this.status();}
 status(){return {version:this.version,capture:this.enabled,sessionCount:this.sessionCount,types:this.rows.size,total:[...this.rows.values()].reduce((s,r)=>s+r.count,0),overflow:this.overflow,api:{running:!!this.api&&!!this.api.listening,url:this.api?.listening?'http://127.0.0.1:'+this.api.address().port+'/api/v1':null},startedAt:this.started};}
 data(resource,account=null){
  if(!RESOURCES.includes(resource))throw Error('Recurso desconhecido.');
  if(account!==null&&(!Number.isInteger(account)||account<1||account>4))throw Error('Conta deve ser 1–4.');
  if(resource==='dashboard')return this.dashboard(account);
  if(resource==='marketintel'){const q=this.marketIntel();if(!q)return null;const rows=q.rows.filter(r=>account===null||r.account===account);return {scope:'cache observado e histórico compartilhado',returned:rows.length,globalActive:q.active,globalOpportunities:q.opportunities,opportunitiesInReturned:rows.filter(r=>r.discount!==null&&r.discount>=q.filters.discount).length,rows,status:{records:q.status.records,retention:q.status.retention}};}
  if(resource==='messages')return this.messages(account);
  const d=this.store.get();const ac=this.accounts();const slots=[0,1,2,3].filter(i=>account===null||i===account-1);
  if(resource==='market')return arr(this.market()).filter(l=>account===null||l.account===account-1).slice(0,3000).map(listing);
  if(resource==='events'){const e=this.events()||{};return {scope:account?'global + conta selecionada':'global + contas',skew:number(e.skew),observed:projectEvents(e,account)};}
  return slots.map(i=>{const a=ac[i]||{},team=a.team??d.teams?.[i]?.team,box=a.box??d.teams?.[i]?.box,b=bag(d.bags?.[i]),xp=arr(d.xpLog?.[i]),last=xp.at(-1),base={account:i+1,name:str(d.accounts?.[i]?.name)||'Conta '+(i+1)};
   if(resource==='accounts')return {...base,status:str(a.status)||'parado',loaded:!!a.loaded,connected:!!a.ws,level:number(a.trainer?.lv)??number(last?.[1]),xp:number(a.trainer?.xp)??number(last?.[2]),xpObservedAt:number(last?.[0]),teamSize:Array.isArray(team)?team.length:null,boxSize:Array.isArray(box)?box.length:null,hunt:hunt(a.hunt),lastFrameAgoMs:number(a.lastFrameAgo),inventoryObservedAt:b?.observedAt??null};
   if(resource==='pokemon')return {...base,observedAt:number(d.teams?.[i]?.at),team:Array.isArray(team)?team.slice(0,6).map(mon):null,box:Array.isArray(box)?box.slice(0,10000).map(mon):null};
   if(resource==='inventory')return {...base,inventory:b};
   if(resource==='economy')return {...base,observedAt:b?.observedAt??null,money:b?.money??null,gems:b?.gems??null,diamonds:b?.diamonds??null};
   return {...base,current:hunt(a.hunt),sessions:arr(d.sessions?.[i]).slice(-1000).map(session),xpHistory:xp.slice(-5000).map(p=>({at:number(p?.[0]),level:number(p?.[1]),xp:number(p?.[2])})),captures:arr(d.catches?.[i]).slice(-500).map(c=>({at:number(c.t),kind:enumStr(c.kind),dex:number(c.dex),level:number(c.lv),shiny:!!c.shiny,hunt:str(c.hunt),iv:number(c.iv)}))};
  });
 }
 snapshot(){return {status:this.status(),accounts:this.data('accounts'),economy:this.data('economy'),marketCount:this.market().length,messages:this.messages()};}
 async startApi(){if(this.api?.listening)return this.status();if(this.api)throw Error('API inicializando.');
  this.token=crypto.randomBytes(32).toString('hex');const server=http.createServer((req,res)=>this.request(req,res));this.api=server;this.rate={at:this.now(),n:0};
  server.requestTimeout=5000;server.headersTimeout=5000;server.keepAliveTimeout=1000;server.maxConnections=20;
  try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});}
  catch(e){this.api=null;this.token=null;throw e;}
  return this.status();
 }
 stopApi(){const s=this.api;this.api=null;this.token=null;if(s){s.close();s.closeAllConnections?.();}return this.status();}
 key(){if(!this.api?.listening||!this.token)throw Error('Ative a API primeiro.');return this.token;}
 request(req,res){
  const reply=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));};
  if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!=='127.0.0.1:'+this.api?.address()?.port||req.headers.origin||req.headers['sec-fetch-site'])return reply(403,{error:'Somente cliente local autorizado.'});
  if(req.method!=='GET')return reply(405,{error:'Somente GET.'});
  const auth=req.headers.authorization||'',expected='Bearer '+this.token;
  if(typeof auth!=='string'||Buffer.byteLength(auth)!==Buffer.byteLength(expected)||!crypto.timingSafeEqual(Buffer.from(auth),Buffer.from(expected)))return reply(401,{error:'Token inválido.'});
  if(this.now()-this.rate.at>=1000)this.rate={at:this.now(),n:0};if(++this.rate.n>20)return reply(429,{error:'Limite de 20 consultas por segundo.'});
  try{const u=new URL(req.url,'http://127.0.0.1');const m=u.pathname.match(/^\/api\/v1\/([a-z]+)$/);if(!m||!RESOURCES.includes(m[1]))return reply(404,{error:'Recurso inexistente.',resources:RESOURCES});
   const raw=u.searchParams.get('account');if(raw!==null&&!/^[1-4]$/.test(raw))return reply(400,{error:'account deve ser de 1 a 4.'});
   if([...u.searchParams.keys()].some(k=>k!=='account'))return reply(400,{error:'Parâmetro não suportado.'});
   return reply(200,{version:1,generatedAt:this.now(),resource:m[1],data:this.data(m[1],raw===null?null:+raw)});
  }catch{return reply(500,{error:'Não foi possível ler os dados.'});}
 }
 stop(){clearInterval(this.timer);this.stopApi();this.flush();}
}
// Only allow event facts explicitly known to be game event summaries, not raw messages.
function projectEvents(e,account){const out={};
 if(e.raid)out.raid={at:number(e.raid.at),phase:enumStr(e.raid.phase),dex:number(e.raid.dex),extra:!!e.raid.extra,free:!!e.raid.free};
 if(e.war)out.war={enabled:!!e.war.enabled,phase:enumStr(e.war.phase),startedAt:number(e.war.startedAt),endAt:number(e.war.endAt),nextAt:number(e.war.nextAt)};
 if(Array.isArray(e.buffs))out.buffs=e.buffs.slice(0,20).map(b=>({kind:enumStr(b.kind),pct:number(b.pct),from:number(b.from),until:number(b.until)}));
 if(e.guilds)out.guilds=[0,1,2,3].filter(i=>account===null||i===account-1).filter(i=>Object.hasOwn(e.guilds,i)).map(i=>{const g=e.guilds[i];return {account:i+1,raid:g?{at:number(g.at),done:!!g.done,locked:!!g.locked,live:enumStr(g.live)}:null};});
 return out;}

module.exports={DataCenter,shape,RESOURCES};
