'use strict';
(()=>{
 const $=id=>document.getElementById(id),v=id=>$(id).value,txt=(id,t)=>{$(id).textContent=t;};
 const fmt=(n,d=0)=>Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:d}):'—';
 const stamp=t=>Number.isFinite(t)&&t>0?new Date(t).toLocaleString('pt-BR'):'sem horário';
 const duration=h=>!Number.isFinite(h)?'—':h===0?'0 h':h<1?Math.max(1,Math.ceil(h*60))+' min':fmt(h,1)+' h';
 let active=false,mode='auto',account=0,targets={},manualTarget='',seeded=false,signature='';
 try{const saved=JSON.parse(localStorage.getItem('deck-level-goals-v1')||'{}');if(saved&&typeof saved==='object')targets=saved;}catch{}
 const persist=()=>{try{localStorage.setItem('deck-level-goals-v1',JSON.stringify(targets));}catch{}};
 const names=()=>Array.from({length:4},(_,i)=>S.accounts.find(a=>a.i===i)?.name||S.store?.accounts?.[i]?.name||('Conta '+(i+1)));
 const acc=()=>S.accounts.find(a=>a.i===account);
 const curve=()=>Array.isArray(S.curve)?S.curve:[];
 function trainer(){const a=acc();if(a?.game?.kind&&a.game.kind!=='pokeafk')return null;const t=a?.trainer;return Number.isInteger(t?.lv)&&Number.isSafeInteger(t?.xp)?{lv:t.lv,xp:t.xp,at:a.trainerAt,online:a.status==='online'&&a.ws===true}:null;}
 function targetDefault(){const t=trainer();return t&&t.lv<curve().length?String(Math.min(curve().length,Math.floor(t.lv/10)*10+10)):'';}
 function fillAccounts(){const nn=names(),key=JSON.stringify(nn);if(key!==signature){signature=key;const options=nn.map((n,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=n;return o;});$('lgAccount').replaceChildren(...options);$('lgAccount').value=String(account);}}
 function copyAccount(){const t=trainer();if(!t)return false;$('lgKind').value='trainer';$('lgCurrent').value=String(t.lv);$('lgProgressMode').value='total';$('lgProgress').value=String(t.xp);$('lgTrainer').value=String(t.lv);seeded=true;return true;}
 function setMode(m){if(m===mode)return;if(mode==='auto'){targets[account]=v('lgTarget');persist();}else manualTarget=v('lgTarget');mode=m;if(m==='manual'){if(!seeded)copyAccount();$('lgTarget').value=manualTarget||targets[account]||targetDefault();}else $('lgTarget').value=targets[account]||targetDefault();render();}
 function clear(){for(const id of ['lgRemaining','lgTime','lgDays','lgHourly','lgNext','lgLevelProgress'])txt(id,'—');txt('lgHeading','Aguardando dados');txt('lgTotal','');$('lgBar').style.width='0%';$('lgPoints').replaceChildren();}
 function render(){
  if(!active)return;fillAccounts();
  const auto=mode==='auto',a=acc(),tr=trainer(),pokemon=!auto&&v('lgKind')==='pokemon',c=curve();
  if(auto&&!v('lgTarget')&&!Object.prototype.hasOwnProperty.call(targets,account))$('lgTarget').value=targetDefault();
  $('lgModes').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode));
  $('lgManual').hidden=auto;$('lgAutoInfo').hidden=!auto;$('lgTrainerWrap').hidden=!pokemon;$('lgRateSourceWrap').hidden=!auto;
  $('lgProgressMode').querySelector('option[value="total"]').disabled=pokemon;
  if(pokemon&&v('lgProgressMode')==='total'){$('lgProgressMode').value='percent';$('lgProgress').value='';}
  $('lgCurrent').min=pokemon?'226':'1';$('lgCurrent').max=pokemon?'1000':String(c.length||1001);$('lgTarget').max=pokemon?'1000':String(c.length||1001);
  txt('lgProgressLabel',({percent:'Progresso (%)',within:'XP ganho neste nível',total:'XP total acumulado'})[v('lgProgressMode')]);
  const manualRate=!auto||v('lgRateSource')==='manual';$('lgRateFields').hidden=!manualRate;
  txt('lgAutoInfo',tr?'Nv. '+tr.lv+' · '+fmt(tr.xp)+' XP total · '+(tr.online?'Conta conectada':'Última leitura (conta não conectada)')+' · '+stamp(tr.at):'Aguardando nível e XP total recebidos da conta. Abra o jogo ou use o modo manual.');
  $('lgCopy').disabled=!tr;
  const hunt=a?.hunt, observed=hunt&&Number.isFinite(hunt.xph)&&hunt.xph>0&&hunt.ms>60000, old=observed&&(!tr?.online||!hunt.at||Date.now()-hunt.at>15*60000);
  let rate=manualRate?v('lgRate'):observed?hunt.xph:null;
  txt('lgHint',pokemon?'Use XP/h do próprio Pokémon já com os bônus e penalidades. A meta deve respeitar o nível do treinador; abaixo de 226 falta a curva completa.':auto?'O XP da conta é atualizado pelas mensagens recebidas. A média de Hunt é a última leitura do Analisador, não uma garantia de que a caça continua.':'Informe os valores do treinador. O cálculo atualiza quando você digita.');
  txt('lgRateNote',manualRate?'Ritmo informado':observed?(old?'Última média (pode estar desatualizada)':'Média observada')+' · '+(hunt.name||'Hunt')+' · '+stamp(hunt.at):'Nenhuma Hunt medida');
  txt('lgDayNote',v('lgHours')+' h de farm por dia');
  if(auto&&!tr){clear();txt('lgFeedback','Sem leitura válida de XP da conta selecionada. O modo manual está disponível.');return;}
  const result=window.LevelGoal.calculate(c,{kind:pokemon?'pokemon':'trainer',currentLevel:auto?tr.lv:v('lgCurrent'),targetLevel:v('lgTarget'),progressMode:auto?'total':v('lgProgressMode'),progress:auto?tr.xp:v('lgProgress'),trainerLevel:v('lgTrainer'),xpRate:rate,rateUnit:manualRate?v('lgRateUnit'):'hour',hoursPerDay:v('lgHours')});
  if(!result.ok){clear();txt('lgFeedback',result.message);return;}
  const r=result;
  txt('lgHeading',(pokemon?'Pokémon':auto?names()[account]:'Treinador')+' · Nv. '+r.currentLevel+' → '+r.targetLevel);
  txt('lgRemaining',fmt(r.remaining));txt('lgTime',duration(r.activeHours));txt('lgDays',r.days===null?'—':r.days===0?'0 dias':fmt(r.days,2)+' dias');txt('lgHourly',fmt(r.rate));txt('lgNext',fmt(r.nextRemaining));$('lgBar').style.width=r.percent+'%';txt('lgLevelProgress',fmt(r.percent,2)+'% do nível atual');
  txt('lgTotal',pokemon?'XP restante pela curva equivalente do treinador.':'XP total necessário no nível '+r.targetLevel+': '+fmt(r.targetXp)+' · XP acumulado: '+fmt(r.currentXp)+(r.dayRate?' · XP/dia estimado: '+fmt(r.dayRate):''));
  const rows=r.points.map(p=>{const tr=document.createElement('tr');for(const val of ['Nv. '+p.level,fmt(p.xpLeft),p.days===null?'—':fmt(p.days,2)+' dias']){const td=document.createElement('td');td.textContent=val;tr.append(td);}return tr;});
  $('lgPoints').replaceChildren(...rows);
  txt('lgFeedback',r.reached?'Meta já atingida.':r.rate?(old&&!manualRate?'Tempo estimado com uma leitura antiga. Use ritmo manual se a Hunt mudou.':'Estimativa considerando rendimento constante.'):'XP restante calculado; informe um ritmo positivo para estimar o tempo.');
 }
 $('lgModes').querySelectorAll('button').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 $('lgAccount').onchange=()=>{if(mode==='auto'){targets[account]=v('lgTarget');persist();}account=Number(v('lgAccount'));if(mode==='auto')$('lgTarget').value=targets[account]||targetDefault();render();};
 $('lgCopy').onclick=()=>{copyAccount();render();};
 $('lgTarget').oninput=()=>{if(mode==='auto'){targets[account]=v('lgTarget');persist();}else manualTarget=v('lgTarget');render();};
 $('lgProgressMode').onchange=()=>{$('lgProgress').value='';render();};
 for(const id of ['lgKind','lgTrainer','lgCurrent','lgProgress','lgRateSource','lgRate','lgRateUnit','lgHours'])$(id).oninput=render;
 window.LevelGoalUI={tab(t){active=t==='levels';if(active)render();}};
 setInterval(()=>{if(active&&!window.DeckPerformance?.pauseVisuals())render();},5000);
})();
