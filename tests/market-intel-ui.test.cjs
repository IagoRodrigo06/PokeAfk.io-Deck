'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
class Node{
 constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.textContent='';this.style={};this.hidden=false;this.checked=false;}
 append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}get firstChild(){return this.children[0];}
}
test('Inteligência subview requests data and renders result, controls, history',async()=>{
 const src=path.join(__dirname,'../src/ui'),html=fs.readFileSync(path.join(src,'index.html'),'utf8'),nodes=new Map();
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Node());
 assert(html.includes('data-v="intel"'));assert(html.includes('market-intel-ui.js'));
 for(const [k,v] of Object.entries({miKind:'mon',miCurrency:'price',miDays:'14',miDiscount:'30',miShiny:'any',miProfile:'any'}))nodes.get(k).value=v;
 let calls=0;const filters={kind:'mon',currency:'price',discount:30,days:14,profile:'any'},config={enabled:false,filters};
 const result={status:{records:6,retention:30,config},filters,active:1,qualified:1,opportunities:1,rows:[{dex:26,shiny:false,lv:100,iv:186,ivs:[31,31,31,31,31,31],priceValue:1000,reference:10000,discount:90,peerCount:5,confidence:'moderada',account:1,seenAt:1}],catalog:[{dex:26,item:null}],daily:[],variants:[],summary:null};
 const document={getElementById:id=>nodes.get(id),createElement:t=>{const n=new Node(t);Object.defineProperty(n,'id',{set(id){nodes.set(id,n);}});return n;},querySelectorAll:()=>[]};
 const window={};const ctx={document,window,S:{catalog:{species:[{dex:26,name:'Raichu'}]}},species:d=>({name:d===26?'Raichu':'Outro'}),itemInfo:k=>({name:k}),sky:{deck:async(a,p)=>{calls++;return {ok:true,data:result};},onIntelHit(){}},setInterval(){},confirm:()=>true,Date,console};
 vm.runInNewContext(fs.readFileSync(path.join(src,'market-intel-ui.js'),'utf8'),ctx);
 window.MarketIntelUI.view('intel');window.MarketIntelUI.tab('radar');await new Promise(r=>setImmediate(r));
 assert.equal(calls,1);assert.equal(nodes.get('miMetrics').children.length,4);assert.equal(nodes.get('miRows').children.length,1);assert.equal(nodes.get('miRows').children[0].children[0].children[0].textContent,'Raichu');
 nodes.get('miProfile').value='special';nodes.get('miProfile').onchange();assert.equal(nodes.get('miIv3').value,29);assert.equal(nodes.get('miIv5').value,25);
 nodes.get('miOnly').checked=true;nodes.get('miOnly').onchange();assert.equal(nodes.get('miRows').children.length,1);
});
