'use strict';
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),{randomBytes}=require('node:crypto');
const TOPIC=/^[a-zA-Z0-9_-]{1,64}$/,TOKEN=/^[A-Za-z0-9_-]{1,200}$/;
function credentials(topic,token=''){
 if(typeof topic!=='string'||typeof token!=='string'||!TOPIC.test(topic)||token&&!TOKEN.test(token))throw Error('Tópico ou token ntfy inválido. Use apenas letras, números, hífen e sublinhado.');
 return {topic,token};
}
function sendNtfy(secret,payload){
 return new Promise(resolve=>{
  let s;try{s=credentials(secret.topic,secret.token);}catch{return resolve({status:400});}
  const body=Buffer.from(JSON.stringify({...payload,topic:s.topic}));let req;
  const timer=setTimeout(()=>{req?.destroy();resolve({status:0});},10000);
  const finish=r=>{clearTimeout(timer);resolve(r);};
  const headers={'Content-Type':'application/json','Content-Length':body.length,'User-Agent':'PokeAfk Deck'};
  if(s.token)headers.Authorization='Bearer '+s.token;
  try{req=https.request('https://ntfy.sh/',{method:'POST',headers},res=>{
   const raw=res.headers['retry-after'],num=Number(raw),date=Date.parse(raw);
   const retryAfter=raw===undefined?null:Number.isFinite(num)?num:Number.isFinite(date)?Math.max(0,(date-Date.now())/1000):null;
   res.resume();res.on('end',()=>finish({status:res.statusCode||0,retryAfter}));res.on('error',()=>finish({status:0}));
  });req.on('error',()=>finish({status:0}));req.end(body);}catch{finish({status:0});}
 });
}
class MobileDelivery{
 constructor({dir,cryptoStorage,config,disable,changed,now=Date.now,transport=sendNtfy}){
  Object.assign(this,{cryptoStorage,config,disable,changed,now,transport});this.file=path.join(dir,'ntfy-connection.enc');this.secret=null;this.error=null;this.status='Não configurado';this.queue=[];this.busy=false;this.closed=false;this.next=0;this.lastTest=null;
  try{if(fs.existsSync(this.file)){if(!cryptoStorage.isEncryptionAvailable())throw Error();const s=JSON.parse(cryptoStorage.decryptString(fs.readFileSync(this.file)));this.secret=credentials(s.topic,s.token);this.status='Conexão salva';}}catch{this.error='Não foi possível ler a conexão protegida. Configure novamente.';}
  this.timer=setInterval(()=>void this.drain(),1500);this.timer.unref?.();
 }
 snapshot(){return {configured:!!this.secret,authenticated:!!this.secret?.token,error:this.error,status:this.status,queue:this.queue.length};}
 set(topic,token=''){
  const s=credentials(topic,token);
  if(this.cryptoStorage?.isEncryptionAvailable()!==true)throw Error('Proteção de credenciais indisponível. A conexão não será salva em texto aberto.');
  try{const tmp=this.file+'.tmp';fs.writeFileSync(tmp,this.cryptoStorage.encryptString(JSON.stringify(s)),{mode:0o600});fs.renameSync(tmp,this.file);}catch{throw Error('Não foi possível salvar a conexão ntfy protegida.');}
  this.cancel();this.secret=s;this.error=null;this.status='Conexão salva. Envie um teste.';this.next=0;this.disable();this.changed();
 }
 generate(){this.set('pokeafk-'+randomBytes(20).toString('hex'));}
 topic(){if(!this.secret)throw Error('Configure o ntfy primeiro.');return this.secret.topic;}
 qr(){const QRCode=require('../vendor/QRCode'),level=require('../vendor/QRCode/QRErrorCorrectLevel');const qr=new QRCode(-1,level.M);qr.addData(this.topic());qr.make();return qr.modules;}
 remove(){try{fs.rmSync(this.file,{force:true});}catch{throw Error('Não foi possível remover a conexão.');}this.cancel();this.secret=null;this.error=null;this.status='Não configurado';this.disable();this.changed();}
 cancel(state='desativado'){for(const q of this.queue)if(q.row)q.row.ntfy=state;this.queue=[];}
 allowed(row){return this.config().ntfy&&this.config().categories[row.category]?.ntfy;}
 reconcile(){this.queue=this.queue.filter(q=>{if(q.test||this.allowed(q.row))return true;q.row.ntfy='desativado';return false;});}
 enqueue(row,text){if(!this.allowed(row))return;if(!this.secret){row.ntfy='não configurado';return;}if(this.queue.length>=100){row.ntfy='fila cheia';return;}row.ntfy='fila';this.queue.push({row,text,at:row.at,tries:0,secret:this.secret});}
 test(){if(!this.secret)throw Error('Configure o ntfy antes do teste.');if(this.lastTest!==null&&this.now()-this.lastTest<10000)throw Error('Aguarde 10 segundos entre testes.');if(this.queue.length>=100)throw Error('Fila cheia.');this.lastTest=this.now();this.queue.push({test:true,text:'Conexão com PokeAfk Deck funcionando! Este é um teste de notificação.',at:this.now(),tries:0,secret:this.secret});this.status='Teste na fila';this.changed();void this.drain();}
 async drain(){
  if(this.closed||this.busy||this.now()<this.next||!this.queue.length)return;
  const q=this.queue.shift();if(q.secret!==this.secret||(!q.test&&!this.allowed(q.row))){if(q.row)q.row.ntfy='desativado';this.changed();return;}
  if(this.now()-q.at>600000){if(q.row)q.row.ntfy='expirado';this.status='Mensagem expirada';this.changed();return;}
  this.busy=true;
  const clean=s=>String(s||'').replace(/https?:\/\/\S+/gi,'[link omitido]');
  const payload={title:q.test?'PokeAfk Deck · Teste':'PokeAfk Deck · '+clean(q.row.title),message:(q.row?.account?'Conta '+q.row.account+' · ':'')+clean(q.text),priority:q.test||q.row?.priority==='high'?4:3,tags:[q.test?'white_check_mark':({shiny:'sparkles',seen:'eyes',valuable:'gem',market:'moneybag',health:'warning',resource:'package',egg:'egg',event:'calendar',system:'information_source'}[q.row.category]||'bell')]};
  let r;try{r=await this.transport(q.secret,payload);}catch{r={status:0};}
  this.busy=false;if(this.closed)return;if(q.secret!==this.secret){if(q.row)q.row.ntfy='destino alterado';this.changed();return;}
  const code=r?.status||0;
  if(code===429&&q.tries<3&&this.now()-q.at<600000&&(q.test||this.allowed(q.row))){q.tries++;this.next=this.now()+Math.max(1500,Math.min(600000,(r.retryAfter||5)*1000));this.queue.unshift(q);this.status='Limite do ntfy; aguardando';}
  else{this.next=this.now()+1500;const ok=code>=200&&code<300;if(q.row)q.row.ntfy=ok?'enviado':code===0?'sem confirmação':'falhou '+code;this.status=ok?(q.test?'Teste aceito pelo ntfy':'Mensagem aceita pelo ntfy'):code===0?'Sem confirmação de envio':code===401||code===403?'Sem acesso ao tópico. Confira o token.':'ntfy retornou '+code;if([401,403].includes(code)){this.disable();this.reconcile();}}
  this.changed();
 }
 stop(){this.closed=true;clearInterval(this.timer);this.cancel('interrompido');this.changed();}
}
module.exports={MobileDelivery,sendNtfy,credentials};
