'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ResourceWatch,eggInfo}=require('../src/deck/resources');
const MIN=60000,H=60*MIN;
function fixture(){let now=+new Date(2026,11,29,12),state={accounts:[{name:'Principal'},{name:'Alt 01'},{},{}]},online=[true,true,false,false];const store={get:()=>state,set:(k,v)=>state[k]=v};let watch=new ResourceWatch({store,accounts:()=>online.map(ws=>({loaded:ws,ws})),now:()=>now});
 return {get w(){return watch},time:()=>now,advance:n=>now+=n,state,online,restart(){watch=new ResourceWatch({store,accounts:()=>online.map(ws=>({loaded:ws,ws})),now:()=>now});}};}
test('no false zero on unread account or never observed stock; complete bag detects depletion',()=>{
 const x=fixture();assert.equal(x.w.query().accounts[0].totals.ball,null);x.w.observe(0,{'afk-ball':200,potion:5,'golden-candy':1});let a=x.w.query().accounts[0];assert.equal(a.totals.ball,200);assert.equal(a.alerts,1);assert.equal(a.items.find(r=>r.key==='golden-candy').level,'ok');assert(!a.items.some(r=>r.key==='poke-ball'));
 x.advance(MIN);x.w.observe(0,{'golden-candy':1});a=x.w.query().accounts[0];assert.equal(a.items.find(r=>r.key==='afk-ball').quantity,0);assert.equal(a.items.find(r=>r.key==='afk-ball').level,'critical');assert.equal(a.alerts,2);
});
test('rate measured only with two decreases and ten minutes; replenishment is not consumption; gaps invalidate',()=>{
 const x=fixture();x.w.observe(0,{'afk-ball':1000});x.advance(5*MIN);x.w.observe(0,{'afk-ball':900});assert.equal(x.w.query().accounts[0].items[0].rate,null);
 x.advance(5*MIN);x.w.observe(0,{'afk-ball':800});let r=x.w.query().accounts[0].items[0];assert.equal(r.rate,1200);assert.equal(r.hours,800/1200);assert.equal(r.level,'low');
 x.advance(5*MIN);x.w.observe(0,{'afk-ball':1300});r=x.w.query().accounts[0].items[0];assert.equal(r.rate,800);assert.equal(r.decreased,200);
 x.w.gap(0);assert.equal(x.w.query().accounts[0].items[0].rate,null);x.advance(MIN);x.w.observe(0,{'afk-ball':100});assert.equal(x.w.query().accounts[0].items[0].rate,null);assert.equal(x.w.query().accounts[0].items[0].decreased,0);
});
test('alerts grouped, no spam, recovery re-arms, background cache never emits stale alerts',()=>{
 const x=fixture();x.w.observe(0,{'afk-ball':50,potion:3});let r=x.w.poll();assert.equal(r.notices.length,1);assert.equal(r.notices[0].items.length,2);assert.equal(x.w.poll().notices.length,0);
 x.advance(6*MIN);x.w.observe(0,{'afk-ball':500,potion:100});x.w.poll();x.advance(MIN);x.w.observe(0,{'afk-ball':20,potion:100});assert.equal(x.w.poll().notices.length,1);
 x.advance(31*MIN);assert.equal(x.w.query().alertCount,1);assert.equal(x.w.query().accounts[0].items.find(r=>r.key==='afk-ball').rate,null);x.w.gap(0);assert.equal(x.w.query().alertCount,0);assert.equal(x.w.poll().notices.length,0);x.restart();assert.equal(x.w.query().accounts[0].items.find(r=>r.key==='afk-ball').quantity,20);assert.equal(x.w.poll().notices.length,0);
 x.w.reset(0);x.restart();assert.equal(x.w.query().accounts[0].has,false);
});
test('optional config and miscellaneous alerts after observed reduction; separate accounts',()=>{
 const x=fixture();x.w.configure({notify:false,ball:0,hours:0,other:2});x.w.observe(0,{'afk-ball':1,'golden-candy':10});x.w.observe(1,{'afk-ball':1000});assert.equal(x.w.query().alertCount,0);
 x.advance(MIN);x.w.observe(0,{'afk-ball':1,'golden-candy':1});assert.equal(x.w.query().alertCount,1);assert.equal(x.w.poll().notices.length,0);assert.equal(x.w.query().accounts[1].totals.ball,1000);
});
test('egg inventory includes waiting, ready, unknown and mystery with independent freshness',()=>{
 const x=fixture(),now=x.time();x.w.observeEggs(0,{eggs:[{id:'1',inc:null},{id:'2',inc:'fast-incubator',incAt:now-13*H},{id:'3',inc:'unknown',incAt:now-H}],incubator:{at:now-47*H}});
 const a=x.w.query().accounts[0];assert.equal(a.has,false);assert.equal(a.eggs.total,4);assert.equal(a.eggs.waiting,1);assert.equal(a.eggs.incubating,3);assert.equal(a.eggs.ready,1);assert.equal(a.eggs.unknown,1);assert.equal(a.eggs.next,now+H);assert.equal(a.eggFresh,true);
 x.w.gap(0);assert.equal(x.w.query().accounts[0].eggFresh,false);assert.equal(eggInfo(null,now),null);
});
test('changed own avatar resets cache and prevents comparing another account',()=>{
 const x=fixture();x.w.welcome(0,{you:'a',ents:[{id:'a',n:'Trainer A'}]});x.w.observe(0,{'afk-ball':99});x.w.welcome(0,{you:'b',ents:[{id:'b',n:'Trainer B'}]});assert.equal(x.w.query().accounts[0].has,false);x.w.observe(0,{potion:99});assert.equal(x.w.query().accounts[0].items.length,1);
});
