'use strict';
(()=>{
 const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
 const colors=['#a89afb','#60cfbb','#f3b66a','#ed8fb6'];
 const metrics={money:'Dinheiro',gems:'Gemas',diamonds:'Diamantes',xp:'XP acumulado',level:'Nível'};
 const fmt=v=>Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:1}):'—';
 const short=v=>!Number.isFinite(v)?'—':Math.abs(v)>=1e9?(v/1e9).toLocaleString('pt-BR',{maximumFractionDigits:1})+' bi':Math.abs(v)>=1e6?(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi':Math.abs(v)>=1e3?(v/1e3).toLocaleString('pt-BR',{maximumFractionDigits:1})+' mil':fmt(v);
 const signed=v=>Number.isFinite(v)?(v>0?'+':'')+fmt(v):'—';
 const stamp=v=>Number.isFinite(v)?new Date(v).toLocaleString('pt-BR'):'Sem leitura';
 const cover=o=>o.known+'/'+o.selected+' contas com dados';
 const name=m=>m?.dex?(species(m.dex)?.name||'#'+m.dex):'—';
 const coinLabel=(k,v)=>v===null||v===undefined?'—':(k==='money'?'₽ ':'')+fmt(v);
 const selected=()=>({account:+$('dbAccount').value||null,days:+$('dbDays').value||7});
 let active=false,busy=false,seq=0,data=null,allNames=new Map(),queued=false;
 function tile(label,value,sub){const b=el('div',undefined,'db-metric');b.append(el('span',label),el('strong',value),el('small',sub));return b;}
 function pair(label,value,sub){const b=el('div',undefined,'db-pair');b.append(el('span',label));const v=el('div');v.append(el('strong',value));if(sub)v.append(el('small',sub));b.append(v);return b;}
 function goAccount(i){go('contas');setLayout('focus',i-1);}
 function account(a){
  const card=el('article',undefined,'db-account');card.style.setProperty('--acc',colors[a.account-1]);
  const hd=el('div',undefined,'db-card-head'),tit=el('div');const h=el('h3',a.name);tit.append(el('span','CONTA '+String(a.account).padStart(2,'0'),'db-kicker'),h);const st=el('span',a.connected?'Online':a.loaded?'Aberta · '+a.status:'Fechada','db-status'+(a.connected?' db-status--online':''));hd.append(tit,st);card.append(hd);
  const l=el('div',undefined,'db-level'),sprite=el('div',undefined,'db-mon-sprite');if(a.lead?.dex){const img=el('img');img.alt='';img.src=monUrl(a.lead.dex,a.lead.shiny);sprite.append(img);}else sprite.append(el('span','?'));
  const info=el('div',undefined,'db-level-info');info.append(el('strong','Nv. '+fmt(a.level)),el('span',(a.lead?.shiny?'✦ ':'')+name(a.lead)+(a.lead?' · Nv. '+fmt(a.lead.level):'')));l.append(sprite,info);card.append(l);
  const progress=el('div',undefined,'db-progress');const bar=el('div');bar.style.width=(Number.isFinite(a.progress)?Math.max(0,Math.min(100,a.progress)):0)+'%';progress.append(bar);card.append(progress,el('small',Number.isFinite(a.progress)?fmt(a.progress)+'% do nível · '+stamp(a.trainerAt):'XP do nível indisponível · '+stamp(a.trainerAt),'muted'));
  const balance=el('div',undefined,'db-balance');for(const k of ['money','gems','diamonds']){const v=a.coins[k],c=el('div',undefined,'db-coin');c.append(el('span',metrics[k]),el('strong',coinLabel(k,v?.value)),el('small',v?stamp(v.at)+(v.source==='legacy'?' · cache anterior':''):'Sem leitura'));balance.append(c);}card.append(balance);
  const col=el('div',undefined,'db-collection');for(const [k,v] of [['Coleção',a.collection.total],['Shiny',a.collection.shiny],['IV 186',a.collection.perfect]]){const b=el('div');b.append(el('strong',fmt(v)),el('span',k));col.append(b);}card.append(col,el('small','Time '+fmt(a.collection.team)+' · Caixa '+fmt(a.collection.box)+' · IV lido '+fmt(a.collection.ivKnown)+' · '+stamp(a.collection.at),'muted'));
  const team=el('div',undefined,'db-team');for(const m of a.team){if(!m?.dex)continue;const img=el('img');img.alt=name(m);img.title=(m.shiny?'Shiny ':'')+name(m)+' Nv. '+fmt(m.level);img.src=monUrl(m.dex,m.shiny);team.append(img);}if(a.team.length)card.append(team);
  const bottom=el('div',undefined,'db-account-bottom');bottom.append(pair('Última Hunt',a.hunt?.name||'—',a.hunt?stamp(a.hunt.at):'Sem leitura'),pair('XP/h',a.hunt?.recent?short(a.hunt.rate):'—',a.hunt?.recent?'Média observada':'Sem leitura recente'),pair('Ovos prontos',fmt(a.eggs?.ready),a.eggs?'Total: '+fmt(a.eggs.n):null),pair('Lives ao vivo',fmt(a.lives)));card.append(bottom);
  const btn=el('button','Ver conta no jogo','ghost db-open');btn.onclick=()=>goAccount(a.account);card.append(btn);return card;
 }
 function makeCell(tag,value,title,cls){const e=el(tag,value,cls);if(title)e.title=title;return e;}
 function changeCell(p){return makeCell('td',signed(p?.value),p?.samples?fmt(p.samples)+' amostras · '+stamp(p.firstAt)+' → '+stamp(p.lastAt):'Sem amostras',Number.isFinite(p?.value)?p.value>0?'db-positive':p.value<0?'db-negative':'':'muted');}
 function render(){
  if(!data)return;for(const a of data.accounts)allNames.set(a.account,a.name);
  const acc=$('dbAccount'),v=acc.value,opts=[el('option','Todas as contas')];opts[0].value='';for(let i=1;i<=4;i++){const opt=el('option',allNames.get(i)||'Conta '+i);opt.value=String(i);opts.push(opt);}acc.replaceChildren(...opts);acc.value=v;
  const s=data.summary;
  $('dbTime').textContent='Atualizado '+stamp(data.generatedAt)+' · Saldos são últimos valores conhecidos, não necessariamente em tempo real.';
  $('dbFeedback').textContent=data.history.error||'Histórico de saldos: '+fmt(data.history.records)+' amostras · até '+data.history.retentionDays+' dias. Atualização automática a cada 5 s.';
  $('dbMetrics').replaceChildren(tile('Contas conectadas',s.online+' / '+s.selected,s.loaded+' abertas · '+s.lives+' lives'),tile('Dinheiro total',s.coins.money.value===null?'—':'₽ '+short(s.coins.money.value),cover(s.coins.money)),tile('Gemas',short(s.coins.gems.value),cover(s.coins.gems)),tile('Diamantes',short(s.coins.diamonds.value),cover(s.coins.diamonds)),tile('Pokémon',fmt(s.collection.total.value),cover(s.collection.total)),tile('Shinies',fmt(s.collection.shiny.value),cover(s.collection.shiny)+' · '+fmt(s.collection.perfect.value)+' IV 186 conhecidos'),tile('XP/h observado',short(s.huntRate.value),cover(s.huntRate)+' · últimas Hunts'),tile('XP no período',short(s.xpGain.value),cover(s.xpGain)+' · '+fmt(s.captures)+' capturas lidas'));
  $('dbAccounts').replaceChildren(...data.accounts.map(account));
  const rank=data.accounts.filter(a=>a.hunt?.recent&&Number.isFinite(a.hunt.rate)).sort((a,b)=>b.hunt.rate-a.hunt.rate);
  const max=Math.max(1,...rank.map(a=>a.hunt.rate));
  $('dbRank').replaceChildren(...(rank.length?rank.map((a,i)=>{const line=el('div',undefined,'db-rank-row'),h=el('div',undefined,'db-rank-title');h.append(el('b',(i+1)+'. '+a.name),el('strong',short(a.hunt.rate)+' XP/h'));const bar=el('div',undefined,'db-rank-bar'),fill=el('div');fill.style.width=(a.hunt.rate/max*100)+'%';fill.style.background=colors[a.account-1];bar.append(fill);line.append(h,bar,el('small',a.hunt.name||'Hunt sem nome','muted'));return line;}):[el('p','Aguardando informações recentes das Hunts.','empty')]));
  $('dbPerformance').replaceChildren(...data.accounts.map(a=>{const tr=el('tr');tr.append(el('td',a.name),changeCell(a.coinChanges.money),changeCell(a.coinChanges.gems),changeCell(a.xpGain),changeCell(a.levelGain),el('td',fmt(a.capture.caught)),el('td',fmt(a.capture.shinyCaught)),el('td',fmt(a.sessions)));return tr;}));
  chart();
 }
 function chart(){
  if(!data)return;const metric=$('dbMetric').value||'money',isCoin=['money','gems','diamonds'].includes(metric);
  const days=[];const d=new Date(data.since);while(+d<=data.generatedAt&&days.length<31){days.push([d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'));d.setDate(d.getDate()+1);}
  const series=data.accounts.map(a=>{const list=isCoin?a.coinDaily[metric]:a.xpDaily;const m=new Map(list.map(p=>[p.date,isCoin?p.value:p[metric]]));return {a,values:days.map(day=>m.get(day)??null)};});
  const values=series.flatMap(r=>r.values).filter(Number.isFinite),c=$('dbChart');
  $('dbChartNote').textContent=metrics[metric]+' · última observação de cada dia · sem preencher dias ausentes';
  $('dbLegend').replaceChildren(...series.map(({a})=>{const l=el('span');const dot=el('i');dot.style.background=colors[a.account-1];l.append(dot,el('span',a.name));return l;}));
  $('dbChartEmpty').hidden=values.length>0;c.hidden=!values.length;
  const head=el('tr');head.append(el('th','Data'),...series.map(({a})=>el('th',a.name)));$('dbSeriesHead').replaceChildren(head);
  $('dbSeriesBody').replaceChildren(...days.map((day,i)=>{const r=el('tr');r.append(el('td',day.slice(8,10)+'/'+day.slice(5,7)),...series.map(s=>el('td',fmt(s.values[i]))));return r;}));
  if(!values.length)return;const ctx=c.getContext('2d');if(!ctx)return;
  const w=c.width,h=c.height,left=86,right=w-24,top=20,bottom=h-35,min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.08,Math.abs(max)*.01,1),lo=Math.max(0,min-pad),hi=max+pad;
  const X=i=>days.length===1?(left+right)/2:left+i*(right-left)/(days.length-1),Y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  ctx.clearRect(0,0,w,h);ctx.font='13px sans-serif';ctx.textBaseline='middle';
  for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,y=Y(v);ctx.strokeStyle='#365164';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.fillStyle='#a6bdcb';ctx.textAlign='right';ctx.fillText(short(v),left-8,y);}
  ctx.textAlign='center';for(let i=0;i<days.length;i++)if(i===0||i===days.length-1||days.length<=7||i%Math.ceil(days.length/7)===0){ctx.fillStyle='#a6bdcb';ctx.fillText(days[i].slice(8,10)+'/'+days[i].slice(5,7),X(i),h-12);}
  for(const s of series){ctx.strokeStyle=colors[s.a.account-1];ctx.fillStyle=colors[s.a.account-1];ctx.lineWidth=2.6;ctx.beginPath();let prev=false;
   s.values.forEach((v,i)=>{if(!Number.isFinite(v)){prev=false;return;}if(prev)ctx.lineTo(X(i),Y(v));else ctx.moveTo(X(i),Y(v));prev=true;});ctx.stroke();
   s.values.forEach((v,i)=>{if(Number.isFinite(v)){ctx.beginPath();ctx.arc(X(i),Y(v),3.7,0,Math.PI*2);ctx.fill();}});
  }
 }
 async function call(action,p){const r=await sky.deck(action,p);if(!r.ok)throw Error(r.error);return r.data;}
 async function refresh(){if(!active)return;if(busy){queued=true;return;}busy=true;const id=++seq;try{const q=await call('dashboard-query',selected());if(id===seq&&active){data=q;render();}}catch(e){$('dbFeedback').textContent=e.message;}finally{busy=false;if(queued){queued=false;void refresh();}}}
 function changed(){++seq;void refresh();}
 $('dbAccount').onchange=changed;$('dbDays').onchange=changed;$('dbRefresh').onclick=changed;$('dbMetric').onchange=chart;
 $('dbExport').onclick=async()=>{try{$('dbFeedback').textContent=await call('dashboard-export',selected())?'Dashboard exportado.':'Exportação cancelada.';}catch(e){$('dbFeedback').textContent=e.message;}};
 window.DashboardUI={tab(t){active=t==='dashboard';if(active)void refresh();else ++seq;}};
 setInterval(()=>{if(active&&(!window.DeckPerformance||window.DeckPerformance.allowPoll("dashboard")))void refresh();},5000);
})();
