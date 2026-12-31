'use strict';
(()=>{
 const $=id=>document.getElementById(id),fmt=v=>typeof v==='number'?v.toLocaleString('pt-BR'):'—',date=v=>typeof v==='number'?new Date(v).toLocaleString('pt-BR'):'—';
 const endpoints={dashboard:'Dashboard consolidado · 7 dias',accounts:'Estado e nível das contas',pokemon:'Time e caixa · IVs e golpes',inventory:'Itens e moedas',market:'Anúncios vistos pelo cliente',marketintel:'Comparação de preços observados',hunts:'Sessões, XP e capturas',economy:'Saldos observados',events:'Raid, guerra e bônus recebidos',messages:'Mapa estrutural das mensagens'};
 let data=null,selected='',visible=false,busy=false,refreshing=false,seq=0;
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 function card(label,value,detail){const d=el('div',undefined,'dc-metric');d.append(el('span',label),el('strong',value),el('small',detail));return d;}
 function row(label,value){const d=el('div',undefined,'dc-detail');d.append(el('span',label),el('b',value));return d;}
 function render(){if(!data)return;const s=data.status,api=s.api;
  $('dcMetrics').replaceChildren(card('Mensagens nesta sessão',fmt(s.sessionCount),'Contagem desde a abertura'),card('Tipos identificados',fmt(s.types),'Mapa local acumulado'),card('Mensagens registradas',fmt(s.total),'Histórico agregado'),card('Anúncios observados',fmt(data.marketCount),'Cache atual do mercado'));
  $('dcCollector').textContent=s.capture?'Mapeamento ativo':'Mapeamento pausado';$('dcCollector').classList.toggle('good',s.capture);
  $('dcAccounts').replaceChildren(...data.accounts.map(a=>{const d=el('div',undefined,'dc-account');const head=el('div',undefined,'dc-account-head');head.append(el('strong',a.name),el('span',a.connected?'Online':a.loaded?'Aberta':'Fechada',a.connected?'dc-good':'muted'));d.append(head,row('Nível',fmt(a.level)),row('Equipe / caixa',fmt(a.teamSize)+' / '+fmt(a.boxSize)),row('Saldo',fmt(data.economy.find(b=>b.account===a.account)?.money)),row('Hunt',a.hunt?.name||'—'),row('Última bolsa',date(a.inventoryObservedAt)));return d;}));
  $('dcApiStatus').textContent=api.running?'Ativa':'Desativada';$('dcApiStatus').classList.toggle('good',api.running);
  $('dcUrl').textContent=api.url||'API desativada';$('dcApi').textContent=api.running?'Desativar API':'Ativar API';$('dcCopyUrl').disabled=busy||!api.running;$('dcCopyKey').disabled=busy||!api.running;
  $('dcCapture').textContent=s.capture?'Pausar mapeamento':'Retomar mapeamento';for(const id of ['dcApi','dcCapture','dcClear','dcExport'])$(id).disabled=busy;
  $('dcExample').textContent=api.url?'curl -H "Authorization: Bearer SEU_TOKEN" "'+api.url+'/accounts"':'Ative a API para ver a URL.';
  renderMessages();
 }
 function renderMessages(){if(!data)return;const q=$('dcSearch').value.trim().toLowerCase(),account=+$('dcAccount').value||0;const rows=data.messages.filter(r=>r.type.toLowerCase().includes(q)&&(!account||r.accounts[account-1]>0));if(!rows.some(x=>x.type===selected))selected=rows[0]?.type||'';
  $('dcMessages').replaceChildren(...(rows.length?rows.map(r=>{const b=el('button',undefined,'dc-message'+(r.type===selected?' selected':''));b.append(el('strong',r.type),el('span',fmt(account?r.accounts[account-1]:r.count)),el('small',date(r.lastAt)));b.onclick=()=>{selected=r.type;renderMessages();};return b;}):[el('p','Nenhum tipo observado. Abra uma conta e jogue normalmente.','muted')]));
  const r=rows.find(x=>x.type===selected);$('dcSampleTitle').textContent=r?'Estrutura · '+r.type:'Estrutura de mensagem';$('dcSample').textContent=r?JSON.stringify(r.samples,null,2):'Selecione um tipo para visualizar.';
 }
 async function call(action,p={}){const r=await sky.deck(action,p);if(!r.ok)throw Error(r.error);return r.data;}
 async function refresh(){if(refreshing||busy||!visible)return;refreshing=true;const n=++seq;try{const d=await call('data-get');if(n===seq){data=d;render();}}catch(e){$('dcFeedback').textContent=e.message;}finally{refreshing=false;}}
 async function perform(action,p={},message=''){if(busy)return;busy=true;++seq;if(data)render();try{const result=await call(action,p);$('dcFeedback').textContent=result===false?'Cancelado.':message;data=await call('data-get');}catch(e){$('dcFeedback').textContent=e.message;}finally{busy=false;render();}}
 $('dcSearch').oninput=renderMessages;$('dcAccount').onchange=renderMessages;
 $('dcCapture').onclick=()=>perform('data-capture',{on:!data?.status.capture});
 $('dcClear').onclick=()=>{if(confirm('Limpar somente o mapa de mensagens? Seus Pokémon, histórico, contas e extensões não serão apagados.'))perform('data-clear',{},'Mapa limpo.');};
 $('dcApi').onclick=()=>{const on=!data?.status.api.running;if(on&&!confirm('Ativar a API local somente leitura nesta sessão? Qualquer programa local com o token poderá consultar os dados das contas.'))return;perform('data-api',{on},on?'API iniciada. Copie o token para seu cliente local.':'API encerrada.');};
 $('dcCopyUrl').onclick=()=>perform('data-copy-url',{},'URL copiada.');$('dcCopyKey').onclick=()=>perform('data-copy-key',{},'Token copiado. Não compartilhe.');$('dcExport').onclick=()=>perform('data-export',{},'Mapa exportado.');
 $('dcEndpoints').replaceChildren(...Object.entries(endpoints).map(([key,label])=>{const r=el('div',undefined,'dc-endpoint');r.append(el('code','/'+key),el('span',label));return r;}));
 window.DataCenterUI={tab(t){visible=t==='dados';if(visible)void refresh();}};
 setInterval(()=>{if(visible&&(!window.DeckPerformance||window.DeckPerformance.allowPoll("dados")))void refresh();},3000);
})();
