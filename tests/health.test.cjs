'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {HealthMonitor}=require('../src/deck/health');
const M=60000;
function fixture(){
 let now=+new Date(2026,11,29,12),d={},a=[{name:'Principal',loaded:true,ws:true,status:'online',lastFrameAt:now},{name:'Alt 01',loaded:false,status:'parado'},{},{ }],l=[],p={effective:'economy',hidden:true,config:{hideRendering:true}};
 const store={get:()=>d,set:(k,v)=>d[k]=v},h=new HealthMonitor({store,accounts:()=>a,lives:()=>l,performance:()=>p,now:()=>now});
 return {h,a,l,d,p,time:()=>now,tick:()=>h.tick(),step(ms=15000,frames=true){now+=ms;if(frames&&a[0].ws)a[0].lastFrameAt=now;return h.tick();},run(n,fn){let r;for(let i=0;i<n;i++){now+=15000;a[0].lastFrameAt=now;if(fn)fn(i);r=h.tick();}return r;},hunt(kills,exp,ms=0,start=1){h.observe(0,{t:'analyzer',s:{where:'rota',start,ms,kills,exp}});},trainer(lv,xp){h.observe(0,{t:'me',me:{trainer:{lv,exp:xp}}});}};
}
test('closed and intentionally hidden accounts are not failures; confirmed disconnect debounced and logged once',()=>{
 const x=fixture();x.a[0].drawn=false;assert.equal(x.tick().snapshot.summary.critical,0);assert.equal(x.h.query().accounts[1].level,'idle');assert.equal(x.h.query().background.hidden,true);
 x.a[0].status='reconectando';x.a[0].ws=false;x.step();x.step();const r=x.step();assert.equal(r.snapshot.summary.critical,1);assert.equal(r.notices.length,1);assert.equal(r.snapshot.issues[0].code,'disconnect');assert.equal(x.step().notices.length,0);
 x.a[0].ws=true;x.a[0].status='online';r.snapshot;assert.equal(x.step().snapshot.summary.critical,0);assert.equal(x.h.query().history[0].action,'encerrado');
});
test('silence is only warning and no-progress baseline requires prior evidence',()=>{
 const x=fixture();x.tick();x.hunt(0,0,1);x.run(40,()=>x.hunt(0,0,1));assert.equal(x.h.query().issues.length,0);
 x.a[0].lastFrameAt=x.time()-4*M;const r=x.step(15000,false);assert.equal(r.snapshot.summary.critical,0);assert.equal(r.snapshot.issues[0].code,'silent');
});
test('same hunt prior advancement and repeated unchanged samples trigger warning, not restart; changed route resets',()=>{
 const x=fixture();x.tick();x.hunt(0,0,100);x.run(1,()=>x.hunt(1,5,1000));x.run(41,()=>x.hunt(1,5,1000));assert(x.h.query().issues.some(r=>r.code==='hunt-stall'));assert.equal(x.h.query().summary.critical,0);
 x.run(1,()=>x.hunt(2,10,2000));assert(!x.h.query().issues.some(r=>r.code==='hunt-stall'));x.hunt(0,0,0,2);assert.equal(x.h.query().accounts[0].hunt.lastProgress!==null,true);x.step();assert.equal(x.h.query().accounts[0].hunt.lastProgress,null);
});
test('trainer XP stagnation requires repeated current readings and progressing hunt',()=>{
 const x=fixture();x.tick();x.hunt(0,0);x.trainer(10,100);x.run(61,i=>{x.hunt(i+1,i+1,i+1);x.trainer(10,100);});assert(x.h.query().issues.some(r=>r.code==='xp-stall'));x.run(1,()=>{x.hunt(100,100,100);x.trainer(11,0);});assert(!x.h.query().issues.some(r=>r.code==='xp-stall'));
});
test('live offline/paused/queue normal, player failures and stale probes distinct, blocked rewards warning',()=>{
 const x=fixture();x.l.push({id:'a',channel:'a',on:true,status:'Fora do ar'},{id:'b',channel:'b',on:true,status:'Na fila'},{id:'c',channel:'c',on:false,status:'Desligada'},{id:'d',channel:'d',on:true,status:'Player caiu'},{id:'e',channel:'e',on:true,status:'Ao vivo',running:true,openedAt:x.time()-3*M,lastProbeAt:x.time()-3*M,lastAdvance:x.time()-3*M},{id:'f',channel:'f',on:true,status:'Ao vivo',rewards:{rule:{phase:'blocked'},status:'Confira saldo'}});
 const r=x.tick();assert.equal(r.snapshot.summary.critical,1);assert.equal(r.snapshot.summary.warning,2);assert.equal(r.snapshot.lives[0].level,'idle');assert(r.snapshot.issues.some(v=>v.code==='live-probe'));assert(r.snapshot.issues.some(v=>v.code==='reward-block'));
});
test('process gap resets hunt evidence, renderer failure overrides stale socket and no notification when disabled',()=>{
 const x=fixture();x.tick();x.hunt(0,0);x.run(1,()=>x.hunt(2,2,2));x.h.configure({notify:false});const r=x.step(3*M);assert(r.snapshot.issues.some(v=>v.code==='monitor-gap'));assert.equal(r.snapshot.accounts[0].hunt,null);assert.equal(r.notices.length,0);
 x.a[0].status='caiu';const p=x.step();assert.equal(p.snapshot.summary.connected,0);assert.equal(p.snapshot.summary.critical,1);assert.equal(p.notices.length,0);assert(x.d.healthHistory.length>=2);
});
test('limits validated, no analyzer missing or trainer warning if no active previous hunt',()=>{
 const x=fixture();x.h.configure({silenceMin:1,huntMin:5,xpMin:500});assert.equal(x.h.query().config.silenceMin,3);assert.equal(x.h.query().config.huntMin,5);assert.equal(x.h.query().config.xpMin,15);x.tick();x.run(100,()=>x.trainer(10,300));assert.equal(x.h.query().issues.length,0);
});
