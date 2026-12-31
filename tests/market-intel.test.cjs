'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {MarketIntel,filters,normalize,comparable,median}=require('../src/deck/market-intel');
const DAY=86400000;
function fixture(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-intel-'));let now=Date.UTC(2026,11,28,12),market=[];
 const create=()=>new MarketIntel({dir,market:()=>market,now:()=>now});
 return {dir,create,advance:n=>now+=n,now:()=>now,setActive:ls=>{market=ls.map(l=>({...l,seenAt:now,account:0}));},cleanup:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
const listing=(id,price=1000,more={})=>({id,kind:'mon',dex:26,lv:100,ivs:[31,31,31,31,31,31],iv:186,shiny:false,price,gems:null,form:null,nature:0,seller:'private-seller',...more});
test('deduplicates four accounts and same day, persists normalized prices and rolls days',()=>{
 const f=fixture(),c=f.create();
 try{
  const a=listing('seller-identifying-id',2000);
  for(let i=0;i<4;i++)c.observe([{...a,account:i}]);assert.equal(c.state().records,1);
  c.observe([{...a,price:1900}]);assert.equal(c.exportData().rows[0].price,1900);
  f.advance(DAY);c.observe([a]);assert.equal(c.state().records,2);
  c.flush();const raw=fs.readFileSync(path.join(f.dir,'mercado-inteligencia-v1.json'),'utf8');assert(!raw.includes('seller-identifying-id'));assert(!raw.includes('private-seller'));
  const next=f.create();try{assert.equal(next.state().records,2);assert.equal(next.query({dex:26}).summary.count,1);assert.equal(next.query({dex:26}).daily.length,2);}finally{next.stop();}
  f.advance(31*DAY);assert.equal(c.query({}).status.records,0);
 }finally{c.stop();f.cleanup();}
});
test('median excludes candidate, unrelated species, forms, shiny, level, IV and other currency',()=>{
 const f=fixture(),c=f.create();try{
  const cheap=listing('cheap',1000),peers=[9000,10000,10000,11000,30000].map((p,i)=>listing('p'+i,p));
  const wrong=[listing('wrong1',1,{dex:25}),listing('wrong2',1,{shiny:true}),listing('wrong3',1,{form:'mega'}),listing('wrong4',1,{lv:500}),listing('wrong5',1,{ivs:[0,0,0,0,0,0]}),listing('wrong6',null,{gems:1})];
  c.observe([cheap,...peers,...wrong]);f.setActive([cheap,...wrong]);
  const q=c.query({dex:26,discount:30,maxPrice:1500});const r=q.rows.find(r=>r.priceValue===1000);
  assert.equal(r.peerCount,5);assert.equal(r.reference,10000);assert.equal(r.discount,90);assert.equal(q.opportunities,1);
  assert.equal(q.variants.length,3);assert.equal(q.summary,null);assert.equal(q.rows.find(x=>x.shiny).reference,null);
  assert.equal(c.query({dex:26,shiny:'no',variant:JSON.stringify(['m',26,null,false])}).daily.length,1);
 }finally{c.stop();f.cleanup();}
});
test('IV filter excludes missing IVs and distinguishes physical/special; no reference with thin samples',()=>{
 const f=fixture(),c=f.create();
 try{
  const phys=listing('p',100,{ivs:[20,31,20,1,20,31]}),sp=listing('s',200,{ivs:[20,1,20,31,20,31]}),unknown=listing('unknown',300,{ivs:null,iv:165});
  c.observe([phys,sp,unknown]);f.setActive([phys,sp,unknown]);
  assert.equal(c.query({profile:'physical'}).rows[0].priceValue,100);
  assert.equal(c.query({profile:'special'}).rows[0].priceValue,200);
  assert.equal(c.query({mins:[0,30,0,0,0,30]}).active,1);
  assert.equal(c.query({minIv:160}).active,1);
  assert.equal(c.query({}).opportunities,0);assert.equal(c.query({}).qualified,0);
  assert.equal(filters({profile:'__proto__'}).profile,'any');assert.equal(median([100,20]),60);
 }finally{c.stop();f.cleanup();}
});
test('alert opt-in, rate limit and dedup; excludes soon, expired, fake and stale ads',()=>{
 const f=fixture(),c=f.create();
 try{
  const cheap=listing('cheap',100),other=listing('cheap2',150),peers=Array.from({length:5},(_,i)=>listing('p'+i,1000));
  c.observe([...peers,cheap,other,listing('teste-1',1),listing('soon',1,{soon:1000}),listing('expired',1,{expires:f.now()-1})]);assert.equal(c.state().records,7);
  f.setActive([cheap,other]);assert.equal(c.alert(),null);c.configure({enabled:true,filters:{discount:30}});assert.equal(c.alert().priceValue,100);assert.equal(c.alert(),null);
  f.advance(60001);assert.equal(c.alert().priceValue,150);f.advance(60001);assert.equal(c.alert(),null);
  f.advance(1800000);assert.equal(c.query({}).active,0);
  c.configure({enabled:false,filters:{}});assert.equal(c.alert(),null);
 }finally{c.stop();f.cleanup();}
});
test('item unit price and gems separate; newest price per listing used across days',()=>{
 const f=fixture(),c=f.create();try{
  const item=(id,price,gems=null)=>({kind:'item',item:'poke-ball',id,price,gems});
  const peers=Array.from({length:5},(_,i)=>item('p'+i,100));
  const cheap=item('cheap',10);c.observe([...peers,cheap]);f.advance(DAY);c.observe([item('p0',null,3)]);f.setActive([cheap]);assert.equal(c.query({kind:'item',item:'poke-ball'}).rows[0].peerCount,4);
  c.observe([item('p5',100)]);assert.equal(c.query({kind:'item',item:'poke-ball'}).rows[0].reference,100);
 }finally{c.stop();f.cleanup();}
});
