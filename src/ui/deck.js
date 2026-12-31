'use strict';
(() => {
 const q=id=>document.getElementById(id);
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 let current='contas',selected=null,lives=null,exts=[],frame=0;
 const call=async(name,p={})=>{try{const r=await sky.deck(name,p);if(!r.ok)throw Error(r.error);return r.data;}catch(e){toast(e.message);return null;}};
 const button=(text,fn,cls='ghost sm')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
 const stateAction=async(name,p)=>{const x=await call(name,p);if(x){lives=x;renderLives();return true;}return false;};
 const extAction=async(name,p)=>{const x=await call(name,p);if(Array.isArray(x)){exts=x;renderExtensions();}};
 const selectedChannel=()=>lives?.channels.find(c=>c.id===selected);
 function report(){cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const c=selectedChannel(),p=q('deckLivePlayer'),r=p.getBoundingClientRect();const host=q('main').getBoundingClientRect();const rect=current==='lives'&&c&&lives?.enabled&&r.width>30&&r.height>30&&r.top>=host.top&&r.bottom<=host.bottom&&r.left>=host.left&&r.right<=host.right?{x:r.left,y:r.top,w:r.width,h:r.height}:null;sky.deck('lives-layout',{id:selected,rect}).catch(()=>{});});}
 function renderLives(){if(!lives)return;
  q('deckLiveStart').textContent=lives.enabled?'Pausar fila':'Iniciar fila';q('deckLiveLimit').value=lives.limit;q('deckLiveCheck').value=lives.checkMin;q('deckBonusTw').checked=lives.autoBonusTwitch;q('deckBonusKick').checked=lives.autoBonusKick;
  const filtered=lives.channels.filter(c=>c.slotId===q('deckLiveSlot').value);
  if(!filtered.some(c=>c.id===selected))selected=filtered[0]?.id||null;
  const list=q('deckLiveList');list.replaceChildren();if(!filtered.length)list.append(el('div','deck-empty','Nenhum canal cadastrado nesta conta.'));
  for(const c of filtered){
   const item=el('div','deck-item'+(selected===c.id?' selected':'')),title=el('div','deck-item-title');
   title.append(button((c.platform==='twitch'?'Twitch':'Kick')+' · '+c.channel,()=>{selected=c.id;renderLives();}),el('span','deck-state',c.status));item.append(title);
   const r=c.rewards||{};item.append(el('p','','Pontos: '+(r.balance==null?'—':r.balance.toLocaleString('pt-BR'))+' · Bônus confirmados: '+(r.bonuses||0)));
   if(r.status)item.append(el('p','',r.status));if(c.retryAt>Date.now())item.append(el('p','','Próxima tentativa: '+new Date(c.retryAt).toLocaleTimeString('pt-BR')));
   const actions=el('div','deck-actions');for(const [tag,op] of [['↑','up'],['↓','down'],[c.on?'Desligar':'Ligar','toggle'],[c.mute?'Som off':'Som on','mute'],['Conferir','check'],['Remover','remove']])actions.append(button(tag,()=>{if(op==='remove'&&!confirm('Remover '+c.channel+'?'))return;stateAction('lives-action',{id:c.id,op});}));item.append(actions);list.append(item);
  }
  const c=selectedChannel();q('deckLiveTitle').textContent=c?c.channel+' · '+c.status:'Selecione um canal';const rule=c?.rewards?.rule,armed=rule&&['waiting','open','select','confirm','verify'].includes(rule.phase);
  const switchId=c?.id||'';if(q('deckRewardName').dataset.channel!==switchId){q('deckRewardName').dataset.channel=switchId;q('deckRewardName').value=rule?.name||'';q('deckRewardCost').value=rule?.cost||1000;q('deckRewardLimit').value=rule?.limit||1;q('deckRewardInterval').value=rule?.interval||60;}
  q('deckRewardStatus').textContent=c?.platform==='twitch'?(c.rewards?.status||'Regra ainda não autorizada')+(rule?' · '+rule.done+'/'+rule.limit+' concluídos':''):'Resgates de pontos disponíveis experimentalmente apenas na Twitch.';
  q('deckRewardArm').disabled=!c||c.platform!=='twitch'||!!armed;q('deckRewardOff').disabled=!armed;report();
 }
 function renderExtensions(){const slot=Number(q('deckExtSlot').value),list=q('deckExtList');list.replaceChildren();if(!exts.length)list.append(el('div','deck-empty','Nenhuma extensão instalada.'));
 for(const e of exts){const item=el('div','deck-item'),active=e.slots.includes(slot),title=el('div','deck-item-title');const rt=e.runtime?.find(x=>x.slot===slot),labels={disabled:'Desativada',closed:'Ativada · conta fechada',reloading:'Recarregando conta…',loaded:'Carregada na sessão',pending:'Aguardando carregamento',error:'Falha ao carregar'};title.append(el('strong','',e.name),el('span','deck-state',labels[rt?.status]||'Aguardando'));item.append(title,el('p','',e.inputApi?'Input API v1 · autorização por sessão':'Extensão Chromium local'),el('p','deck-perms','Permissões: '+(e.permissions||[]).join(', ')));if(rt?.error)item.append(el('p','deck-error',rt.error));const a=el('div','deck-actions');a.append(button(active?'Desativar nesta conta':'Ativar nesta conta',()=>extAction('extensions-toggle',{id:e.id,slot,on:!active})));if(e.popup)a.append(button('Abrir painel',()=>call('extensions-popup',{id:e.id,slot})));a.append(button('Remover',()=>{if(confirm('Remover extensão de todas as contas?'))extAction('extensions-remove',{id:e.id});}));item.append(a);list.append(item);}}
 q('deckLiveStart').onclick=()=>stateAction('lives-config',{enabled:!lives?.enabled});
 q('deckLiveSlot').onchange=()=>{selected=null;renderLives();};
 q('deckLiveAdd').onclick=async()=>{const channel=q('deckLiveChannel').value.trim();if(!channel)return;if(await stateAction('lives-add',{slotId:q('deckLiveSlot').value,platform:q('deckLivePlatform').value,channel}))q('deckLiveChannel').value='';};
 q('deckLiveLogin').onclick=()=>call('lives-login',{slotId:q('deckLiveSlot').value,platform:q('deckLivePlatform').value});
 q('deckLiveLimit').onchange=e=>stateAction('lives-config',{limit:Number(e.target.value)});
 q('deckLiveCheck').onchange=e=>stateAction('lives-config',{checkMin:Number(e.target.value)});
 q('deckBonusTw').onchange=e=>stateAction('lives-config',{autoBonusTwitch:e.target.checked});
 q('deckBonusKick').onchange=e=>stateAction('lives-config',{autoBonusKick:e.target.checked});
 q('deckRewardArm').onclick=()=>{const c=selectedChannel();if(c)stateAction('lives-reward',{id:c.id,name:q('deckRewardName').value,cost:Number(q('deckRewardCost').value),limit:Number(q('deckRewardLimit').value),interval:Number(q('deckRewardInterval').value),on:true});};
 q('deckRewardOff').onclick=()=>{const c=selectedChannel();if(c)stateAction('lives-reward',{id:c.id,on:false});};
 q('deckExtSlot').onchange=renderExtensions;q('deckExtInstall').onclick=()=>extAction('extensions-install',{slot:Number(q('deckExtSlot').value)});q('deckExtRefresh').onclick=()=>extAction('extensions-get',{});q('deckExtReload').onclick=()=>{if(confirm('Recarregar somente esta conta? A conexão do jogo será reiniciada.'))extAction('extensions-reload',{slot:Number(q('deckExtSlot').value)});};
 sky.onDeckLives(x=>{lives=x;if(current==='lives')renderLives();});sky.onDeckExtensions(x=>{exts=x;if(current==='extensoes')renderExtensions();});
 window.addEventListener('resize',report);q('main').addEventListener('scroll',report,{passive:true});q('tab-lives').addEventListener('scroll',report,{passive:true});new ResizeObserver(report).observe(q('deckLivePlayer'));
 window.DeckUI={tab(t){current=t;if(t==='lives')stateAction('lives-get',{});else if(t==='extensoes')extAction('extensions-get',{});report();}};
})();
