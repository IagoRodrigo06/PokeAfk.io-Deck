'use strict';
(()=>{
 const $=id=>document.getElementById(id), el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—';
 const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const codeNames=['HP','Atq','Def','At. esp.','Def. esp.','Vel.'];
 const presets={any:[0,0,0,0,0,0],physical:[0,29,0,0,0,25],special:[0,0,0,29,0,25],defense:[29,0,29,0,29,0],perfect:[31,31,31,31,31,31]};
 let visible=false,tabOpen=false,subview='rmt',data=null,criteria=null,loading=false,seq=0,config=null,cat=[];
 const name=r=>r.dex?(species(r.dex)?.name||'#'+r.dex):itemInfo(r.item).name||r.item;
 const price=(n,c)=>n===null||n===undefined?'—':fmt(n)+(c==='gems'?' gemas':' ₽');
 const date=t=>t?new Date(t).toLocaleString('pt-BR'):'—';
 for(let i=0;i<6;i++){const lab=el('label',codeNames[i]+' mín.');const inp=el('input');inp.id='miIv'+i;inp.type='number';inp.min='0';inp.max='31';inp.placeholder='0';lab.append(inp);$('miIvs').append(lab);}
 function fillCatalog(){const kind=$('miKind').value;const options=kind==='mon'?[...(S.catalog?.species||[]).map(s=>({dex:s.dex,item:null})),...cat.filter(r=>r.dex)]:cat.filter(r=>r.item);const used=new Set();const out=[];for(const r of options){const n=name(r);if(!n||used.has(n))continue;used.add(n);const o=el('option');o.value=n;out.push(o);} $('miCatalog').replaceChildren(...out.slice(0,3000));}
 function input(){const kind=$('miKind').value,search=normalized($('miSearch').value);let dex=null,item=null;
  if(search){if(kind==='mon'){const s=(S.catalog?.species||[]).find(s=>normalized(s.name)===search);dex=s?.dex||(/^#?\d+$/.test(search)?+search.replace('#',''):null)||cat.find(r=>r.dex&&normalized(name(r))===search)?.dex;if(!dex||dex<1||dex>100000)throw Error('Escolha uma espécie da lista ou informe o número da Pokédex.');}else {item=cat.find(r=>r.item&&(normalized(name(r))===search||r.item===search))?.item;if(!item)throw Error('Escolha um item já observado na lista.');}}
  return {kind,dex,item,currency:$('miCurrency').value,days:+$('miDays').value,discount:+$('miDiscount').value,maxPrice:+$('miMaxPrice').value,shiny:$('miShiny').value,profile:$('miProfile').value,minIv:+$('miMinIv').value,minLv:+$('miMinLv').value,mins:codeNames.map((_,i)=>+$('miIv'+i).value)};
 }
 async function call(a,p={}){const r=await sky.deck(a,p);if(!r.ok)throw Error(r.error);return r.data;}
 function metric(k,v,h){const box=el('div',undefined,'dc-metric');box.append(el('span',k),el('strong',v),el('small',h));return box;}
 function render(){
  if(!data)return;const {status:s,filters:f}=data;config=s.config;cat=data.catalog;fillCatalog();
  $('miMetrics').replaceChildren(metric('Histórico',fmt(s.records),'Anúncios-dia · até '+s.retention+' dias'),metric('Anúncios recentes',fmt(data.active),'Após os filtros · até 30 min'),metric('Com referência',fmt(data.qualified),'Pelo menos 5 comparáveis'),metric('Oportunidades',fmt(data.opportunities),'Desconto mínimo de '+f.discount+'%'));
  $('miAlert').textContent=config.enabled?'Desativar alertas':'Ativar alertas com estes filtros';
  $('miAlertStatus').textContent=config.enabled?'Ativo · '+(config.filters.dex?name({dex:config.filters.dex}):config.filters.item?name({item:config.filters.item}):config.filters.kind==='mon'?'Todos os Pokémon':'Todos os itens')+' · '+config.filters.discount+'% · '+(config.filters.currency==='gems'?'gemas':'₽')+' · '+config.filters.profile:'Desativado';
  if(s.error)$('miFeedback').textContent=s.error;
  renderRows();renderHistory();
 }
 function renderRows(){if(!data)return;const f=data.filters,rows=data.rows.filter(r=>!$('miOnly').checked||r.discount!==null&&r.discount>=f.discount);
  const body=$('miRows');body.replaceChildren();
  if(!rows.length){const tr=el('tr'),td=el('td',data.active?'Nenhuma oportunidade com os critérios.':'Nenhum anúncio recente. Abra o mercado no jogo para coletar dados.','empty');td.colSpan=7;tr.append(td);body.append(tr);}
  for(const r of rows){const tr=el('tr');const a=el('td');a.append(el('strong',(r.shiny?'✦ ':'')+name(r)),el('small',r.form?'Forma: '+r.form:'','muted'));const b=el('td');b.append(el('strong',r.kind==='mon'?'Nv. '+fmt(r.lv)+' · '+fmt(r.iv)+'/186':'—'));if(r.ivs){const iv=el('small',r.ivs.join(' / '),'mi-statline');iv.title=codeNames.map((n,i)=>n+': '+r.ivs[i]).join(' · ');b.append(iv);}
   const diff=r.discount===null?'Sem base':(r.discount>=0?'+':'')+fmt(r.discount)+'%';const cls=r.discount!==null&&r.discount>=f.discount?'mi-good':r.discount!==null&&r.discount<0?'mi-bad':'muted';const count=el('td');count.append(el('strong',fmt(r.peerCount)),el('small',r.confidence,'muted'));
   tr.append(a,b,el('td',price(r.priceValue,f.currency)),el('td',price(r.reference,f.currency)),el('td',diff,cls),count,el('td',(r.account?'C'+r.account+' · ':'')+date(r.seenAt),'muted'));body.append(tr);
  }
  $('miRowNote').textContent='Exibindo '+rows.length+' de '+($('miOnly').checked?data.opportunities:data.active)+' anúncios. Limite de 250; referências usam o histórico, não apenas as linhas exibidas. +% significa abaixo da referência.';
 }
 function renderHistory(){const f=data.filters,v=$('miVariant'),saved=data.variant||'';v.replaceChildren(el('option','Escolha uma variante'));v.firstChild.value='';for(const r of data.variants){const o=el('option',(r.shiny?'Shiny':'Normal')+(r.form?' · '+r.form:''));o.value=r.key;v.append(o);}v.value=saved;v.hidden=data.variants.length<=1;
  const sum=$('miHistoryStats'),box=$('miHistory');sum.replaceChildren();box.replaceChildren();
  if(!data.summary){$('miHistoryNote').textContent=data.variants.length>1?'Selecione uma variante para não misturar formas e shinies.':f.dex||f.item?'Ainda sem histórico para estes filtros.':'Selecione uma espécie ou item e aplique os filtros para ver a evolução.';return;}
  $('miHistoryNote').textContent='Preços observados de '+(f.dex?name({dex:f.dex}):name({item:f.item}))+' · '+f.days+' dias';
  sum.append(metric('Mediana no período',price(data.summary.median,f.currency),'Ofertas distintas'),metric('Menor preço',price(data.summary.min,f.currency),'Observado no período'),metric('Amostras',fmt(data.summary.count),'Anúncios distintos'));
  const max=Math.max(1,...data.daily.map(r=>r.median||0));for(const r of data.daily){const line=el('div',undefined,'mi-history-row');const bar=el('div',undefined,'mi-bar');const fill=el('div');fill.style.width=(100*(r.median||0)/max)+'%';bar.append(fill);line.append(el('span',r.date.slice(8,10)+'/'+r.date.slice(5,7)),bar,el('strong',price(r.median,f.currency)),el('small',fmt(r.count)+' anúncios','muted'));box.append(line);}
 }
 async function refresh(){if(!visible||loading||!criteria)return;loading=true;const n=++seq;try{const q=await call('intel-query',criteria);if(n===seq){data=q;render();}}catch(e){$('miFeedback').textContent=e.message;}finally{loading=false;}}
 function apply(){try{criteria=input();$('miFeedback').textContent='';++seq;void refresh();}catch(e){$('miFeedback').textContent=e.message;}}
 function kindChange(){for(const e of document.querySelectorAll('#intelBox .mi-mon'))e.hidden=$('miKind').value==='item';fillCatalog();}
 $('miKind').onchange=()=>{$('miSearch').value='';kindChange();};$('miProfile').onchange=()=>{const m=presets[$('miProfile').value]||presets.any;m.forEach((v,i)=>$('miIv'+i).value=v||'');};
 $('miApply').onclick=apply;$('miSearch').onkeydown=e=>{if(e.key==='Enter')apply();};
 $('miReset').onclick=()=>{for(const [id,value] of Object.entries({miKind:'mon',miSearch:'',miCurrency:'price',miDays:'14',miDiscount:'30',miMaxPrice:'',miShiny:'any',miProfile:'any',miMinIv:'',miMinLv:''}))$(id).value=value;for(let i=0;i<6;i++)$('miIv'+i).value='';$('miOnly').checked=false;kindChange();apply();};
 $('miOnly').onchange=renderRows;$('miVariant').onchange=()=>{if(criteria){criteria={...criteria,variant:$('miVariant').value};++seq;void refresh();}};
 $('miAlert').onclick=async()=>{try{const enabled=!config?.enabled;const f=enabled?input():config.filters;if(enabled&&!confirm('Ativar avisos de oportunidades para estes filtros? Não executa compras.'))return;config=await call('intel-config',{enabled,filters:f});$('miFeedback').textContent=enabled?'Alertas ativados com os filtros atuais.':'Alertas desativados.';await refresh();}catch(e){$('miFeedback').textContent=e.message;}};
 $('miExport').onclick=async()=>{try{$('miFeedback').textContent=await call('intel-export')?'Histórico exportado.':'Exportação cancelada.';}catch(e){$('miFeedback').textContent=e.message;}};
 sky.onIntelHit(h=>{if(typeof toast==='function')toast(h.text,true);if(visible)void refresh();});
 function visibility(){visible=tabOpen&&subview==='intel';if(visible){if(!criteria)apply();else void refresh();}}
 window.MarketIntelUI={tab(t){tabOpen=t==='radar';visibility();},view(v){subview=v;visibility();}};
 setInterval(()=>{if(visible&&(!window.DeckPerformance||window.DeckPerformance.allowPoll("mercado")))void refresh();},5000);
})();
