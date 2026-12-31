'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
class Node{constructor(){this.children=[];this.options=[];this.value='';this.textContent='';this.style={setProperty(){}};this.hidden=false;}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}}
test('resources tab renders current stock and eggs, filters, settings, notification badge and stops hidden polling',async()=>{
 const src=path.join(__dirname,'../src/ui'),html=fs.readFileSync(path.join(src,'index.html'),'utf8'),nodes=new Map();for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Node());
 assert.match(html,/data-tab="recursos"/);assert.match(html,/resources-ui.js/);
 const a={account:1,name:'Principal',has:true,fresh:true,connected:true,at:Date.now(),totals:{ball:30,heal:80,berry:0,other:1},alerts:1,items:[{key:'afk-ball',name:'AFK Ball',category:'ball',quantity:30,rate:100,hours:.3,level:'critical',decreased:20}],eggs:{total:1,ready:0,waiting:0,incubating:1,next:Date.now()+3600000,at:Date.now()},eggFresh:true};
 const q={generatedAt:Date.now(),accounts:[a],alertCount:1,config:{ball:100,heal:20,berry:10,other:2,hours:2,notify:true}};const calls=[],window={};let poll,badge;
 vm.runInNewContext(fs.readFileSync(path.join(src,'resources-ui.js'),'utf8'),{window,document:{getElementById:id=>nodes.get(id),createElement:()=>new Node()},sky:{deck:async(op,p)=>{calls.push([op,p]);return {ok:true,data:op==='resources-export'?true:q};},onResources:f=>badge=f},setInterval:f=>poll=f,Date});
 window.ResourcesUI.tab('recursos');await new Promise(r=>setImmediate(r));assert.equal(nodes.get('rwMetrics').children.length,4);assert.equal(nodes.get('rwAccounts').children.length,1);assert.equal(nodes.get('rwEggs').children.length,1);assert.equal(nodes.get('rwItems').children.length,1);badge(3);assert.equal(nodes.get('rwBadge').textContent,'3');
 nodes.get('rwBall').value='500';nodes.get('rwBall').oninput();await nodes.get('rwSave').onclick();assert.equal(calls.at(-1)[0],'resources-config');assert.equal(calls.at(-1)[1].ball,500);
 nodes.get('rwSearch').value='potion';nodes.get('rwSearch').oninput();assert.equal(nodes.get('rwItems').children[0].children[0].textContent,'Nenhum item neste filtro.');
 window.ResourcesUI.tab('hunts');const n=calls.length;poll();assert.equal(calls.length,n);
});
