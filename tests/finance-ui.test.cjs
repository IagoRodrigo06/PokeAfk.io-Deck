'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
class Node{
 constructor(tag='div'){this.tag=tag;this.children=[];this.options=[];this.value='';this.textContent='';this.style={setProperty(){}};this.hidden=false;this.width=1000;this.height=290;}
 append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true});}
}
test('finance UI renders filters, balances, rank, daily and movements; inactive polling stops',async()=>{
 const src=path.join(__dirname,'../src/ui'),html=fs.readFileSync(path.join(src,'index.html'),'utf8'),nodes=new Map();
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Node());
 assert.match(html,/data-tab="financeiro"/);assert.match(html,/finance-ui.js/);assert.doesNotMatch(html,/data-tab="otimizador"|hunt-optimizer-ui/);
 nodes.get('fiDays').value='7';nodes.get('fiCoin').value='money';
 const now=+new Date(2026,11,29,12),date='2026-12-29';
 const a={account:1,name:'Principal',connected:true,latest:{value:150,at:now},delta:50,increase:80,decrease:30,samples:5,gaps:1,firstAt:now-1000,lastAt:now,daily:[{date,last:150,delta:50,increase:80,decrease:30,samples:5}]};
 const q={coin:'money',generatedAt:now,trackingSince:now,since:now-60000,accounts:[a],summary:{balance:150,delta:50,increase:80,decrease:30,balanceCoverage:1,deltaCoverage:1,flowCoverage:1,marketIncome:180,marketExpense:200,marketCount:2},movements:[{account:1,at:now,delta:50,after:150}],market:[{account:1,at:now,side:'buy',label:'Item',amount:200}]};
 const args=[],window={};let poll;vm.runInNewContext(fs.readFileSync(path.join(src,'finance-ui.js'),'utf8'),{window,document:{getElementById:id=>nodes.get(id),createElement:t=>new Node(t)},sky:{deck:async(a,p)=>{args.push([a,p]);return {ok:true,data:a==='finance-export'?true:q};}},setInterval:fn=>poll=fn,Date,console});
 window.FinanceUI.tab('financeiro');await new Promise(r=>setImmediate(r));
 for(const [id,n] of [['fiMetrics',4],['fiAccounts',1],['fiRank',1],['fiDaily',1],['fiMoves',1],['fiMarket',1]])assert.equal(nodes.get(id).children.length,n,id);
 assert.equal(nodes.get('fiChart').hidden,false);nodes.get('fiDays').value='90';nodes.get('fiDays').onchange();await new Promise(r=>setImmediate(r));assert.equal(args.at(-1)[1].days,90);
 await nodes.get('fiExport').onclick();assert.equal(args.at(-1)[0],'finance-export');window.FinanceUI.tab('hunts');const count=args.length;poll();assert.equal(args.length,count);
});
