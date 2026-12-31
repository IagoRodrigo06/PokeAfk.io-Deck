'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {CollectionIntel,evaluate,validIVs}=require('../src/deck/collection-intel');
const sniff=require('../src/lib/sniffer');
const base=(atk,spa)=>({hp:80,atk,def:80,spa,spd:80,spe:80});
const species=[{dex:1,name:'Físico teste',base:base(120,70),forms:['special'],formBases:{special:base(50,140)}},{dex:2,name:'Especial teste',base:base(60,130)},{dex:3,name:'Misto teste',base:base(100,95)}];
const cat={species,natures:['Hardy']};
const mon=(dex,ivs,extra={})=>({dex,lv:100,ivs,...extra});
test('physical and special profiles ignore unused attack IV; mixed-base species choose best profile',()=>{
 const p=evaluate(mon(1,[31,31,31,0,31,31]),species[0],cat);
 assert.equal(p.role,'physical');assert.equal(p.total,155);assert.equal(p.score,100);assert.equal(p.tier,'elite');assert.equal(p.perfect,false);
 const s=evaluate(mon(2,[31,0,31,31,31,31]),species[1],cat);assert.equal(s.role,'special');assert.equal(s.score,100);
 const low=evaluate(mon(1,[31,0,31,31,31,31]),species[0],cat);assert.equal(low.score,60);
 const mix=evaluate(mon(3,[31,31,31,0,31,31]),species[2],cat);
 assert.equal(mix.baseRole,'mixed');assert.equal(mix.role,'physical');assert.equal(mix.score,100);assert.equal(mix.mixedScore,75);
 assert.equal(evaluate(mon(3,[31,31,31,31,31,31]),species[2],cat).role,'mixed');
});
test('Shiny Raichu Modest selects special and keeps total, nature and rarity separate',()=>{
 const raichu={dex:26,name:'Raichu',base:base(90,90)}, catalog={natures:['Hardy','Modest','Adamant']};
 const m=mon(26,[30,4,24,31,22,27],{nature:1,shiny:true});
 const v=evaluate(m,raichu,catalog);
 assert.equal(v.total,138);assert.equal(v.baseRole,'mixed');assert.equal(v.role,'special');
 assert.equal(v.ivScore,90.7);assert.equal(v.score,94.7);assert.equal(v.physicalScore,51.9);assert.equal(v.mixedScore,70.6);
 assert.equal(v.natureAdjustment,4);assert.equal(v.tier,'great');assert.equal(v.priority,true);
 assert.equal(evaluate({...m,shiny:false},raichu,catalog).score,v.score);
 assert.equal(evaluate({...m,nature:0},raichu,catalog).score,90.7);
 assert.equal(evaluate({...m,nature:2},raichu,catalog).score,86.7);
 assert.equal(evaluate({...m,ivs:[30,31,24,31,22,27]},raichu,catalog).specialScore,v.specialScore);
});
test('nature lookup uses catalog names, unknown nature is neutral without pretending to be known',()=>{
 const m=mon(1,[31,31,31,0,31,31],{nature:2});
 const v=evaluate(m,species[0],{natures:['Hardy','Modest','Adamant']});
 assert.equal(v.role,'physical');assert.equal(v.natureAdjustment,4);assert.equal(v.score,100);
 const missing=evaluate(m,species[0],cat);assert.equal(missing.natureKnown,false);assert.equal(missing.natureAdjustment,null);assert.equal(missing.score,100);
 const wrong=evaluate({...m,nature:'Modest'},species[0],cat);assert.equal(wrong.role,'physical');assert.equal(wrong.score,96);
 const balanced=evaluate(mon(3,[31,30,31,29,31,31],{nature:0}),species[2],cat);assert.equal(balanced.role,'mixed');
});
test('unknown, invalid IV and special forms never get invented scores',()=>{
 for(const iv of [null,[31,31,31,31,31,null],[31,31,31,31,31,'31'],[31,31,31,31,31,32],[31,31,31,31,31]])assert.equal(validIVs(iv),null);
 const v=evaluate(mon(1,[31,31,31,31,31,31],{form:'unvalidated',shiny:true}),species[0],cat);assert.equal(v.total,186);assert.equal(v.role,'unknown');assert.equal(v.score,null);assert(v.shiny&&v.perfect);
 assert.equal(evaluate(mon(1,[31,0,31,31,31,31],{form:'special'}),species[0],cat).score,100);
 assert.equal(evaluate(mon(1,[31,31,31,31,31,31]),null,null).total,186);
 assert.equal(evaluate(mon(2,[31,31,31,31,31,null]),species[1],cat).score,null);
});
test('all four slots, UID dedup in one slot, same-species ranking, distinct shiny/forms, refresh and cache invalidation',()=>{
 const full=[31,31,31,31,31,31],p=mon(1,full,{uid:'secret-uid'}),lower=mon(1,[30,21,31,31,31,31],{uid:'low'}),shiny=mon(1,full,{shiny:true,uid:'shiny'});
 const d={accounts:[{name:'Principal'}],teams:{0:{team:[p],box:[p,lower,shiny],at:100},1:{team:[mon(1,full,{uid:'secret-uid'})],box:[],at:101}}};
 let catalog=cat;const c=new CollectionIntel({store:{get:()=>d},catalog:()=>catalog,accounts:()=>[{view:{},wsOpen:true}],now:()=>200});
 let q=c.query();assert.equal(q.accounts.length,4);assert.equal(q.summary.total,4);assert.equal(q.summary.perfect,3);assert.equal(q.summary.shiny,1);
 assert.equal(q.rows.filter(r=>r.bestOfSpecies).length,2);assert.equal(q.rows.find(r=>r.shiny).similar,1);assert(!JSON.stringify(q).includes('secret-uid'));assert.equal(q.accounts[2].hasBox,false);
 d.teams[0]={team:[],box:[lower],at:202};q=c.query();assert.equal(q.summary.total,2);assert.equal(q.accounts[0].observedAt,202);
 catalog=null;assert.equal(c.query().summary.unrated,2);catalog=cat;assert.equal(c.query().summary.unrated,0);
});
test('reads welcome and delta automatically, preserves genuine zero and rejects missing IV',()=>{
 const col={party:[],box:[]};const m=mon(1,[31,31,31,0,31,31],{uid:'a'});
 assert(sniff.updateCollection(col,{t:'welcome',me:{party:[m],box:[]}}));assert.equal(col.party[0].ivs[3],0);
 assert(sniff.updateCollection(col,{t:'me',party:{set:[mon(1,[31,31,31,null,31,31],{uid:'a'})]}}));assert.equal(col.party[0].ivs,null);
 assert.equal(sniff.extractTeam({t:'me',party:[m]})[0].uid,'a');
 assert(sniff.updateCollection(col,{t:'me',party:{del:['a']},box:{set:[m]}}));assert.equal(col.party.length,0);assert.equal(col.box.length,1);
});
test('large collection has complete coverage, no rendering-limit truncation',()=>{
 const d={teams:{}};for(let i=0;i<4;i++)d.teams[i]={team:[],box:Array.from({length:650},(_,n)=>mon(1,[31,31,31,0,31,31],{uid:n})),at:1};
 const c=new CollectionIntel({store:{get:()=>d},catalog:()=>cat,accounts:()=>[]});assert.equal(c.query().rows.length,2600);assert.equal(c.query().summary.elite,2600);
});
class Node{constructor(){this.children=[];this.value='';this.textContent='';this.style={setProperty(){}};this.hidden=false;}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}}
test('UI automatically loads, filters, paginates, refreshes and stops hidden polling',async()=>{
 const root=path.join(__dirname,'../src/ui'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Node()]));
 const d={teams:{0:{team:[],box:Array.from({length:83},(_,i)=>mon(1,[31,31,31,0,31,31],{uid:i,shiny:i===0})),at:100}}};
 const c=new CollectionIntel({store:{get:()=>d},catalog:()=>cat,accounts:()=>[]});
 nodes.get('ciKind').value='highlights';nodes.get('ciSort').value='score';let calls=[],poll;const window={};
 vm.runInNewContext(fs.readFileSync(path.join(root,'collection-ui.js'),'utf8'),{window,document:{getElementById:id=>nodes.get(id),createElement:()=>new Node()},sky:{deck:async op=>{calls.push(op);return {ok:true,data:op==='collection-query'?c.query():true};}},monUrl:()=>'/sprite.png',setInterval:f=>{poll=f;}});
 const flush=()=>new Promise(r=>setImmediate(r));window.CollectionUI.tab('colecao');await flush();assert.equal(nodes.get('ciRows').children.length,40);assert.equal(nodes.get('ciAccounts').children.length,4);assert.equal(nodes.get('ciMetrics').children.length,5);
 const first=nodes.get('ciRows').children[0];assert.ok(first.children[1].children[0].children.some(x=>x.textContent.includes('Fís. 100%')));
 assert.ok(first.children[4].children.some(x=>x.textContent.includes('natureza não validada')));
 nodes.get('ciNext').onclick();assert.match(nodes.get('ciPage').textContent,/2 de 3/);
 nodes.get('ciKind').value='shiny';nodes.get('ciKind').onchange();assert.equal(nodes.get('ciRows').children.length,1);
 nodes.get('ciSearch').value='inexistente';nodes.get('ciSearch').oninput();assert.equal(nodes.get('ciRows').children.length,0);assert.equal(nodes.get('ciEmpty').hidden,false);
 await nodes.get('ciExport').onclick();assert.equal(calls.at(-1),'collection-export');d.teams[0]={team:[],box:[],at:200};poll();await flush();assert.equal(nodes.get('ciRows').children.length,0);
 window.CollectionUI.tab('contas');const count=calls.length;poll();await flush();assert.equal(calls.length,count);
});
