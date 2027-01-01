'use strict';
(()=>{
 const $=id=>document.getElementById(id),root=$('cLab'),labels=['HP','Ataque','Defesa','At. especial','Def. especial','Velocidade'];
 const roles={physical:'Físico',special:'Especial',mixed:'Híbrido',defensive:'Defensivo',unknown:'Indisponível'};
 const tiers={profilePerfect:'Perfeito para o perfil',elite:'Elite',great:'Excelente',veryGood:'Muito bom',good:'Bom',fair:'Razoável',weak:'Fraco',unknown:'Sem avaliação'};
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:2}):'—';
 const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const name=p=>p?'#'+p.dex+' '+p.name+(p.form?' · '+p.form:''):'Selecione uma espécie';
 const copy=o=>o?{...o,ivs:[...o.ivs]}:null;
 const empty=()=>({id:'',level:100,ivs:Array(6).fill(31),nature:'Serious',shiny:false});
 const side=()=>({mode:'manual',account:1,ownedKey:'',mon:empty(),baseline:null,origin:null});
 const state=[side(),side()];
 let data=null,active=false,initial=true,loadSeq=0,seq=0,timer,last=null,previousBase='gen4';
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const options=(node,list,value)=>{node.replaceChildren(...list.map(([v,l])=>{const o=el('option',l);o.value=v;return o;}));node.value=String(value??'');};
 const currentList=()=>data?($('labBase').value==='game'?data.game:data.reference):[];
 function matching(m,list=currentList()){
  if(!m)return null;
  // Only match an explicit form key (case-insensitive), never silently use the default form.
  const hits=list.filter(p=>p.dex===m.dex&&norm(p.form)===norm(m.form));
  if(hits.length===1)return hits[0];
  if(hits.length===0&&['base','normal','default','standard'].includes(norm(m.form))){
   const defaults=list.filter(p=>p.dex===m.dex&&!p.form);
   if(defaults.length===1)return defaults[0];
  }
  return null;
 }
 function entryFor(id,list=currentList()){return list.find(p=>p.id===id);}
 function currentOptions(){return {model:$('labModel').value,base:$('labBase').value,rounding:$('labRounding').value,bonus:Number($('labBonus').value)};}
 function stamp(t){return Number.isFinite(t)?new Date(t).toLocaleString('pt-BR'):'sem leitura';}
 const id=(k,n)=>'lab'+k+n;
 function buildCards(){
  $('labCards').innerHTML=state.map((_,k)=>`<section class="panel lab-card"><div class="lab-head"><h3>Pokémon ${k?'B':'A'}</h3><span class="muted" id="${id(k,'Variant')}"></span></div>
  <div class="lab-mode"><label>Origem<select id="${id(k,'Mode')}"><option value="owned">Meus Pokémon</option><option value="manual">Manual</option></select></label><label>Conta<select id="${id(k,'Account')}"></select></label></div>
  <div class="lab-fields" id="${id(k,'Owned')}"><label>Buscar na coleção<input id="${id(k,'FindOwn')}" type="search" placeholder="Nome, nick ou número"></label><label>Local<select id="${id(k,'Location')}"><option value="">Time e caixa</option><option>Time</option><option>Caixa</option></select></label><label class="wide">Pokémon da conta<select id="${id(k,'OwnSel')}"></select></label></div>
  <div class="lab-fields" id="${id(k,'Manual')}"><label>Geração<select id="${id(k,'Gen')}"><option value="">Todas</option>${Array.from({length:9},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}</select></label><label>Buscar espécie<input id="${id(k,'Find')}" type="search" placeholder="Nome ou número"></label><label class="wide">Espécie e forma<select id="${id(k,'Species')}"></select></label></div>
  <p id="${id(k,'Source')}" class="muted lab-source-note"></p>
  <div class="lab-fields"><label>Nível simulado<input id="${id(k,'Level')}" type="number" min="1" max="1000" step="1"></label><label>Variante<select id="${id(k,'Shiny')}"><option value="0">Comum</option><option value="1">Shiny</option></select></label><label class="wide">Natureza<select id="${id(k,'Nature')}"></select></label></div>
  <div class="lab-stats"><span class="lab-col">Atributo</span><span class="lab-col">Base</span><span class="lab-col">IV (0–31)</span><span class="lab-col">Simulado</span>${labels.map((l,i)=>`<span class="lab-statname">${l}<small id="${id(k,'Weight'+i)}"></small></span><span class="lab-col" id="${id(k,'Base'+i)}">—</span><input id="${id(k,'IV'+i)}" aria-label="IV ${l} Pokémon ${k?'B':'A'}" type="number" min="0" max="31" step="1"><output id="${id(k,'Stat'+i)}" class="lab-value">—</output>`).join('')}</div>
  <div class="lab-output"><div class="lab-metric"><span>IV total</span><strong id="${id(k,'IVTotal')}">—</strong><small id="${id(k,'IVPercent')}"></small></div><div class="lab-metric"><span>Total de atributos</span><strong id="${id(k,'Total')}">—</strong><small id="${id(k,'Growth')}"></small></div></div>
  <div id="${id(k,'Evaluation')}" class="lab-eval" aria-live="polite">Aguardando cálculo.</div>
  <div class="lab-actions"><button class="ghost" id="${id(k,'Max')}">IV 31</button><button class="ghost" id="${id(k,'Zero')}">IV 0</button><button class="ghost" id="${id(k,'Copy')}">Copiar para ${k?'A':'B'}</button><button class="ghost" id="${id(k,'Original')}">Restaurar original</button></div></section>`).join('');
  state.forEach((s,k)=>{
   const e=n=>$(id(k,n));
   e('Mode').onchange=()=>{s.mode=e('Mode').value;if(s.mode==='manual'){s.origin=null;s.baseline=null;s.mon.starSign=undefined;}syncSide(k);schedule();};
   e('Account').onchange=()=>{s.account=+e('Account').value;ownedOptions(k);};
   e('FindOwn').oninput=e('Location').onchange=()=>ownedOptions(k);
   e('OwnSel').onchange=()=>{const m=data.accounts.find(a=>a.account===s.account)?.mons.find(x=>x.key===e('OwnSel').value);if(m)importMon(k,m);};
   e('Find').oninput=e('Gen').onchange=()=>manualOptions(k);
   e('Species').onchange=()=>{s.mon.id=e('Species').value;s.mon.starSign=undefined;s.origin=null;s.baseline=null;syncSide(k);schedule();};
   e('Level').oninput=()=>{s.mon.level=e('Level').value===''?null:Number(e('Level').value);schedule();};
   e('Shiny').onchange=()=>{s.mon.shiny=e('Shiny').value==='1';schedule();};
   e('Nature').onchange=()=>{s.mon.nature=e('Nature').value||null;schedule();};
   for(let i=0;i<6;i++)e('IV'+i).oninput=()=>{const v=e('IV'+i).value;s.mon.ivs[i]=v===''?null:Number(v);schedule();};
   for(const [n,v] of [['Max',31],['Zero',0]])e(n).onclick=()=>{s.mon.ivs=Array(6).fill(v);syncSide(k);schedule();};
   e('Copy').onclick=()=>{const other=state[1-k];other.mode='manual';other.mon=copy(s.mon);other.baseline=copy(s.baseline);other.origin=s.origin?{...s.origin}:null;other.ownedKey='';syncSide(1-k);schedule();};
   e('Original').onclick=()=>{if(s.baseline){s.mon=copy(s.baseline);syncSide(k);schedule();}};
  });
 }
 function ownedOptions(k){
  const s=state[k],e=n=>$(id(k,n)),a=data?.accounts.find(x=>x.account===s.account),q=norm(e('FindOwn').value),loc=e('Location').value;
  const list=(a?.mons||[]).filter(m=>(!loc||m.location===loc)&&(!q||norm(m.name+' '+m.nick+' '+m.dex+' '+m.form).includes(q)));
  options(e('OwnSel'),[['',list.length?'Escolher Pokémon ('+list.length+')':'Nenhum Pokémon neste filtro'],...list.map(m=>[m.key,(m.shiny?'✦ ':'')+m.name+(m.form?' · '+m.form:'')+(m.nick?' · '+m.nick:'')+' · Nv. '+(m.level??'—')+' · '+m.location+' · IV '+(m.ivs.every(Number.isInteger)?m.ivs.reduce((a,b)=>a+b,0):'—')])],s.ownedKey);
  if(e('OwnSel').value!==s.ownedKey)e('OwnSel').value='';
 }
 function manualOptions(k){
  const e=n=>$(id(k,n)),s=state[k],q=norm(e('Find').value),gen=e('Gen').value;
  const pool=currentList(),list=pool.filter(p=>(!gen||p.gen===+gen)&&(!q||norm(name(p)).includes(q)));
  const selected=entryFor(s.mon.id,pool);
  if(selected&&!list.includes(selected))list.unshift(selected);
  options(e('Species'),[['',list.length?'Escolher espécie ('+list.length+')':'Nenhuma espécie'],...list.map(p=>[p.id,name(p)])],s.mon.id);
 }
 function syncSide(k){
  const s=state[k],e=n=>$(id(k,n));
  e('Mode').value=s.mode;e('Account').disabled=s.mode!=='owned';e('Owned').hidden=s.mode!=='owned';e('Manual').hidden=s.mode!=='manual';
  options(e('Account'),(data?.accounts||[]).map(a=>[a.account,a.name]),s.account);
  ownedOptions(k);manualOptions(k);
  const m=s.mon,p=entryFor(m.id);
  e('Source').textContent=s.origin?(s.origin.name+' · nível original '+(s.baseline?.level??'—')+' · '+stamp(s.origin.at)+(p?'':' · forma sem correspondência nesta base')):p?name(p):'Escolha uma espécie ou importe da coleção.';
  e('Level').value=m.level??'';e('Shiny').value=m.shiny?'1':'0';
  options(e('Nature'),[['','Escolher natureza'],...(data?.natures||[]).map(n=>[n,n])],m.nature);
  for(let i=0;i<6;i++)e('IV'+i).value=m.ivs[i]??'';
  e('Original').disabled=!s.baseline;
 }
 function importMon(k,m){
  const s=state[k],a=data.accounts.find(x=>x.account===s.account);
  s.mode='owned';s.ownedKey=m.key;
  let p=matching(m);
  // Prefer the actual catalog when the referenced historical form cannot be resolved.
  if(!p&&data.game.length&&matching(m,data.game)){
   $('labBase').value='game';changeBase();p=matching(m);
  }
  s.mon={id:p?.id||'',level:m.level,ivs:[...m.ivs],nature:m.nature,shiny:m.shiny,starSign:m.starSign};
  s.baseline=copy(s.mon);s.origin={dex:m.dex,form:m.form,name:(a?.name||'Conta')+' · '+m.name,at:a?.observedAt??null};
  syncSide(k);schedule();
 }
 function changeBase(){
  if(!data)return;
  const old=previousBase==='game'?data?.game:data?.reference;
  const next=$('labBase').value;previousBase=next;
  if($('labModel').value==='engine'&&next!=='game')$('labModel').value='estimate';
  for(const s of state){
   const p=entryFor(s.mon.id,old||[])||s.origin;
   s.mon.id=matching(p)?.id||'';
   if(s.baseline){const b=entryFor(s.baseline.id,old||[])||s.origin;s.baseline.id=matching(b)?.id||'';}
  }
  state.forEach((_,k)=>syncSide(k));updateMode();schedule();
 }
 function updateMode(){
  const o=currentOptions();
  $('labBonus').disabled=o.model!=='custom';$('labRounding').disabled=o.model==='engine';
  if(o.model!=='custom')$('labBonus').value=o.model==='classic'?0:5;
  const messages={engine:'Motor do jogo: usa o cálculo de atributos já integrado ao Deck. Bônus e arredondamento do jogo.',estimate:'Hipótese original: +5% somente com IV 186/186; Shiny 1,5×.',common:'Hipótese: +5% somente em Pokémon comuns.',all:'Modelo anterior: +5% para todos.',classic:'Modelo clássico sem bônus extra, mantendo natureza e Shiny.',custom:'Bônus experimental informado manualmente.'};
  $('labNotice').textContent=messages[o.model]+(o.model!=='engine'?' Resultados estimados; não incluem efeitos adicionais do jogo.':'');
 }
 function example(dex,level,rai=false){
  if(!data)return;
  $('labModel').value='estimate';$('labBase').value='gen4';$('labRounding').value='floor';previousBase='gen4';
  const p=data?.reference.find(x=>x.dex===dex&&!x.form);
  for(let k=0;k<2;k++){const s=state[k];s.mode='manual';s.origin=null;s.baseline=null;s.ownedKey='';s.mon={id:p?.id||'',level,ivs:rai?[30,4,24,31,22,27]:Array(6).fill(31),nature:rai?'Modest':'Serious',shiny:rai?k===0:k===1};$(id(k,'Find')).value='';$(id(k,'Gen')).value='';syncSide(k);}
  updateMode();schedule();
 }
 function clearOutput(k,message){
  const e=n=>$(id(k,n));
  for(let i=0;i<6;i++){e('Stat'+i).textContent='—';e('Base'+i).textContent='—';e('Weight'+i).textContent='';}
  e('IVTotal').textContent='—';e('IVPercent').textContent='';e('Total').textContent='—';e('Growth').textContent='';e('Evaluation').textContent=message||'Aguardando cálculo.';
 }
 function renderSide(k,out){
  const e=n=>$(id(k,n)),s=state[k];e('Variant').textContent=s.mon.shiny?'✦ Shiny':'Comum';
  if(!out?.result){clearOutput(k,out?.error||'Aguardando cálculo.');return;}
  const r=out.result,v=r.evaluation,w=v.profiles[v.role]?.weights;
  for(let i=0;i<6;i++){e('Stat'+i).textContent=fmt(r.stats[i]);e('Base'+i).textContent=fmt(r.base[i]);e('Weight'+i).textContent=w?'Peso '+w[i]+'%':'';}
  e('IVTotal').textContent=v.total+'/186';e('IVPercent').textContent=fmt(v.total/186*100)+'% dos IVs';e('Total').textContent=fmt(r.total);
  const b=out.baseline,delta=b?r.total-b.total:null;
  e('Growth').textContent=b?'Original Nv. '+b.level+': '+fmt(b.total)+' · '+(delta>=0?'+':'')+fmt(delta)+' ('+(delta>=0?'+':'')+fmt(b.total?delta/b.total*100:0)+'%)':out.baselineError?'Original: '+out.baselineError:'Soma dos seis atributos';
  const score=el('b',(roles[v.role]||'—')+' · '+fmt(v.score)+'% · '+(tiers[v.tier]||'Sem avaliação'));
  const detail=el('div','IV útil '+fmt(v.ivScore)+'% · natureza '+(v.natureAdjustment>=0?'+':'')+fmt(v.natureAdjustment)+' pt'+(r.bonus===null?'':' · bônus +'+fmt(r.bonus)+'%'));
  const ps=el('div',Object.entries(v.profiles).map(([key,p])=>(roles[key]||key)+' '+fmt(p?.score)+'%'+(p?.eligible?'':'*')).join(' · '));ps.title='* Perfil hipotético, não recomendado.';
  e('Evaluation').replaceChildren(score,detail,ps);
 }
 function renderComparison(){
  const a=last?.results[0]?.result,b=last?.results[1]?.result,chart=$('labChart');
  if(!a||!b){$('labWinner').textContent='Preencha os dois Pokémon para comparar.';chart.replaceChildren();return;}
  const d=b.total-a.total;$('labWinner').textContent=d===0?'Empate no total':(d>0?'B':'A')+' tem '+fmt(Math.abs(d))+' pontos a mais';
  const max=Math.max(1,...a.stats,...b.stats);
  chart.replaceChildren(...labels.map((l,i)=>{
   const row=el('div',undefined,'lab-chart-row'),bars=el('div');
   for(const r of [a,b]){const line=el('div',undefined,'lab-bar-row'),track=el('div',undefined,'lab-track'),bar=el('i');bar.style.width=r.stats[i]/max*100+'%';track.append(bar);line.append(track,el('span',fmt(r.stats[i])));bars.append(line);}
   const delta=b.stats[i]-a.stats[i];row.append(el('span',l),bars,el('span',(delta>0?'+':'')+fmt(delta),'lab-delta'));return row;
  }));
 }
 function schedule(){
  if(!active||!data)return;
  clearTimeout(timer);const request=++seq;last=null;$('labCopy').disabled=true;$('labWinner').textContent='Calculando…';$('labChart').replaceChildren();state.forEach((_,k)=>clearOutput(k,'Calculando…'));
  timer=setTimeout(async()=>{try{
   const r=await sky.deck('pokemon-lab-simulate',{options:currentOptions(),sides:state.map(s=>({mon:copy(s.mon),baseline:copy(s.baseline)}))});
   if(!active||request!==seq)return;if(!r.ok)throw Error(r.error);
   last=r.data;state.forEach((_,k)=>renderSide(k,last.results[k]));renderComparison();$('labCopy').disabled=!last.results.some(x=>x.result);$('labFeedback').textContent='';
  }catch(e){if(request===seq&&active){state.forEach((_,k)=>clearOutput(k,e.message));$('labWinner').textContent='Cálculo indisponível';$('labFeedback').textContent=e.message;}}},180);
 }
 async function refresh(){
  const request=++loadSeq;
  try{
   $('labFeedback').textContent='Lendo coleção e catálogo…';
   const result=await sky.deck('pokemon-lab-data');if(request!==loadSeq||!active)return;if(!result.ok)throw Error(result.error);
   data=result.data;
   const engineOpt=[...$('labModel').options].find(o=>o.value==='engine'),gameOpt=[...$('labBase').options].find(o=>o.value==='game');
   engineOpt.disabled=!data.engineReady;gameOpt.disabled=!data.game.length;
   if(initial){
    initial=false;$('labBase').value=data.game.length?'game':'gen4';previousBase=$('labBase').value;$('labModel').value=data.engineReady&&data.game.length?'engine':'estimate';
    const p=currentList().find(x=>x.dex===230&&!x.form)||currentList()[0];
    state.forEach(s=>{s.mon.id=p?.id||'';});
    state.forEach((_,k)=>syncSide(k));
    const a=data.accounts.find(a=>a.mons.some(m=>matching(m)&&m.level&&m.nature&&m.ivs.every(Number.isInteger)))||data.accounts.find(a=>a.mons.length);
    if(a){state[0].account=a.account;const m=a.mons.find(m=>matching(m)&&m.level&&m.nature&&m.ivs.every(Number.isInteger))||a.mons[0];importMon(0,m);state[1].mon=copy(state[0].mon);state[1].baseline=copy(state[0].baseline);state[1].origin=state[0].origin?{...state[0].origin}:null;}
   }
   if(!data.engineReady&&$('labModel').value==='engine')$('labModel').value='estimate';
   state.forEach((_,k)=>syncSide(k));updateMode();schedule();
  }catch(e){if(request===loadSeq&&active)$('labFeedback').textContent='Falha ao ler dados: '+e.message;}
 }
 let rosterBusy=false;
 async function pollRoster(){
  if(!active||!data||rosterBusy||window.DeckPerformance?.pauseVisuals()||root.contains(document.activeElement))return;
  rosterBusy=true;const request=loadSeq;
  try{const r=await sky.deck('pokemon-lab-roster',{version:data.rosterVersion});if(!active||request!==loadSeq||!r.ok)return;
   data.rosterVersion=r.data.version;
   if(r.data.accounts){data.accounts=r.data.accounts;state.forEach((s,k)=>{options($(id(k,'Account')),data.accounts.map(a=>[a.account,a.name]),s.account);ownedOptions(k);});}
  }catch{}finally{rosterBusy=false;}
 }
 setInterval(pollRoster,8000);
 buildCards();
 $('labModel').onchange=()=>{if($('labModel').value==='engine'&&data?.game.length&&$('labBase').value!=='game'){$('labBase').value='game';changeBase();return;}updateMode();schedule();};
 $('labBase').onchange=changeBase;$('labBonus').oninput=$('labRounding').onchange=schedule;
 $('labRefresh').onclick=refresh;
 $('labKing').onclick=()=>example(230,69);$('labPrime').onclick=()=>example(57,78);$('labRaichu').onclick=()=>example(26,155,true);
 $('labCopy').onclick=async()=>{
  if(!last)return;
  const t=last.results.map((x,k)=>{const r=x.result;if(!r)return (k?'B':'A')+' · '+x.error;return (k?'B':'A')+' · '+r.name+(r.form?' · '+r.form:'')+' · Nv. '+r.level+' · '+(r.shiny?'Shiny':'Comum')+' · '+r.nature+'\nIV '+r.evaluation.total+'/186 · '+roles[r.evaluation.role]+' '+fmt(r.evaluation.score)+'%\n'+labels.map((l,i)=>l+': '+fmt(r.stats[i])+' (IV '+r.evaluation.ivs[i]+')').join('\n')+'\nTotal: '+fmt(r.total);}).join('\n\n')+'\nModelo: '+$('labModel').selectedOptions[0].textContent+' | Base: '+$('labBase').selectedOptions[0].textContent;
  try{await navigator.clipboard.writeText(t);$('labFeedback').textContent='Comparação copiada.';}catch{$('labFeedback').textContent=t;}
 };
 window.PokemonLabUI={view(show){root.hidden=!show;active=!!show;if(show){void refresh();}else{clearTimeout(timer);seq++;loadSeq++;}},engineChanged(){if(active)void refresh();}};
})();
