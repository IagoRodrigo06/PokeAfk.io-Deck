'use strict';
(()=>{
 const $=id=>document.getElementById(id),E=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
 const colors=['#a89afb','#60cfbb','#f3b66a','#ed8fb6'],names=new Map();
 const labels={money:'Dinheiro',gems:'Gemas',diamonds:'Diamantes'};
 const fmt=v=>Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:2}):'—';
 const short=v=>!Number.isFinite(v)?'—':Math.abs(v)>=1e6?fmt(v/1e6)+' mi':Math.abs(v)>=1e3?fmt(v/1e3)+' mil':fmt(v);
 const sign=v=>Number.isFinite(v)?(v>0?'+':'')+fmt(v):'—';
 const stamp=v=>Number.isFinite(v)?new Date(v).toLocaleString('pt-BR'):'Sem leitura';
 const cls=v=>v>0?'db-positive':v<0?'db-negative':'';
 const options=()=>({account:+$('fiAccount').value||null,days:+$('fiDays').value||7,coin:$('fiCoin').value||'money'});
 let active=false,busy=false,queued=false,sequence=0;
 function metric(title,value,sub,c){const e=E('div',undefined,'db-metric');e.append(E('span',title),E('strong',value,c),E('small',sub));return e;}
 function pair(title,value,c){const e=E('div',undefined,'fi-pair');e.append(E('span',title),E('strong',value,c));return e;}
 function account(a){
  const e=E('article',undefined,'db-account fi-account');e.style.setProperty('--acc',colors[a.account-1]);
  const h=E('div',undefined,'db-card-head');h.append(E('h3',a.name),E('span',a.connected?'Online':'Sem conexão','db-status'+(a.connected?' db-status--online':'')));e.append(h);
  const b=E('div',undefined,'fi-balance');b.append(E('span','Saldo conhecido'),E('strong',fmt(a.latest?.value)),E('small',stamp(a.latest?.at)));e.append(b);
  e.append(pair('Variação líquida',sign(a.delta),cls(a.delta)),pair('Aumentos',sign(a.increase),'db-positive'),pair('Reduções',Number.isFinite(a.decrease)?sign(-a.decrease):'—','db-negative'),E('small',fmt(a.samples)+' leituras · '+a.gaps+' início(s) de observação','muted'));return e;
 }
 function row(vals){const t=E('tr');for(const v of vals){if(Array.isArray(v))t.append(E('td',v[0],v[1]));else t.append(E('td',v));}return t;}
 function empty(n,message){const t=E('tr'),c=E('td',message,'empty');c.colSpan=n;t.append(c);return t;}
 function render(d){
  for(const a of d.accounts)names.set(a.account,a.name);
  for(const opt of $('fiAccount').options)if(+opt.value&&names.has(+opt.value))opt.textContent=names.get(+opt.value);
  const s=d.summary,n=d.accounts.length,unit=d.coin==='money'?'₽ ':'';
  $('fiStatus').textContent='Observação automática · '+labels[d.coin]+' · '+stamp(d.generatedAt);
  $('fiFeedback').textContent=d.error||'Saldo histórico de até 90 dias. Movimentações detalhadas desde '+stamp(d.trackingSince)+'. Dados coletados mesmo fora desta aba.';
  $('fiMetrics').replaceChildren(metric('Saldo total',unit+short(s.balance),s.balanceCoverage+'/'+n+' contas com saldo'),metric('Variação líquida',sign(s.delta),s.deltaCoverage+'/'+n+' contas com comparação',cls(s.delta)),metric('Aumentos observados',unit+short(s.increase),s.flowCoverage+'/'+n+' contas com intervalos','db-positive'),metric('Reduções observadas',unit+short(s.decrease),s.flowCoverage+'/'+n+' contas com intervalos','db-negative'));
  $('fiAccounts').replaceChildren(...d.accounts.map(account));
  const rank=d.accounts.filter(a=>Number.isFinite(a.delta)).sort((a,b)=>b.delta-a.delta),max=Math.max(1,...rank.map(a=>Math.abs(a.delta)));
  $('fiRank').replaceChildren(...(rank.length?rank.map((a,i)=>{const e=E('div',undefined,'db-rank-row'),h=E('div',undefined,'db-rank-title');h.append(E('b',(i+1)+'. '+a.name),E('strong',sign(a.delta),cls(a.delta)));const track=E('div',undefined,'fi-rank-track'),fill=E('div',undefined,a.delta<0?'fi-rank-neg':'fi-rank-pos');fill.style.width=(Math.abs(a.delta)/max*50)+'%';track.append(fill);e.append(h,track,E('small',a.samples+' leituras · '+stamp(a.firstAt),'muted'));return e;}):[E('p','Aguardando pelo menos duas leituras por conta.','empty')]));
  const daily=d.accounts.flatMap(a=>a.daily.map(r=>({...r,name:a.name}))).sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
  $('fiDaily').replaceChildren(...(daily.length?daily.map(r=>row([r.date.split('-').reverse().join('/'),r.name,fmt(r.last),[sign(r.delta),cls(r.delta)],[fmt(r.increase),'db-positive'],[fmt(r.decrease),'db-negative'],fmt(r.samples)])):[empty(7,'Sem dados diários para este filtro.')]));
  $('fiMoves').replaceChildren(...(d.movements.length?d.movements.map(r=>row([stamp(r.at),names.get(r.account)||'Conta '+r.account,[sign(r.delta),cls(r.delta)],fmt(r.after)])):[empty(4,'Nenhuma mudança de saldo observada neste período.')]));
  $('fiMarketTotals').replaceChildren(pair('Vendas líquidas',fmt(s.marketIncome),'db-positive'),pair('Compras',fmt(s.marketExpense),'db-negative'),pair('Operações identificadas',fmt(s.marketCount)));
  $('fiMarket').replaceChildren(...(d.market.length?d.market.map(r=>row([stamp(r.at),(names.get(r.account)||'Conta '+r.account)+' · '+(r.side==='buy'?'Compra':'Venda')+' · '+r.label,[sign(r.side==='buy'?-r.amount:r.amount),r.side==='buy'?'db-negative':'db-positive']])):[empty(3,'Nenhuma operação com origem confirmada recebida.')]));
  chart(d);
 }
 function chart(d){
  const days=[],dt=new Date(d.since);while(+dt<=d.generatedAt&&days.length<90){days.push([dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('-'));dt.setDate(dt.getDate()+1);}
  const series=d.accounts.map(a=>{const m=new Map(a.daily.map(r=>[r.date,r.last]));return {a,values:days.map(k=>m.get(k)??null)};});
  $('fiLegend').replaceChildren(...series.map(({a})=>{const e=E('span'),dot=E('i');dot.style.background=colors[a.account-1];e.append(dot,E('span',a.name));return e;}));
  const vals=series.flatMap(s=>s.values).filter(Number.isFinite),c=$('fiChart');c.hidden=!vals.length;$('fiChartEmpty').hidden=!!vals.length;if(!vals.length)return;
  const ctx=c.getContext('2d');if(!ctx)return;const w=c.width,h=c.height,l=80,r=w-22,t=20,b=h-35,min=Math.min(...vals),max=Math.max(...vals),pad=Math.max((max-min)*.1,max*.01,1),lo=Math.max(0,min-pad),hi=max+pad;
  const X=i=>days.length===1?(l+r)/2:l+i*(r-l)/(days.length-1),Y=v=>b-(v-lo)/(hi-lo)*(b-t);
  ctx.clearRect(0,0,w,h);ctx.font='13px sans-serif';ctx.textBaseline='middle';ctx.textAlign='right';for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,y=Y(v);ctx.strokeStyle='#365164';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(r,y);ctx.stroke();ctx.fillStyle='#a6bdcb';ctx.fillText(short(v),l-8,y);}
  ctx.textAlign='center';days.forEach((day,i)=>{if(i===0||i===days.length-1||i%Math.ceil(days.length/7)===0){ctx.fillStyle='#a6bdcb';ctx.fillText(day.slice(8,10)+'/'+day.slice(5,7),X(i),h-12);}});
  for(const s of series){ctx.strokeStyle=ctx.fillStyle=colors[s.a.account-1];ctx.lineWidth=2.6;ctx.beginPath();let prev=false;s.values.forEach((v,i)=>{if(!Number.isFinite(v)){prev=false;return;}if(prev)ctx.lineTo(X(i),Y(v));else ctx.moveTo(X(i),Y(v));prev=true;});ctx.stroke();s.values.forEach((v,i)=>{if(Number.isFinite(v)){ctx.beginPath();ctx.arc(X(i),Y(v),3,0,Math.PI*2);ctx.fill();}});}
 }
 async function call(action,p){const r=await sky.deck(action,p);if(!r.ok)throw Error(r.error);return r.data;}
 async function refresh(){if(!active)return;if(busy){queued=true;return;}busy=true;const id=++sequence;try{const d=await call('finance-query',options());if(active&&id===sequence)render(d);}catch(e){$('fiFeedback').textContent=e.message;}finally{busy=false;if(queued){queued=false;void refresh();}}}
 function change(){++sequence;void refresh();}
 for(const id of ['fiAccount','fiDays','fiCoin'])$(id).onchange=change;$('fiRefresh').onclick=change;
 $('fiExport').onclick=async()=>{try{$('fiFeedback').textContent=await call('finance-export',options())?'Financeiro exportado.':'Exportação cancelada.';}catch(e){$('fiFeedback').textContent=e.message;}};
 window.FinanceUI={tab(t){active=t==='financeiro';if(active)void refresh();else ++sequence;}};
 setInterval(()=>{if(active&&(!window.DeckPerformance||window.DeckPerformance.allowPoll('financeiro')))void refresh();},5000);
})();
