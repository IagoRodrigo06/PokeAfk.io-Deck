'use strict';
(()=>{
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const labels={maximum:'Desempenho máximo',balanced:'Equilibrado',economy:'Econômico'};
 let state={effective:'maximum',hidden:false,config:{mode:'balanced',autoTray:true,hideRendering:false,protect:[false,false,false,false]},uiMs:3000};
 let active=false,view='geral',busy=false,editing=false,selected='balanced',ready=false,queryAt=0;
 const lastPoll=new Map();
 function allowPoll(key){if(state.hidden&&state.effective!=='maximum')return false;const t=Date.now();if(t-(lastPoll.get(key)||0)<state.uiMs)return false;lastPoll.set(key,t);return true;}
 function pauseVisuals(){return state.hidden&&state.effective!=='maximum';}
 const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString('pt-BR',{maximumFractionDigits:d}):'—';
 const mem=x=>Number.isFinite(x)?(x>=1024*1024?fmt(x/1024/1024,2)+' GB':fmt(x/1024,0)+' MB'):'—';
 const cpu=(m)=>Number.isFinite(m.machineCpu)?fmt(m.machineCpu,1)+'%':Number.isFinite(m.cpu)?fmt(m.cpu,1)+'% (E)':'—';
 const call=async(action,p)=>{const r=await sky.deck(action,p);if(!r.ok)throw Error(r.error);return r.data;};
 const buttons=()=>[...document.querySelectorAll('[data-perf-mode]')];
 function profileButtons(){for(const b of buttons()){b.classList.toggle('on',b.dataset.perfMode===selected);b.setAttribute('aria-pressed',String(b.dataset.perfMode===selected));}}
 function showState(){
  $('perfActive').textContent=labels[state.effective]+(state.hidden?' · segundo plano':' · ativo');
  if(!editing){selected=state.config.mode;$('perfAuto').checked=state.config.autoTray;$('perfHide').checked=state.config.hideRendering;profileButtons();
   const names=['Principal','Alt 01','Alt 02','Alt 03'];
   $('perfProtect').replaceChildren(...names.map((name,i)=>{const l=el('label',undefined,'check'),x=el('input');x.type='checkbox';x.checked=state.config.protect[i];x.dataset.perfProtect=String(i);x.onchange=()=>editing=true;l.append(x,el('span',S.store?.accounts?.[i]?.name||name));return l;}));
  }
  $('perfSave').disabled=!ready;
 }
 function acceptState(next){if(!next?.config)return;const wasHidden=state.hidden;state=next;ready=true;showState();if(wasHidden&&!state.hidden){lastPoll.clear();if(S.store&&typeof updateCells==='function'){updateCells();huntSync();calcSync();}if(active&&view==='perf')void refresh();}}
 function metric(label,value,sub){const x=el('div',undefined,'db-metric');x.append(el('span',label),el('strong',value),el('small',sub));return x;}
 function row(values){const tr=el('tr');for(const v of values)tr.append(el('td',v));return tr;}
 function render(m){if(!m)return;const cpuLabel=Number.isFinite(m.machineCpu)?'Percentual da capacidade total do PC':Number.isFinite(m.cpu)?'Percentual informado pelo Electron (E)':'Aguardando próxima amostra';
  $('perfSample').textContent=new Date(m.at).toLocaleTimeString('pt-BR')+' · '+m.processCount+' processos'+(m.sampleSeconds?' · intervalo '+fmt(m.sampleSeconds)+' s':' · primeira amostra');
  $('perfMetrics').replaceChildren(metric('CPU do Deck',cpu(m),cpuLabel),metric('RAM do Deck',mem(m.ramKiB),'Soma da memória residente'),metric('RAM do PC',mem(m.systemUsedKiB),'Total: '+mem(m.systemTotalKiB)),metric('Processo GPU',mem(m.gpu?.ramKiB),'RAM do processo · utilização física indisponível'));
  $('perfAccounts').replaceChildren(...m.accounts.map(a=>row([a.name,a.connected?'Online':a.loaded?'Aberta':'Fechada',cpu(a)+(a.shared?' · compartilhado':''),mem(a.ramKiB)+(a.shared?' · compartilhado':''),!a.loaded?'—':a.drawing===false?'Oculta (experimental)':a.drawing===true?'Original':'Sem leitura'])));
  $('perfProcesses').replaceChildren(...m.processes.map(p=>row([p.type+(p.owners.length?' · '+p.owners.join(', '):''),String(p.pid),cpu(p),mem(p.ramKiB)])));
 }
 async function refresh(){if(busy||!active||view!=='perf'||pauseVisuals())return;busy=true;try{const r=await call('performance-get');acceptState(r.state);render(r.metrics);queryAt=Date.now();}catch(e){$('perfFeedback').textContent='Falha ao ler desempenho: '+e.message;}finally{busy=false;}}
 for(const b of buttons())b.onclick=()=>{selected=b.dataset.perfMode;editing=true;profileButtons();};
 $('perfAuto').onchange=$('perfHide').onchange=()=>editing=true;
 $('perfSave').onclick=async()=>{if(!ready)return;try{const next=await call('performance-config',{mode:selected,autoTray:$('perfAuto').checked,hideRendering:$('perfHide').checked,protect:[...document.querySelectorAll('[data-perf-protect]')].map(x=>x.checked)});editing=false;acceptState(next);$('perfFeedback').textContent='Preferências salvas. Nenhuma conta foi reiniciada.';await refresh();}catch(e){$('perfFeedback').textContent=e.message;}};
 $('perfRefresh').onclick=refresh;
 sky.onPerformance(acceptState);
 window.DeckPerformance={allowPoll,pauseVisuals,tab(t){active=t==='ajustes';if(active&&view==='perf')void refresh();},view(v){view=v;if(active&&view==='perf')void refresh();}};
 // Load state even if settings is never opened, so background polling works immediately.
 call('performance-get').then(r=>{acceptState(r.state);}).catch(()=>{});
 setInterval(()=>{if(active&&view==='perf'&&!pauseVisuals()&&Date.now()-queryAt>=5000)void refresh();},5000);
})();
