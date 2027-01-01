'use strict';
(()=>{
 const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
 const colors=['#a89afb','#60cfbb','#f3b66a','#ed8fb6'];
 const roles={physical:'Físico',special:'Especial',mixed:'Híbrido',defensive:'Defensivo',unknown:'Indisponível'},tiers={profilePerfect:'Perfeito para o perfil',elite:'Elite',great:'Excelente',veryGood:'Muito bom',good:'Bom',fair:'Razoável',weak:'Fraco',unknown:'Sem nota'};
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—',stamp=t=>Number.isFinite(t)?new Date(t).toLocaleString('pt-BR'):'Sem leitura';
 const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const PAGE=40;
 let active=false,busy=false,data=null,page=0,seq=0,again=false;
 function tile(label,v,note){const b=el('div',undefined,'db-metric');b.append(el('span',label),el('strong',fmt(v)),el('small',note));return b;}
 function filter(r){const q=normal($('ciSearch').value),a=$('ciAccount').value,k=$('ciKind').value,role=$('ciRole').value,loc=$('ciLocation').value;
  if((a&&+a!==r.account)||(role&&role!==r.role)||(loc&&loc!==r.location)||(q&&!normal(r.name+' #'+r.dex+' '+(r.form||'')).includes(q)))return false;
  return ({highlights:r.shiny||r.perfect||r.highTotal||r.priority,all:true,shiny:r.shiny,perfect:r.perfect,high:r.highTotal,elite:r.score!==null&&r.score>=95,profilePerfect:r.perfectProfile,veryGood:r.score!==null&&r.score>=80,good:r.score!==null&&r.score>=75,best:r.bestOfSpecies,favorite:r.favorite,unknown:r.score===null})[k]??true;
 }
 const n=v=>Number.isFinite(v)?v:-1;
 function sort(a,b){const key=$('ciSort').value;
  const profileKey={physicalScore:'physical',specialScore:'special',mixedScore:'mixed',defensiveScore:'defensive'}[key];
  if(profileKey){const viable=Number(!!b.profiles?.[profileKey]?.eligible)-Number(!!a.profiles?.[profileKey]?.eligible);if(viable)return viable;}
  let d=key==='name'?a.name.localeCompare(b.name,'pt-BR'):key==='shiny'?Number(b.shiny)-Number(a.shiny):n(b[key])-n(a[key]);
  return d||n(b.score)-n(a.score)||n(b.total)-n(a.total)||Number(b.shiny)-Number(a.shiny)||a.dex-b.dex||a.account-b.account||a.index-b.index;
 }
 function row(r){
  const tr=el('tr'),td=el('td'),mon=el('div',undefined,'ci-mon'),img=el('img');img.src=monUrl(r.dex,r.shiny);img.alt='';img.loading='lazy';img.onerror=()=>{img.style.visibility='hidden';};
  const info=el('div',undefined,'ci-mon-info'),a=data.accounts.find(a=>a.account===r.account);info.append(el('b',(r.shiny?'✦ ':'')+r.name+(r.form?' · '+r.form:'')),el('small','Nv. '+fmt(r.level)+' · '+(a?.name||'Conta '+r.account)+' · '+(r.location==='team'?'Time':'Caixa')+' #'+r.index));mon.append(img,info);td.append(mon);tr.append(td);
  const role=el('td'),rv=el('div',undefined,'ci-role');rv.append(el('b',roles[r.role]),el('small',r.role==='unknown'?'Base não validada':'ATQ '+fmt(r.baseAttack)+' / ATE '+fmt(r.baseSpecial)));
  if(r.role!==r.baseRole&&r.role!=='unknown')rv.append(el('small','Perfil adaptado à espécie e aos IVs'));
  if(r.score!==null){
   const parts=[['physical','Fís.'],['special','Esp.'],['mixed','Híb.'],['defensive','Def.']];
   for(let i=0;i<parts.length;i+=2){
    const options=el('small');
    options.textContent=parts.slice(i,i+2).map(([k,l])=>l+' '+fmt(r.profiles[k]?.score)+'%'+(r.profiles[k]?.eligible?'':'*')).join(' · ');
    options.title='* Perfil hipotético, não recomendado para os atributos base e IVs deste exemplar. A ordenação prioriza perfis elegíveis.';rv.append(options);
   }
  }role.append(rv);tr.append(role);
  tr.append(el('td',r.total===null?'—':fmt(r.total)+'/186','ci-total'));
  const iv=el('td'),grid=el('div',undefined,'ci-iv-grid');for(let i=0;i<6;i++){const v=r.ivs?.[i],weight=r.profiles?.[r.role]?.weights?.[i],b=el('span',fmt(v),v===31?'ci-max':Number.isFinite(v)&&v<15&&(weight===undefined||weight>=10)?'ci-low':'');b.title=['HP','Ataque','Defesa','Ataque especial','Defesa especial','Velocidade'][i]+(weight===undefined?'':' · peso '+weight+'%'+(weight===0?' (não pesa neste perfil)':''));grid.append(b);}iv.append(grid);tr.append(iv);
  const rating=el('td'),score=el('div',r.score===null?'—':fmt(r.score)+'%','ci-score '+r.tier);rating.append(score,el('small',tiers[r.tier],'muted'));
  if(r.score!==null)rating.append(el('small','IV '+fmt(r.ivScore)+'% · '+(r.natureKnown?'nat. '+(r.natureAdjustment>0?'+':'')+fmt(r.natureAdjustment)+' pt':'natureza não validada'),'muted'));tr.append(rating);
  const tdTags=el('td'),tags=el('div',undefined,'ci-tags'),tag=(t,cls='')=>tags.append(el('span',t,'ci-tag '+cls));
  if(r.shiny)tag('Shiny','gold');if(r.perfect)tag('IV 186','gold');else if(r.highTotal)tag('IV 170+','green');if(r.perfectProfile&&!r.perfect)tag('Perfil 100%','green');
  if(r.bestOfSpecies)tag('Melhor perfil entre '+r.similar+' iguais','green');if(r.favorite)tag('Favorito');
  if(r.nature)tag(r.nature);
  if(r.score===null)tag(r.ivs?'Sem catálogo da forma':'IVs indisponíveis');
  if(!tags.children.length)tag('—');tdTags.append(tags);tr.append(tdTags);return tr;
 }
 function list(){if(!data)return;const rows=data.rows.filter(filter).sort(sort);const count=Math.max(1,Math.ceil(rows.length/PAGE));page=Math.min(page,count-1);
  $('ciRows').replaceChildren(...rows.slice(page*PAGE,(page+1)*PAGE).map(row));$('ciCount').textContent=fmt(rows.length)+' de '+fmt(data.rows.length)+' Pokémon';
  $('ciEmpty').hidden=rows.length>0;$('ciPage').textContent='Página '+(page+1)+' de '+count;$('ciPrev').disabled=page===0;$('ciNext').disabled=page+1>=count;
 }
 function render(){
  const s=data.summary,read=data.accounts.filter(a=>a.observedAt!==null||a.hasTeam||a.hasBox).length;
  $('ciStatus').textContent='Leitura automática · '+stamp(data.generatedAt)+' · '+read+'/4 contas com dados'+(data.catalogReady?'':' · Catálogo indisponível: IV total e shiny continuam visíveis.');
  $('ciMetrics').replaceChildren(tile('Pokémon',s.total,fmt(s.knownIV)+' com IV completo'),tile('Shinies',s.shiny,'Identificados na coleção'),tile('IV 186',s.perfect,fmt(s.highTotal)+' com IV 170+'),tile('Perfil ≥ 95%',s.elite,'Perfil elite'),tile('Perfil ≥ 88%',s.elite+s.great,fmt(s.unrated)+' sem nota'));
  const select=$('ciAccount'),v=select.value,opts=[el('option','Todas as contas')];opts[0].value='';for(const a of data.accounts){const o=el('option',a.name);o.value=String(a.account);opts.push(o);}select.replaceChildren(...opts);select.value=v;
  $('ciAccounts').replaceChildren(...data.accounts.map(a=>{
   const box=el('div',undefined,'ci-account');box.style.setProperty('--acc',colors[a.account-1]);const head=el('div',undefined,'ci-account-head');head.append(el('strong',a.name),el('span',a.connected?'Online':a.loaded?'Aberta':'Fechada','db-status'+(a.connected?' db-status--online':'')));box.append(head,el('span',a.hasTeam||a.hasBox?fmt(a.total)+' Pokémon · '+fmt(a.shiny)+' shiny':'Sem coleção recebida','ci-account-stat'),el('small',(a.hasTeam?'Time lido':'Time sem leitura')+' · '+(a.hasBox?'Caixa lida':'Caixa sem leitura')),el('small',stamp(a.observedAt)+(a.connected?' · última leitura':' · cache local')));return box;
  }));
  list();
 }
 async function refresh(){if(!active)return;if(busy){again=true;return;}busy=true;const id=seq;try{const r=await sky.deck('collection-query');if(!r.ok)throw Error(r.error);if(active&&id===seq){data=r.data;render();$('ciFeedback').textContent='';}}catch(e){if(active)$('ciFeedback').textContent='Falha na leitura: '+e.message;}finally{busy=false;if(again){again=false;void refresh();}}}
 function change(){page=0;list();}
 for(const id of ['ciAccount','ciKind','ciRole','ciSort','ciLocation'])$(id).onchange=change;
 $('ciSearch').oninput=change;$('ciPrev').onclick=()=>{page=Math.max(0,page-1);list();};$('ciNext').onclick=()=>{page++;list();};$('ciRefresh').onclick=refresh;
 $('ciExport').onclick=async()=>{try{const r=await sky.deck('collection-export');if(!r.ok)throw Error(r.error);$('ciFeedback').textContent=r.data?'Coleção completa exportada.':'Exportação cancelada.';}catch(e){$('ciFeedback').textContent=e.message;}};
 window.CollectionUI={tab(t){active=t==='colecao';seq++;if(active)void refresh();}};
 setInterval(()=>{if(active&&(!window.DeckPerformance||window.DeckPerformance.allowPoll('collection')))void refresh();},5000);
})();
