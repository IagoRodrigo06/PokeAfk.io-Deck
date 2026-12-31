'use strict';
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),{randomUUID,createHash}=require('node:crypto');
const {MobileDelivery}=require('./ntfy');
const {evaluate}=require('./collection-intel');
const CATEGORIES={shiny:'Shiny capturado',seen:'Shiny encontrado',valuable:'Pokémon valioso',market:'Mercado',resource:'Recursos',event:'Eventos',egg:'Ovos',health:'Saúde',system:'Atualizações'};
const KEEP=30*86400000,MAX=500,QUEUE=100;
const trim=(v,n=500)=>typeof v==='string'?v.trim().slice(0,n):'';
const mentionOk=v=>typeof v==='string'&&/^\d{17,20}$/.test(v);
function config(raw={}){
 const categories={};for(const k of Object.keys(CATEGORIES))categories[k]={windows:raw?.categories?.[k]?.windows!==false,ntfy:typeof raw?.categories?.[k]?.ntfy==='boolean'?raw.categories[k].ntfy:!['seen','system'].includes(k),discord:typeof raw?.categories?.[k]?.discord==='boolean'?raw.categories[k].discord:!['seen','system'].includes(k)};
 return {ntfy:raw?.ntfy===true,discord:raw?.discord===true,categories,mention:mentionOk(raw?.mention)?raw.mention:'',iv:Number.isInteger(raw?.iv)&&raw.iv>=0&&raw.iv<=186?raw.iv:170,score:Number.isFinite(raw?.score)&&raw.score>=0&&raw.score<=100?raw.score:95};
}
function webhookUrl(raw){
 try{const u=new URL(String(raw).trim());if(u.protocol!=='https:'||u.hostname!=='discord.com'||u.port||u.username||u.password||u.search||u.hash||!/^\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[A-Za-z0-9_-]{20,200}$/.test(u.pathname))return null;return 'https://discord.com'+u.pathname.replace(/^\/api\/v\d+\//,'/api/');}catch{return null;}
}
function sendWebhook(url,payload){
 return new Promise(resolve=>{
  const safe=webhookUrl(url);if(!safe){resolve({status:400});return;}
  const data=Buffer.from(JSON.stringify(payload));let req;
  // No redirects, no logs or returned URL/token. Only the canonical Discord host.
  const timer=setTimeout(()=>{req?.destroy();resolve({status:0});},10000);
  const finish=r=>{clearTimeout(timer);resolve(r);};
  try{req=https.request(safe+'?wait=true',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':data.length,'User-Agent':'PokeAfk Deck'}},res=>{
   let buf='';res.on('data',c=>{if(buf.length<4096)buf+=c.toString().slice(0,4096-buf.length);});res.on('end',()=>{let retry=Number(res.headers['retry-after']);if(res.statusCode===429){try{const v=JSON.parse(buf).retry_after;if(Number.isFinite(v))retry=v;}catch{}}
    finish({status:res.statusCode||0,retryAfter:Number.isFinite(retry)?retry:null});});res.on('error',()=>finish({status:0}));
  });req.on('error',()=>finish({status:0}));req.end(data);}catch{finish({status:0});}
 });
}
class NotificationCenter{
 constructor({store,dir,cryptoStorage,windows=()=>false,onChange=()=>{},transport=sendWebhook,ntfyTransport,now=Date.now}){
  Object.assign(this,{store,cryptoStorage,windows,onChange,transport,now});this.file=path.join(dir,'discord-webhook.enc');this.cfg=config(store.get().notificationConfig);this.secret=null;this.secretError=null;this.queue=[];this.busy=false;this.next=0;this.closed=false;this.lastTest=0;this.status='Não configurado';
  this.rows=(Array.isArray(store.get().notificationHistory)?store.get().notificationHistory:[]).filter(r=>r&&Object.hasOwn(CATEGORIES,r.category)&&Number.isFinite(r.at)&&r.at>=now()-KEEP).slice(0,MAX);
  for(const r of this.rows){if(r.discord==='fila')r.discord='interrompido';if(r.ntfy==='fila')r.ntfy='interrompido';if(!r.ntfy)r.ntfy='desativado';}
  try{if(fs.existsSync(this.file)){if(!cryptoStorage.isEncryptionAvailable())throw Error();this.secret=webhookUrl(cryptoStorage.decryptString(fs.readFileSync(this.file)));if(!this.secret)throw Error();this.status='Webhook salvo';}}catch{this.secretError='Não foi possível ler o webhook protegido. Configure novamente.';}
  this.mobile=new MobileDelivery({dir,cryptoStorage,config:()=>this.cfg,disable:()=>{this.cfg.ntfy=false;this.store.set('notificationConfig',this.cfg);},changed:()=>this.changed(),now,transport:ntfyTransport});
  this.timer=setInterval(()=>void this.drain(),1500);this.timer.unref?.();
 }
 snapshot(){return {version:1,generatedAt:this.now(),config:config(this.cfg),categories:CATEGORIES,mobile:this.mobile.snapshot(),configured:!!this.secret,secretError:this.secretError,status:this.status,unread:this.rows.filter(r=>!r.read).length,queue:this.queue.length,rows:this.rows.map(r=>({...r}))};}
 changed(){this.rows=this.rows.filter(r=>r.at>=this.now()-KEEP).slice(0,MAX);this.store.set('notificationHistory',this.rows);this.onChange(this.rows.filter(r=>!r.read).length);}
 configure(p){const next=config({...this.cfg,...p,categories:{...this.cfg.categories,...p?.categories}});this.cfg=next;this.store.set('notificationConfig',next);
  if(!next.discord)this.cancelQueue();else for(const q of [...this.queue])if(!q.test&&!next.categories[q.row.category]?.discord){q.row.discord='desativado';this.queue=this.queue.filter(x=>x!==q);}
  this.mobile.reconcile();this.changed();return this.snapshot();}
 setNtfy(topic,token){this.mobile.set(topic,token);return this.snapshot();}
 generateNtfy(){this.mobile.generate();return this.snapshot();}
 removeNtfy(){this.mobile.remove();return this.snapshot();}
 testNtfy(){this.mobile.test();return this.snapshot();}
 setWebhook(raw){const url=webhookUrl(raw);if(!url)throw Error('Cole uma URL de webhook válida de discord.com, sem parâmetros adicionais.');
  if(this.cryptoStorage?.isEncryptionAvailable()!==true)throw Error('A proteção de credenciais do sistema não está disponível. O webhook não será salvo em texto aberto.');
  try{const tmp=this.file+'.tmp';fs.writeFileSync(tmp,this.cryptoStorage.encryptString(url),{mode:0o600});fs.renameSync(tmp,this.file);}catch{throw Error('Não foi possível salvar o webhook protegido.');}
  this.cancelQueue();this.secret=url;this.secretError=null;this.status='Webhook salvo';this.next=0;this.cfg.discord=false;this.store.set('notificationConfig',this.cfg);this.changed();return this.snapshot();}
 removeWebhook(){try{fs.rmSync(this.file,{force:true});}catch{throw Error('Não foi possível remover o webhook salvo.');}this.cancelQueue();this.secret=null;this.secretError=null;this.cfg.discord=false;this.store.set('notificationConfig',this.cfg);this.status='Não configurado';this.changed();return this.snapshot();}
 cancelQueue(){for(const q of this.queue)if(q.row)q.row.discord='desativado';this.queue=[];}
 publish(p){
  if(!Object.hasOwn(CATEGORIES,p.category))return null;const at=this.now(),key=trim(p.key,200),finger=key?createHash('sha256').update(p.category+'|'+key).digest('hex'):null;
  if(finger&&this.rows.some(r=>r.finger===finger&&at-r.at<(p.dedupeMs??KEEP)))return null;
  const r={id:randomUUID(),at,category:p.category,account:Number.isInteger(p.account)&&p.account>=0&&p.account<4?p.account+1:null,accountName:trim(p.accountName,100),title:trim(p.title,100)||CATEGORIES[p.category],text:trim(p.text,600),priority:['high','normal'].includes(p.priority)?p.priority:'normal',read:false,windows:'desativado',discord:'desativado',ntfy:'desativado',finger};
  if(!r.text)return null;this.rows.unshift(r);
  if(p.windowsAllowed!==false&&this.cfg.categories[p.category].windows){try{r.windows=this.windows(r)?'solicitado':'indisponível';}catch{r.windows='falhou';}}
  if(p.discordAllowed!==false&&this.cfg.discord&&this.cfg.categories[p.category].discord){if(!this.secret)r.discord='não configurado';else if(this.queue.length>=QUEUE)r.discord='fila cheia';else{r.discord='fila';this.queue.push({row:r,text:trim(p.discordText,600)||r.text,tries:0,at,secret:this.secret});}}
  if(p.ntfyAllowed!==false&&p.discordAllowed!==false)this.mobile.enqueue(r,trim(p.discordText,600)||r.text);
  this.changed();return r;
 }
 read(id){for(const r of this.rows)if(id===null||r.id===id)r.read=true;this.changed();return this.snapshot();}
 test(){
  if(!this.secret)throw Error('Configure o webhook antes do teste.');if(this.now()-this.lastTest<10000&&this.lastTest!==0)throw Error('Aguarde 10 segundos entre testes.');if(this.queue.length>=QUEUE)throw Error('Fila cheia.');this.lastTest=this.now();
  this.queue.push({test:true,text:'Teste de notificações do PokeAfk Deck. Se esta mensagem chegou, o webhook está funcionando.',at:this.now(),tries:0,secret:this.secret});this.status='Teste na fila';this.changed();void this.drain();return this.snapshot();
 }
 async drain(){
  if(this.closed||this.busy||this.now()<this.next||!this.queue.length)return;const q=this.queue.shift();
  if(q.secret!==this.secret||(!q.test&&(!this.cfg.discord||!this.cfg.categories[q.row.category]?.discord))){if(q.row)q.row.discord='desativado';this.changed();return;}
  if(this.now()-q.at>10*60000){if(q.row)q.row.discord='expirado';this.status='Mensagem expirada';this.changed();return;}
  this.busy=true;const user=this.cfg.mention,content=user?'<@'+user+'>':'',safeText=(q.text||'').replace(/https?:\/\/\S+/gi,'[link omitido]');
  const payload={username:'PokeAfk Deck',content:content||undefined,allowed_mentions:{parse:[],users:user?[user]:[]},embeds:[{title:q.test?'Teste de integração':q.row.title,description:safeText,color:q.row?.priority==='high'?0xeaa75d:0x60cfbb,footer:{text:q.row?.accountName||'PokeAfk Deck'},timestamp:new Date(q.at).toISOString()}]};
  let r;try{r=await this.transport(q.secret,payload);}catch{r={status:0};}
  const code=r?.status||0;this.busy=false;if(this.closed)return;
  if(q.secret!==this.secret){if(q.row)q.row.discord='destino alterado';this.changed();return;}
  if(code===429&&q.tries<3&&this.now()-q.at<10*60000){q.tries++;this.next=this.now()+Math.max(1500,Math.min(600000,(r.retryAfter||5)*1000));this.queue.unshift(q);this.status='Limite do Discord; aguardando';}
  else{this.next=this.now()+1500;const ok=code===200||code===204;if(q.row)q.row.discord=ok?'enviado':code===0?'sem confirmação':'falhou '+code;
   this.status=ok?(q.test?'Teste enviado':'Mensagem enviada'):code===0?'Sem confirmação de envio':code===401||code===403||code===404?'Webhook inválido ou sem acesso':'Discord retornou '+code;
   if([401,403,404].includes(code)){this.cfg.discord=false;this.store.set('notificationConfig',this.cfg);this.cancelQueue();}
  }this.changed();
 }
 stop(){this.mobile.stop();this.closed=true;clearInterval(this.timer);for(const q of this.queue)if(q.row)q.row.discord='interrompido';this.queue=[];this.changed();}
}
const uid=m=>typeof m?.uid==='string'&&m.uid.length&&m.uid.length<200?m.uid:Number.isSafeInteger(m?.uid)?String(m.uid):null;
class ValuableWatch{
 constructor({catalog,config,onValue}){Object.assign(this,{catalog,config,onValue});this.slots=Array.from({length:4},()=>({team:false,box:false,ready:false,seen:new Map()}));this.cat=null;this.species=new Map();}
 gap(i){if(this.slots[i])this.slots[i]={team:false,box:false,ready:false,seen:new Map()};}
 observe(i,msg,col){
  const s=this.slots[i];if(!s||!col||!msg)return;
  if(msg.t==='welcome')this.gap(i);
  const r=this.slots[i];if(col.partyReady===true||Array.isArray(msg.me?.party)||Array.isArray(msg.party))r.team=true;if(col.boxReady===true||Array.isArray(msg.me?.box)||Array.isArray(msg.box))r.box=true;
  if(!r.team||!r.box)return;
  const cat=this.catalog();if(cat!==this.cat){this.cat=cat;this.species=new Map((Array.isArray(cat?.species)?cat.species:[]).map(x=>[x.dex,x]));}
  const items=[...(col.party||[]),...(col.box||[])],baseline=!r.ready;r.ready=true;
  for(const m of items){const id=uid(m);if(id===null||!Number.isInteger(m.dex)||m.dex<1)continue;
   let mark=r.seen.get(id);if(!mark){if(r.seen.size>=30000)continue;mark={baseline,alerted:false};r.seen.set(id,mark);}
   if(mark.baseline||mark.alerted||mark.done)continue;const v=evaluate(m,this.species.get(m.dex),cat),c=this.config();
   if(v.shiny||v.total!==null&&v.total>=c.iv||v.score!==null&&v.score>=c.score){mark.alerted=true;this.onValue(i,v,createHash('sha256').update(id).digest('hex'));}else if(v.ivs&&v.score!==null)mark.done=true;
  }
 }
}
module.exports={NotificationCenter,ValuableWatch,webhookUrl,config,sendWebhook,CATEGORIES};
