'use strict';
(()=>{
 const $=id=>document.getElementById(id),E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const colors=['#a89afb','#60cfbb','#f3b66a','#ed8fb6'],catNames={ball:'Pokébolas',heal:'Cura e reviver',berry:'Frutas',other:'Demais itens'},labels={critical:'Crítico',low:'Baixo',ok:'Normal',stale:'Sem leitura na sessão'};
 const fmt=v=>Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—';
 const stamp=t=>Number.isFinite(t)?new Date(t).toLocaleString('pt-BR'):'Horário não confirmado';
 const duration=h=>!Number.isFinite(h)?'—':h<=0?'Esgotado':h<1?Math.max(1,Math.ceil(h*60))+' min':h<48?fmt(h)+' h':fmt(h/24)+' d';
 const sum=(a,k)=>{const v=a.map(x=>x.totals[k]).filter(Number.isFinite);return v.length?fmt(v.reduce((s,n)=>s+n,0)):'—';};
 let data=null,active=false,busy=false,queued=false,first=true,dirty=false,page=0;const SIZE=80;
 const configIds={ball:'rwBall',heal:'rwHeal',berry:'rwBerry',other:'rwOther',hours:'rwHours'};
 function tile(title,value,sub,cls){const e=E('div',undefined,'db-metric');e.append(E('span',title),E('strong',value,cls),E('small',sub));return e;}
 function pair(label,value,cls){const e=E('div',undefined,'rw-pair');e.append(E('span',label),E('strong',value,cls));return e;}
 function card(a){const e=E('article',undefined,'db-account rw-account');e.style.setProperty('--acc',colors[a.account-1]);const h=E('div',undefined,'db-card-head');h.append(E('h3',a.name),E('span',a.fresh?'Lida na sessão':a.connected?'Aguardando bolsa':'Desconectada','db-status'+(a.fresh?' db-status--online':'')));e.append(h);
  for(const k of Object.keys(catNames))e.append(pair(catNames[k],fmt(a.totals[k])));
  e.append(pair('Itens em alerta',fmt(a.alerts),a.alerts?'rw-warn':''),E('small',a.has?stamp(a.at):'Nenhuma bolsa recebida','muted'));return e;}
 function eggCard(a){const e=E('article',undefined,'rw-egg');e.style.setProperty('--acc',colors[a.account-1]);e.append(E('h3',a.name));if(!a.eggs){e.append(E('p','Aguardando dados dos ovos','muted'));return e;}const g=a.eggs;
  e.append(pair('Ovos armazenados',fmt(g.total)),pair('Em incubação',fmt(g.incubating)),pair('Aguardando incubadora',fmt(g.waiting)),pair('Prontos estimados',fmt(g.ready),g.ready?'db-positive':''),pair('Próximo ovo',g.next?duration(Math.max(0,g.next-data.generatedAt)/3600000):'—'));
  if(g.unknown)e.append(E('small',g.unknown+' sem tempo conhecido','muted'));
  e.append(E('small',(a.eggFresh?'Leitura: ':'Cache: ')+stamp(g.at),'muted'));return e;}
 function badge(n){$('rwBadge').hidden=!n;$('rwBadge').textContent=String(n||0);}
 function table(){
  if(!data)return;const acc=+$('rwAccount').value,cat=$('rwCategory').value,filter=$('rwFilter').value,search=$('rwSearch').value.trim().toLocaleLowerCase('pt-BR'),order={critical:0,low:1,ok:2,stale:3};
  const list=data.accounts.filter(a=>!acc||a.account===acc).flatMap(a=>a.items.map(r=>({...r,account:a.account,nameAccount:a.name}))).filter(r=>(!cat||(cat==='other'?!['ball','heal','berry'].includes(r.category):r.category===cat))&&(!filter||(filter==='low'?['critical','low'].includes(r.level):filter==='consumed'?r.decreased>0:r.level===filter))&&(!search||(r.name+' '+r.key).toLocaleLowerCase('pt-BR').includes(search))).sort((a,b)=>order[a.level]-order[b.level]||a.account-b.account||a.name.localeCompare(b.name));
  const pages=Math.max(1,Math.ceil(list.length/SIZE));page=Math.min(page,pages-1);$('rwCount').textContent=fmt(list.length)+' registros';$('rwPage').textContent='Página '+(page+1)+' de '+pages;$('rwPrev').disabled=page===0;$('rwNext').disabled=page+1>=pages;
  $('rwItems').replaceChildren(...(list.length?list.slice(page*SIZE,(page+1)*SIZE).map(r=>{const tr=E('tr'),n=E('td'),detail=E('div',undefined,'rw-item');detail.append(E('strong',r.name),E('small',catNames[r.category]||r.category,'muted'));n.append(detail);const st=E('td'),tag=E('span',labels[r.level], 'rw-level rw-'+r.level);st.append(tag);tr.append(n,E('td',r.nameAccount),E('td',fmt(r.quantity)),E('td',fmt(r.rate)),E('td',duration(r.hours)),st);return tr;}):[(()=>{const r=E('tr'),c=E('td','Nenhum item neste filtro.','empty');c.colSpan=6;r.append(c);return r;})()]));
 }
 function render(){
  if(!data)return;badge(data.alertCount);
  $('rwStatus').textContent='Leitura automática · '+stamp(data.generatedAt);const known=data.accounts.filter(a=>a.has).length,fresh=data.accounts.filter(a=>a.fresh).length;
  $('rwMetrics').replaceChildren(tile('Contas com bolsa',known+'/'+data.accounts.length,fresh+' lidas na sessão'),tile('Pokébolas',sum(data.accounts,'ball'),'Último estoque conhecido'),tile('Cura e reviver',sum(data.accounts,'heal'),'Último estoque conhecido'),tile('Itens em alerta',fmt(data.alertCount),'Somente sessões conectadas',data.alertCount?'rw-warn':''));
  $('rwAccounts').replaceChildren(...data.accounts.map(card));$('rwEggs').replaceChildren(...data.accounts.map(eggCard));
  for(const opt of $('rwAccount').options){const a=data.accounts.find(x=>x.account===+opt.value);if(a)opt.textContent=a.name;}
  if(first||!dirty){for(const [k,id] of Object.entries(configIds))$(id).value=String(data.config[k]);$('rwNotify').checked=data.config.notify;first=false;}
  table();
 }
 async function call(action,p){const r=await sky.deck(action,p);if(!r.ok)throw Error(r.error);return r.data;}
 async function refresh(){if(!active)return;if(busy){queued=true;return;}busy=true;try{const q=await call('resources-query');if(active){data=q;render();}}catch(e){$('rwFeedback').textContent=e.message;}finally{busy=false;if(queued){queued=false;void refresh();}}}
 for(const id of ['rwAccount','rwCategory','rwFilter','rwSearch'])$(id)[id==='rwSearch'?'oninput':'onchange']=()=>{page=0;table();};
 $('rwPrev').onclick=()=>{page--;table();};$('rwNext').onclick=()=>{page++;table();};$('rwRefresh').onclick=refresh;
 for(const id of Object.values(configIds))$(id).oninput=()=>{dirty=true;};$('rwNotify').onchange=()=>{dirty=true;};
 $('rwSave').onclick=async()=>{const p={notify:$('rwNotify').checked};for(const [k,id] of Object.entries(configIds)){const raw=$(id).value,n=Number(raw);if(raw===''||!Number.isFinite(n)||n<0||n>(k==='hours'?48:1000000)||(k!=='hours'&&!Number.isInteger(n))){$('rwFeedback').textContent='Confira os limites: valores não negativos e unidades inteiras.';return;}p[k]=n;}try{data=await call('resources-config',p);dirty=false;render();$('rwFeedback').textContent='Limites salvos.';}catch(e){$('rwFeedback').textContent=e.message;}};
 $('rwExport').onclick=async()=>{try{$('rwFeedback').textContent=await call('resources-export')?'Recursos exportados.':'Exportação cancelada.';}catch(e){$('rwFeedback').textContent=e.message;}};
 if(typeof sky.onResources==='function')sky.onResources(badge);
 window.ResourcesUI={tab(t){active=t==='recursos';if(active)void refresh();}};setInterval(()=>{if(active&&(!window.DeckPerformance||window.DeckPerformance.allowPoll('recursos')))void refresh();},5000);
})();
