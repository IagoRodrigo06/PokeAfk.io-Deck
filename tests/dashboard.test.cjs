'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Dashboard,pointsFor,delta,collection,periodStart,total}=require('../src/deck/dashboard');
const {DEFAULTS}=require('../src/lib/store');
const DAY=86400000,MIN=60000;
function fixture(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-db-'));let now=+new Date(2026,11,28,12);
 const d=DEFAULTS(),store={get:()=>d},accounts=[{status:'online',loaded:true,ws:true,trainer:{lv:2,xp:160,name:'secret-player'},hunt:{name:'Rota 26',at:now,ms:600000,exp:40000,xph:240000},eggs:{n:2,ready:1,next:now+DAY}},{status:'parado',loaded:false,ws:false,hunt:{name:'Old',at:now,ms:600000,xph:99999}}];
 d.teams[0]={team:[{dex:26,lv:2,shiny:true,ivs:[31,31,31,31,31,31],uid:'private'}],box:[{dex:25,lv:2,ivs:null,uid:'private2'}],at:now-1000};
 d.bags[0]={money:100,gems:0,diamonds:1,at:now-5000};d.bags[1]={money:150,at:now-1000};
 const curve=[0,100,300,600,1000];const create=()=>new Dashboard({dir,store,accounts:()=>accounts,curve,now:()=>now,lives:()=>[{slotId:'0',status:'Ao vivo'},{slotId:'0',status:'Na fila'},{slotId:'free',status:'Ao vivo'}]});
 return {dir,d,accounts,create,curve,now:()=>now,advance:t=>now+=t,cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
test('consolidates known balances without inventing unknown values, preserves zero and stale status',()=>{
 const f=fixture(),c=f.create();try{
  const q=c.query({});assert.equal(q.accounts.length,4);assert.deepEqual(q.summary.coins.money,{value:250,known:2,selected:4});
  assert.equal(q.summary.coins.gems.value,0);assert.equal(q.accounts[2].coins.money,null);assert.equal(q.accounts[0].coins.money.source,'legacy');
  assert.equal(q.summary.collection.total.value,2);assert.equal(q.summary.collection.shiny.value,1);assert.equal(q.summary.collection.perfect.value,1);assert.equal(q.accounts[0].collection.ivKnown,1);
  assert.equal(q.summary.online,1);assert.equal(q.summary.huntRate.value,240000);assert.equal(q.accounts[1].hunt.recent,false);assert.equal(q.summary.lives,1);assert.equal(q.accounts[0].progress,30);
  assert.equal(q.accounts[0].lead.dex,26);assert.equal(q.accounts[0].eggs.ready,1);assert(!JSON.stringify(q).includes('secret-player'));assert(!JSON.stringify(q).includes('private'));
  assert.equal(c.query({account:2}).summary.coins.money.value,150);f.advance(4*MIN);assert.equal(c.query({}).summary.huntRate.value,null);
 }finally{c.stop();f.cleanup();}
});
test('per-currency observations, quarter-hour buckets, signed net balance, export-friendly persistence',()=>{
 const f=fixture(),c=f.create();try{
  c.observeBag(0,{money:100,gems:4});f.advance(2*MIN);c.observeBag(0,{money:90});assert.equal(c.query({days:1}).history.records,1);assert.equal(c.query({}).accounts[0].coins.gems.value,4);
  f.advance(16*MIN);c.observeBag(0,{money:70,diamonds:0});const q=c.query({days:1});assert.equal(q.accounts[0].coinChanges.money.value,-20);assert.equal(q.accounts[0].coinChanges.gems.value,null);assert.equal(q.accounts[0].coins.diamonds.value,0);
  assert.equal(q.accounts[0].coinDaily.money.length,1);assert.equal(q.accounts[0].coinDaily.money[0].value,70);c.flush();
  const saved=JSON.parse(fs.readFileSync(path.join(f.dir,'dashboard-contas-v1.json'),'utf8'));assert.equal(saved.rows.length,2);assert.equal(saved.latest[0].gems.at,f.now()-18*MIN);
  const next=f.create();try{assert.equal(next.query({}).accounts[0].coinChanges.money.value,-20);assert.equal(next.query({}).accounts[0].coins.money.source,'observed');}finally{next.stop();}
  f.advance(91*DAY);const old=c.query({});assert.equal(old.history.records,0);assert.equal(old.accounts[0].coins.money.value,70);assert.equal(old.accounts[0].coinChanges.money.value,null);
 }finally{c.stop();f.cleanup();}
});
test('XP is cumulative only when consistent with curve; period gains, levels and captures do not double count sessions',()=>{
 const f=fixture(),c=f.create();try{
  const n=f.now();f.d.xpLog[0]=[[n-DAY*8,1,10],[n-3*MIN,1,90],[n-2*MIN,2,150],[n-MIN,2,160]];
  f.d.catches[0]=[{t:n-100,kind:'catch',shiny:true},{t:n-200,kind:'shiny'},{t:n-300,kind:'escape'},{t:n-DAY*10,kind:'catch'}];
  f.d.sessions[0]=[{t:n-MIN,minutes:2,xpTrainer:3000},{t:n-MIN,deleted:true,xpTrainer:80000}];
  const a=c.query({days:7}).accounts[0];assert.equal(a.xpGain.value,70);assert.equal(a.levelGain.value,1);assert.equal(a.capture.caught,1);assert.equal(a.capture.shinyCaught,1);assert.equal(a.capture.shinySeen,1);assert.equal(a.sessions,1);
  f.d.xpLog[0].push([n,1,10]);assert.equal(c.query({}).accounts[0].xpGain.value,null);assert.equal(c.query({}).accounts[0].levelGain.value,null);
  const invalid=pointsFor([[n,2,10]],f.curve,n);assert.equal(invalid[0].xp,null);assert.equal(delta(invalid,'xp').value,null);
 }finally{c.stop();f.cleanup();}
});
test('deduplicates known UIDs in collection and does not treat incomplete collection as zero',()=>{
 const a={dex:26,uid:'one',shiny:true,ivs:[31,31,31,31,31,31]};assert.equal(collection([a],[a]).total,1);assert.equal(collection([a],null).total,null);assert.deepEqual(total([0,null,3]),{value:3,known:2,selected:3});
});
