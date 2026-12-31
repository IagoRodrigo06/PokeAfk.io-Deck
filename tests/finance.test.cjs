'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Finance}=require('../src/deck/finance'),{Dashboard}=require('../src/deck/dashboard');
function fixture(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deck-fin-'));let clock=new Date(2026,11,29,8).getTime();
 const dashboard=new Dashboard({dir,store:{get:()=>({accounts:[{name:'Principal'},{name:'Alt'},{},{}]})},curve:[],accounts:()=>[{loaded:true,ws:true},{},{},{}],now:()=>clock});
 let finance=new Finance({dir,dashboard,now:()=>clock});
 return {get f(){return finance;},db:dashboard,now:()=>clock,advance:n=>clock+=n,b(i,obj){dashboard.observeBag(i,obj);finance.observe(i,obj);},restart(){finance.stop();finance=new Finance({dir,dashboard,now:()=>clock});},close(){finance.stop();dashboard.stop();fs.rmSync(dir,{recursive:true,force:true});}};
}
test('baseline, partial readings, zero, repeated balances, changes inside same dashboard bucket',()=>{const x=fixture();try{
 x.b(0,{money:100});assert.equal(x.f.query().accounts[0].delta,null);x.advance(1000);x.b(0,{gems:3});x.advance(1000);x.b(0,{money:125});x.b(0,{money:125});x.advance(1000);x.b(0,{money:90,gems:0});
 const a=x.f.query({days:1}).accounts[0];assert.equal(a.delta,-10);assert.equal(a.increase,25);assert.equal(a.decrease,35);assert.equal(x.f.query({coin:'gems'}).accounts[0].decrease,3);assert.equal(x.f.query().movements.length,2);assert.equal(x.f.query().accounts[1].delta,null);
 }finally{x.close();}});
test('previous dashboard history is reused; not retroactively marked as observed flows',()=>{const x=fixture();try{
 x.db.observeBag(0,{money:100});x.advance(900000);x.db.observeBag(0,{money:140});let a=x.f.query().accounts[0];assert.equal(a.delta,40);assert.equal(a.increase,null);
 x.b(0,{money:140});x.advance(1000);x.b(0,{money:130});a=x.f.query().accounts[0];assert.equal(a.delta,30);assert.equal(a.decrease,10);assert.equal(a.increase,0);
 }finally{x.close();}});
test('restart and disconnect do not attribute offline balance difference to observed flows; logout separates accounts',()=>{const x=fixture();try{
 x.b(0,{money:100});x.advance(1000);x.b(0,{money:110});x.restart();x.advance(1000);x.b(0,{money:500});x.advance(1000);x.f.gap(0);x.b(0,{money:700});x.advance(1000);x.b(0,{money:690});
 let a=x.f.query().accounts[0];assert.equal(a.increase,10);assert.equal(a.decrease,10);assert.equal(a.delta,590);
 x.advance(1000);x.f.reset(0);assert.equal(x.f.query().accounts[0].latest,null);x.b(0,{money:5});a=x.f.query().accounts[0];assert.equal(a.delta,null);assert.equal(a.increase,null);assert.equal(x.f.query().movements.length,0);
 }finally{x.close();}});
test('market history identifies own transactions with exact identity and explicit currencies, deduplicates without double counting',()=>{const x=fixture();try{
 const f=x.f;f.observeMessage(0,{t:'welcome',you:'u1',ents:[{id:'u1',n:'Matz'}]});const at=x.now();const msg={t:'marketHistory',sales:[{id:'sale',at,buyer:'Matz',seller:'Other',money:200,netMoney:180,gems:3,netGems:2,name:'Item'},{id:'sale2',at,buyer:'Other',seller:'Matz',money:200,netMoney:180},{id:'third',at,buyer:'Other',seller:'Unknown',money:1000,netMoney:900},{id:'bad',at,buyer:'Matz',seller:'Matz',money:1000}]};
 f.observeMessage(0,msg);f.observeMessage(0,msg);f.observeMessage(1,msg);const d=f.query();assert.equal(d.summary.marketCount,2);assert.equal(d.summary.marketIncome,180);assert.equal(d.summary.marketExpense,200);assert.equal(d.summary.increase,null);assert.equal(f.query({coin:'gems'}).summary.marketExpense,3);assert.equal(d.market.length,2);
 x.restart();assert.equal(x.f.query().summary.marketCount,2);
 }finally{x.close();}});
test('90 days, daily rows and account filters; duplicate after reconnect has no fabricated interval',()=>{const x=fixture();try{
 x.b(0,{money:100});x.b(1,{money:20});x.advance(86400000);x.b(0,{money:120});const d=x.f.query({days:90,account:1});assert.equal(d.accounts.length,1);assert.equal(d.accounts[0].daily.length,2);assert.equal(d.accounts[0].delta,20);assert.equal(d.accounts[0].daily[1].delta,null);assert.equal(d.accounts[0].daily[1].increase,20);
 }finally{x.close();}});
