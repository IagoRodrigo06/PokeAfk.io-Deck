'use strict';
(()=>{
 const $=id=>document.getElementById(id),E=(tag,t,c)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(c)e.className=c;return e;};
 const colors=['#a89afb','#60cfbb','#f3b66a','#ed8fb6'],levels={critical:'Falha confirmada',warning:'Atenção',ok:'Normal',idle:'Em espera'},modes={maximum:'Máximo',balanced:'Equilibrado',economy:'Econômico'};
 const fmt=v=>Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—',stamp=v=>Number.isFinite(v)?new Date(v).toLocaleString('pt-BR'):'—';
 let data=null,active=false,busy=false,queued=false,dirty=false;
 const configIds={silenceMin:'heSilence',huntMin:'heHunt',xpMin:'heXp'};
 function since(t){if(!Number.isFinite(t)||!Number.isFinite(data?.generatedAt))return 'Sem leitura';const m=Math.max(0,(data.generatedAt-t)/60000);return m<1?'< 1 min':m<60?Math.floor(m)+' min':fmt(m/60)+' h';}
 function metric(title,v,sub,c){const e=E('div',undefined,'db-metric');e.append(E('span',title),E('strong',v,c),E('small',sub));return e;}
 function pair(k,v){const e=E('div',undefined,'he-pair');e.append(E('span',k),E('strong',v));return e;}
 function badge(n){$('heBadge').hidden=!n;$('heBadge').textContent=String(n||0);}
 function tag(level,label){return E('span',label||levels[level]||'—','he-tag he-'+level);}
 function account(a){const e=E('article',undefined,'db-account he-account');e.style.setProperty('--acc',colors[a.account-1]);const h=E('div',undefined,'db-card-head');h.append(E('h3',a.name),tag(a.level,a.label));e.append(h,pair('Conexão',a.loaded?a.connected?'Aberta':a.status:'Fechada'),pair('Última mensagem',a.loaded?since(a.frameAt):'—'),pair('Recargas nesta execução',fmt(a.restarts)));
  const b=E('div',undefined,'he-hunt');b.append(E('span','Hunt observada','muted'),E('strong',a.hunt?.name||'Sem leitura'));if(a.hunt){b.append(pair('Abates',fmt(a.hunt.kills)),pair('XP da sessão',fmt(a.hunt.exp)),pair('Último avanço',since(a.hunt.lastProgress)),pair('Último analisador',since(a.hunt.at)));}e.append(b);
  e.append(pair('XP treinador',a.trainer?fmt(a.trainer.xp):'—'),pair('Último avanço XP',a.trainer?since(a.trainer.lastProgress):'—'),pair('Renderização',a.loaded?a.drawn===false?'Oculta':a.drawn===true?'Ativa':'Indefinida':'—'),pair('Timers limitados',a.loaded?a.throttling===true?'Sim':a.throttling===false?'Não':'Indefinido':'—'));
  if(a.issues.length)e.append(E('small',a.issues.map(x=>x.title).join(' · '),'he-account-note'));
  const btn=E('button','Ver conta','ghost');btn.onclick=()=>{go('contas');setLayout('focus',a.account-1);};e.append(btn);return e;}
 function empty(n,msg){const r=E('tr'),c=E('td',msg,'empty');c.colSpan=n;r.append(c);return r;}
 function tr(...cells){const r=E('tr');for(const v of cells){const c=E('td');if(typeof v==='string')c.textContent=v;else c.append(v);r.append(c);}return r;}
 function renderHistory(){if(!data)return;const filter=$('heHistoryFilter').value,list=data.history.filter(e=>!filter||(filter==='encerrado'?e.action==='encerrado':e.level===filter));$('heHistory').replaceChildren(...(list.length?list.map(e=>tr(stamp(e.at),e.subject||e.scope,e.title,tag(e.action==='encerrado'?'idle':e.level,e.action))):[empty(4,'Nenhuma ocorrência registrada neste filtro.')]));}
 function render(){
  if(!data||!data.summary)return;const s=data.summary,bg=data.background;badge(s.critical+s.warning);$('heStatus').textContent='Verificações automáticas a cada 15 s · '+stamp(data.generatedAt);
  $('heMetrics').replaceChildren(metric('Contas conectadas',s.connected+' / 4',s.healthy+' sem alertas'),metric('Falhas confirmadas',fmt(s.critical),'Conexão, página ou live','he-text-critical'),metric('Sinais de atenção',fmt(s.warning),'Suspeitas, não prova de falha','he-text-warning'),metric('Lives reproduzindo',fmt(s.livePlaying),s.liveTotal+' canais cadastrados'));
  $('heAccounts').replaceChildren(...data.accounts.map(account));$('heActiveCount').textContent=fmt(data.issues.length)+' condições';$('heAlerts').replaceChildren(...(data.issues.length?[...data.issues].sort((a,b)=>(a.level==='critical'?0:1)-(b.level==='critical'?0:1)).map(x=>{const e=E('div',undefined,'he-alert he-alert-'+x.level),h=E('div',undefined,'he-alert-head');h.append(E('strong',x.subject+': '+x.title),tag(x.level));e.append(h,E('p',x.detail),E('small','Desde '+stamp(x.since),'muted'));return e;}):[E('p','Nenhum problema detectado nas verificações disponíveis.','empty')]));
  $('heBackground').replaceChildren(pair('Janela',bg.hidden?'Oculta/minimizada':'Visível'),pair('Perfil efetivo',modes[bg.mode]||bg.mode||'—'),pair('Ocultação experimental',bg.hideRendering?'Ativada':'Desativada'),pair('Contas com renderização oculta',fmt(data.accounts.filter(a=>a.loaded&&a.drawn===false).length)),pair('Última verificação',stamp(data.generatedAt)),pair('Última interrupção do monitor',bg.lastGap?stamp(bg.lastGap.at):'Nenhuma nesta execução'));
  $('heLiveRows').replaceChildren(...(data.lives.length?data.lives.map(c=>tr(c.channel+' · '+c.platform,c.slotId==='free'?'Livre':data.accounts.find(a=>a.account===+c.slotId+1)?.name||'—',tag(c.level,c.status),stamp(c.lastProbeAt),since(c.lastAdvance),stamp(c.retryAt))):[empty(6,'Nenhuma live cadastrada.')]));
  renderHistory();if(!dirty){for(const [k,id] of Object.entries(configIds))$(id).value=String(data.config[k]);$('heNotify').checked=data.config.notify;}
 }
 async function call(action,p){const r=await sky.deck(action,p);if(!r.ok)throw Error(r.error);return r.data;}
 async function refresh(){if(!active)return;if(busy){queued=true;return;}busy=true;try{const q=await call('health-query');if(active){data=q;render();}}catch(e){$('heFeedback').textContent=e.message;}finally{busy=false;if(queued){queued=false;void refresh();}}}
 $('heRefresh').onclick=refresh;$('heLives').onclick=()=>go('lives');$('heHistoryFilter').onchange=renderHistory;
 for(const id of Object.values(configIds))$(id).oninput=()=>{dirty=true;};$('heNotify').onchange=()=>{dirty=true;};
 $('heSave').onclick=async()=>{const p={notify:$('heNotify').checked};for(const [k,id] of Object.entries(configIds)){const n=Number($(id).value);if(!Number.isInteger(n)||n<2||n>120){$('heFeedback').textContent='Informe limites inteiros entre 2 e 120 minutos.';return;}p[k]=n;}try{data=await call('health-config',p);dirty=false;render();$('heFeedback').textContent='Limites salvos. Aplicados na próxima verificação.';}catch(e){$('heFeedback').textContent=e.message;}};
 $('heExport').onclick=async()=>{try{$('heFeedback').textContent=await call('health-export')?'Diagnóstico exportado.':'Exportação cancelada.';}catch(e){$('heFeedback').textContent=e.message;}};
 if(typeof sky.onHealth==='function')sky.onHealth(badge);
 window.HealthUI={tab(t){active=t==='saude';if(active)void refresh();}};
 setInterval(()=>{if(active&&(!window.DeckPerformance||window.DeckPerformance.allowPoll('saude')))void refresh();},5000);
})();
