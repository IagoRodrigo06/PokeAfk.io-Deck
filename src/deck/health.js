'use strict';
// Observador passivo. Não inicia, para, sincroniza nem recarrega contas ou lives.
const MIN=60000,KEEP=14*86400000,TICK=15000,MAX_HISTORY=400;
const DEFAULT={notify:true,silenceMin:3,huntMin:10,xpMin:15};
const validSlot=i=>Number.isInteger(i)&&i>=0&&i<4;
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const text=(v,max=160)=>typeof v==='string'?v.slice(0,max):'';
const fresh=(at,now,limit)=>num(at)&&at<=now&&now-at<=limit;
function cleanConfig(raw={}){const c={...DEFAULT};if(raw?.notify===false)c.notify=false;for(const k of ['silenceMin','huntMin','xpMin'])if(Number.isInteger(raw?.[k])&&raw[k]>=2&&raw[k]<=120)c[k]=raw[k];return c;}
const severity={critical:0,warning:1,ok:2,idle:3};
function slot(){return {hunt:null,trainer:null,phase:null,phaseAt:null,restarts:null};}
function issue(scope,id,code,level,title,detail){return {key:scope+':'+id+':'+code,scope,id,code,level,title,detail};}
class HealthMonitor{
 constructor({store,accounts,lives,performance,routeName=id=>id,now=Date.now}){
  Object.assign(this,{store,accounts,lives,performance,routeName,now});this.config=cleanConfig(store.get().healthConfig);
  this.slots=Array.from({length:4},slot);this.active=new Map();this.lastTick=null;this.lastGap=null;this.last=null;this.pending=new Map();this.lastNotice=null;
  this.history=(Array.isArray(store.get().healthHistory)?store.get().healthHistory:[]).filter(e=>e&&num(e.at)&&e.at>=now()-KEEP&&e.at<=now()).slice(0,MAX_HISTORY);
 }
 save(){this.store.set('healthHistory',this.history);}
 record(e){this.history.unshift(e);this.history=this.history.filter(x=>x.at>=this.now()-KEEP).slice(0,MAX_HISTORY);this.save();}
 gap(i){if(validSlot(i)){this.slots[i].hunt=null;this.slots[i].trainer=null;}}
 configure(p){this.config=cleanConfig({...this.config,...p});this.store.set('healthConfig',this.config);return this.query();}
 observe(i,msg){
  if(!validSlot(i)||!msg)return;const r=this.slots[i],now=this.now();
  if(msg.t==='welcome')this.gap(i);
  if(msg.t==='analyzer'){
   const s=msg.s;if(!s||typeof s.where!=='string'||!s.where||!num(s.start)||s.start===0||!num(s.ms)||!num(s.kills)||!num(s.exp))return;
   const old=r.hunt,key=s.where+'|'+s.start;
   if(!old||old.key!==key||now<old.at||s.ms<old.ms||s.kills<old.kills||s.exp<old.exp){r.hunt={key,where:s.where,at:now,ms:s.ms,kills:s.kills,exp:s.exp,lastProgress:null,lastTimer:now,unchanged:0,staleSince:null};r.trainer=null;return;}
   const advanced=s.kills>old.kills||s.exp>old.exp;
   if(advanced){old.lastProgress=now;old.unchanged=0;old.staleSince=null;}else if(old.lastProgress!==null){old.unchanged++;if(old.staleSince===null)old.staleSince=now;}
   if(s.ms>old.ms)old.lastTimer=now;
   Object.assign(old,{at:now,ms:s.ms,kills:s.kills,exp:s.exp});return;
  }
  if(msg.t==='welcome'||msg.t==='me'){
   const tr=msg.me?.trainer,lv=tr?.lv,xp=num(tr?.xp)?tr.xp:tr?.exp;if(!Number.isInteger(lv)||lv<1||!num(xp))return;
   const old=r.trainer;if(!old||now<old.at||lv<old.lv||(lv===old.lv&&xp<old.xp)){r.trainer={lv,xp,at:now,since:now,samples:1,lastProgress:null};return;}
   if(lv>old.lv||xp>old.xp){old.lastProgress=now;old.since=now;old.samples=1;}else old.samples++;
   Object.assign(old,{lv,xp,at:now});
  }
 }
 account(a,i,now){
  const r=this.slots[i],name=text(a?.name)||'Conta '+(i+1),loaded=!!a?.loaded,status=text(a?.status)||'parado',connected=loaded&&!!a?.ws&&!a.rendererGone&&!['caiu','travado','sem conexão'].includes(status);
  const phase=loaded?status+'|'+connected:'closed';if(r.phase!==phase){r.phase=phase;r.phaseAt=now;}
  const phaseAge=now-r.phaseAt,issues=[],add=(code,level,title,detail)=>issues.push(issue('account',i+1,code,level,title,detail));
  if(!loaded){this.gap(i);return {account:i+1,name,loaded:false,connected:false,status,level:'idle',label:'Fechada',issues,frameAt:null,hunt:null,trainer:null,restarts:a?.restarts||0,drawn:null,throttling:null};}
  const fatal=['caiu','travado','sem conexão'].includes(status)||a.rendererGone===true;
  if(fatal){add('renderer','critical',status==='travado'?'Página sem resposta':status==='sem conexão'?'Falha ao carregar':'Página do jogo caiu','O aplicativo registrou uma falha real da página. O watchdog existente continua responsável pela recuperação.');this.gap(i);}
  else if(!connected){
   this.gap(i);
   if(status==='reconectando'&&phaseAge>=30e3)add('disconnect','critical','Conexão encerrada','Todos os sockets conhecidos do jogo fecharam; reconexão ainda não confirmada.');
   else if(phaseAge>=3*MIN)add('no-connection','warning','Sem conexão confirmada','Pode estar na tela de login, carregando ou sem leitura da conexão.');
  }else{
   const last=a.lastFrameAt;if(num(last)&&now-last>=this.config.silenceMin*MIN)add('silent','warning','Sem mensagens recentes','Socket ainda considerado aberto. A ausência de mensagens não comprova desconexão.');
   if(a.throttling===true)add('throttling','warning','Limitação em segundo plano','O renderer informou limitação de timers em segundo plano; confira os ajustes.');
   const h=r.hunt,t=r.trainer;
   if(h&&h.lastProgress!==null){
    if(now-h.at>=Math.max(5,this.config.silenceMin)*MIN)add('hunt-silent','warning','Analisador sem atualização','A Hunt avançava antes, mas não há leituras recentes do analisador. Pode ter sido encerrada intencionalmente.');
    else if(h.unchanged>=2&&h.staleSince!==null&&now-h.lastProgress>=this.config.huntMin*MIN&&h.at-h.staleSince>=Math.max(0,this.config.huntMin*MIN-60000)){
     add('hunt-stall','warning','Hunt aparentemente parada','Leituras repetidas da mesma sessão sem aumento de abates ou XP. Pode ser pausa, rota difícil ou falta de progresso.');
    }
    if(t&&t.samples>=2&&fresh(t.at,now,2*MIN)&&fresh(h.lastProgress,now,2*MIN)&&t.at-t.since>=this.config.xpMin*MIN)add('xp-stall','warning','XP do treinador sem mudança','A Hunt ainda avança, mas o nível e XP enviados do treinador ficaram iguais. Pode ser limite de nível ou outra condição normal.');
   }
  }
  const h=r.hunt,t=r.trainer,level=issues.length?issues.map(x=>x.level).sort((a,b)=>severity[a]-severity[b])[0]:connected?'ok':'idle';
  return {account:i+1,name,loaded,connected,status,level,label:level==='critical'?'Falha confirmada':level==='warning'?'Atenção':level==='ok'?'Conectada':'Aguardando conexão',issues,frameAt:num(a.lastFrameAt)?a.lastFrameAt:null,hunt:h?{name:text(this.routeName(h.where))||h.where,at:h.at,lastProgress:h.lastProgress,ms:h.ms,kills:h.kills,exp:h.exp,observed:h.lastProgress!==null}:null,trainer:t?{lv:t.lv,xp:t.xp,at:t.at,lastProgress:t.lastProgress}:null,restarts:a.restarts||0,drawn:typeof a.drawn==='boolean'?a.drawn:null,throttling:typeof a.throttling==='boolean'?a.throttling:null};
 }
 live(c,now){
  const id=text(c.id,100),status=text(c.status),issues=[],add=(code,level,title,detail)=>issues.push(issue('live',id,code,level,title,detail));
  const paused=!c.on||['Desligada','Pausada'].includes(status);
  if(!paused){
   if(['Player caiu','Falha de conexão','Falha ao abrir','Player sem resposta'].includes(status))add('live-failure','critical','Falha na live',status+'. O gerenciador de lives mantém suas próprias tentativas de recuperação.');
   else if(c.running&&num(c.openedAt)&&now-c.openedAt>=2*MIN){
    if(!num(c.lastProbeAt)||now-c.lastProbeAt>2*MIN)add('live-probe','warning','Verificação da live atrasada','O player não respondeu recentemente à verificação local.');
    else if(status==='Ao vivo'&&num(c.lastAdvance)&&now-c.lastAdvance>=90e3)add('live-stall','warning','Vídeo sem avanço recente','O progresso do player deixou de avançar; a transmissão pode estar pausada.');
   }
   if(c.rewards?.rule?.phase==='blocked')add('reward-block','warning','Resgate de live bloqueado',text(c.rewards.status)||'Confira a recompensa na aba Lives. Não será rearmada por este monitor.');
  }
  const level=issues.length?issues.map(x=>x.level).sort((a,b)=>severity[a]-severity[b])[0]:!paused&&status==='Ao vivo'?'ok':'idle';
  return {id,channel:text(c.channel),platform:text(c.platform),slotId:text(c.slotId),status,level,issues,lastProbeAt:num(c.lastProbeAt)?c.lastProbeAt:null,lastAdvance:status==='Ao vivo'&&num(c.lastAdvance)?c.lastAdvance:null,retryAt:num(c.retryAt)&&c.retryAt>now?c.retryAt:null};
 }
 tick(){
  const now=this.now(),gap=this.lastTick===null?0:now-this.lastTick;
  if(gap>75000||gap<0){this.lastGap={at:now,ms:gap};for(let i=0;i<4;i++)this.gap(i);}
  this.lastTick=now;
  const p=this.performance()||{},source=this.accounts()||[],accounts=Array.from({length:4},(_,i)=>this.account(source[i],i,now)),lives=(this.lives()||[]).slice(0,100).map(c=>this.live(c,now));
  const global=[];if(this.lastGap&&now-this.lastGap.at<2*MIN)global.push(issue('global','deck','monitor-gap','warning','Monitor ficou sem executar','Intervalo de verificação interrompido. Pode ser suspensão do PC, mudança do relógio ou sobrecarga do processo; não prova falha das contas.'));
  const issues=[...global,...accounts.flatMap(a=>a.issues),...lives.flatMap(a=>a.issues)],next=new Map();
  for(const x of issues){const previous=this.active.get(x.key),subject=x.scope==='account'?accounts.find(a=>a.account===x.id)?.name:x.scope==='live'?lives.find(a=>a.id===x.id)?.channel:'Deck',entry={...x,subject:subject||'Deck',since:previous?.since??now};next.set(x.key,entry);
   if(!previous){this.record({at:now,action:'detectado',...entry});if(this.config.notify)this.pending.set(x.key,entry);}
   else if(previous.level!==entry.level){this.record({at:now,action:'alterado',...entry});if(this.config.notify)this.pending.set(x.key,entry);}
  }
  for(const [k,x] of this.active)if(!next.has(k)){this.pending.delete(k);this.record({at:now,action:'encerrado',...x});}
  this.active=next;if(!this.config.notify)this.pending.clear();
  const notices=[];if(this.pending.size&&(this.lastNotice===null||now-this.lastNotice>=2*MIN)){notices.push(...this.pending.values());this.pending.clear();this.lastNotice=now;}
  const summary={connected:accounts.filter(a=>a.connected).length,healthy:accounts.filter(a=>a.level==='ok').length,critical:issues.filter(x=>x.level==='critical').length,warning:issues.filter(x=>x.level==='warning').length,livePlaying:lives.filter(x=>x.status==='Ao vivo'&&x.level==='ok').length,liveTotal:lives.length};
  this.last={version:1,generatedAt:now,config:{...this.config},summary,accounts,lives,issues:[...next.values()],background:{hidden:!!p.hidden,mode:text(p.effective),hideRendering:!!p.config?.hideRendering,lastGap:this.lastGap,tickMs:TICK},history:this.history.slice(0,MAX_HISTORY)};
  return {snapshot:this.last,notices};
 }
 query(){if(!this.last)return {version:1,generatedAt:null,config:{...this.config},summary:null,accounts:[],lives:[],issues:[],history:this.history,background:null};return {...this.last,config:{...this.config}};}
}
module.exports={HealthMonitor,cleanConfig,TICK};
