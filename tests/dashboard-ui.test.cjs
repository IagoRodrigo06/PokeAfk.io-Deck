'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
class Node{
 constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.textContent='';this.style={setProperty(){}};this.hidden=false;this.width=1000;this.height=260;}
 append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true});}
}
test('Dashboard renders account summaries and delegates filters, charts and account navigation',async()=>{
 const src=path.join(__dirname,'../src/ui'),html=fs.readFileSync(path.join(src,'index.html'),'utf8'),nodes=new Map();
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Node());
 assert(html.includes('data-tab="dashboard"'));assert(html.includes('dashboard-ui.js'));
 nodes.get('dbDays').value='7';nodes.get('dbMetric').value='money';
 const now=+new Date(2026,11,28,12),date='2026-12-28',pair={value:100,known:1,selected:1},chg={value:5,samples:2,firstAt:now-60000,lastAt:now};
 const q={generatedAt:now,since:now-60000,history:{records:2,retentionDays:90},summary:{online:1,selected:1,loaded:1,lives:0,coins:{money:pair,gems:pair,diamonds:pair},collection:{total:pair,shiny:pair,perfect:pair},huntRate:pair,xpGain:pair,captures:1},accounts:[{account:1,name:'Principal',connected:true,loaded:true,level:50,progress:22,lead:{dex:26,level:50},team:[{dex:26,level:50}],collection:{total:1,shiny:0,perfect:1,team:1,box:0,ivKnown:1,at:now},coins:{money:{value:100,at:now},gems:null,diamonds:null},coinChanges:{money:chg,gems:chg},coinDaily:{money:[{date,at:now,value:100}],gems:[],diamonds:[]},xpDaily:[{date,at:now,xp:1000,level:50}],hunt:{recent:true,rate:10000,name:'Rota',at:now},xpGain:chg,levelGain:chg,capture:{caught:1,shinyCaught:0},sessions:1,lives:0}]};
 let args=[],nav=[];const window={};const ctx={window,document:{getElementById:id=>nodes.get(id),createElement:t=>new Node(t)},sky:{deck:async(a,p)=>{args.push([a,p]);return {ok:true,data:q};}},species:()=>({name:'Raichu'}),monUrl:()=>'/sprite.png',go:t=>nav.push(t),setLayout:(...a)=>nav.push(a),setInterval(){},Date,console};
 vm.runInNewContext(fs.readFileSync(path.join(src,'dashboard-ui.js'),'utf8'),ctx);
 window.DashboardUI.tab('dashboard');await new Promise(r=>setImmediate(r));assert.equal(nodes.get('dbMetrics').children.length,8);assert.equal(nodes.get('dbAccounts').children.length,1);assert.equal(nodes.get('dbRank').children.length,1);assert.equal(nodes.get('dbSeriesBody').children.length,1);
 const card=nodes.get('dbAccounts').children[0];card.children.at(-1).onclick();assert.equal(nav[0],'contas');assert.equal(nav[1][0],'focus');
 nodes.get('dbDays').value='30';nodes.get('dbDays').onchange();await new Promise(r=>setImmediate(r));assert.equal(args.at(-1)[1].days,30);
 nodes.get('dbMetric').value='xp';nodes.get('dbMetric').onchange();assert.equal(nodes.get('dbChart').hidden,false);
});
