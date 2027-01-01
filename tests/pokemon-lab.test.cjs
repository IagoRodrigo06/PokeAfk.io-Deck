'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const lab=require('../src/deck/pokemon-lab');
const refs=lab.catalogEntries(null).reference;
const entry=d=>refs.find(x=>x.dex===d&&!x.form);
const base={hp:60,atk:90,def:55,spa:90,spd:80,spe:100};
const cat={species:[{dex:26,name:'Raichu',base,forms:['alola','unvalidated'],formBases:{alola:{...base,spe:110}}}],natures:lab.NAMES};
const m=(dex,level=100,extra={})=>({id:entry(dex).id,level,ivs:Array(6).fill(31),nature:'Serious',shiny:false,...extra});
const run=(mon,options={},baseline=null)=>lab.simulate({options:{model:'estimate',base:'gen4',rounding:'floor',...options},sides:[{mon,baseline},{mon}]},cat);
test('supplied reference contains 493 species, 17 alternate forms and historical/modern stats',()=>{
 assert.equal(refs.length,510);assert.equal(new Set(refs.map(p=>p.dex)).size,493);assert.equal(entry(26).gen4[5],100);assert.equal(entry(26).modern[5],110);
 assert.equal(lab.catalogEntries(cat).game.length,2);assert(lab.catalogEntries(cat).game.some(p=>p.form==='alola'));
});
test('supplied Kingdra, Primeape and Raichu examples preserve formula and nature rounding',async()=>{
 for(const [mon,expected] of [[m(230,69),[213,164,164,164,164,150]],[m(230,69,{shiny:true}),[319,246,246,246,246,225]],[m(57,78),[223,201,128,128,144,185]],[m(26,155,{shiny:true,ivs:[30,4,24,31,22,27],nature:'Modest'}),[595,391,318,547,430,534]]]){
  const r=(await run(mon)).results[0].result;assert.deepEqual(r.stats,expected);assert.equal(r.total,expected.reduce((a,b)=>a+b));assert(r.evaluation.score>=0);
 }
});
test('manual model variants, rounding, base versions and six IVs are independent',async()=>{
 const mon=m(26,155,{shiny:true,ivs:[30,4,24,31,22,27],nature:'Modest'});
 const val=async o=>(await run(mon,o)).results[0].result;
 assert.equal((await val({model:'common'})).bonus,0);assert.equal((await val({model:'all'})).bonus,5);
 assert.equal((await val({model:'classic'})).bonus,0);assert.equal((await val({model:'custom',bonus:12.5})).bonus,12.5);
 assert((await val({base:'modern'})).stats[5]>(await val({base:'gen4'})).stats[5]);
 assert((await val({rounding:'decimal',model:'custom',bonus:2.7})).stats.some(x=>!Number.isInteger(x)));
});
test('owned roster across all slots deduplicates UID, retains forms and real zero, omits missing nature',()=>{
 const p={dex:26,lv:200,ivs:[30,0,24,31,22,27],nature:15,shiny:true,uid:'private',form:'alola',starSign:1};
 const data={teams:{0:{team:[p],box:[p],at:20},1:{team:[{...p,uid:'private',nature:null,ivs:null}],at:30}},accounts:[{name:'A'},{name:'B'}]};
 const q=lab.roster(data,cat);assert.equal(q.length,4);assert.equal(q[0].mons.length,1);assert.equal(q[0].mons[0].nature,'Modest');assert.equal(q[0].mons[0].ivs[1],0);assert.equal(q[0].mons[0].form,'alola');assert.equal(q[0].mons[0].starSign,1);
 assert(q[1].mons[0].ivs.every(x=>x===null));assert.equal(q[1].mons[0].nature,null);assert(!JSON.stringify(q).includes('private'));
 assert.notEqual(lab.rosterVersion(data),lab.rosterVersion({}));
});
test('simulation at target and original levels does not mutate inputs, invalid other side does not hide result',async()=>{
 const origin=m(26,155,{shiny:true,ivs:[30,4,24,31,22,27],nature:'Modest'}),target={...origin,level:500};
 const before=JSON.stringify(origin);
 const r=await lab.simulate({options:{model:'estimate',base:'gen4'},sides:[{mon:target,baseline:origin},{mon:{...target,ivs:Array(6).fill(null)}}]},cat);
 assert(r.results[0].result.total>r.results[0].baseline.total);assert.equal(r.results[0].result.evaluation.total,138);assert.equal(r.results[0].result.evaluation.role,'special');assert.equal(r.results[0].baseline.level,155);
 assert.equal(JSON.stringify(origin),before);assert.match(r.results[1].error,/IVs/);
});
test('game engine passes exact level, IVs, form, nature index and shiny; no fallback on unavailable engine',async()=>{
 const mon={id:'game:26:alola',level:500,ivs:[30,4,24,31,22,27],nature:'Modest',shiny:true,starSign:1};
 const payload={options:{model:'engine',base:'game'},sides:[{mon},{mon}]};
 const seen=[];const r=await lab.simulate(payload,cat,async x=>{seen.push(x);return {stats:{hp:1,atk:2,def:3,spa:4,spd:5,spe:6}};});
 assert.deepEqual(seen[0],{dex:26,form:'alola',lv:500,ivs:mon.ivs,nature:15,shiny:true,starSign:1});assert.equal(r.results[0].result.total,21);
 assert.match((await lab.simulate(payload,cat)).results[0].error,/Motor indisponível/);
 assert.match((await lab.simulate({...payload,sides:[{mon:{...mon,id:'game:26:unvalidated'}},{mon}]},cat)).results[0].error,/forma/);
});
test('lab is integrated as a calculator subview, legacy calculator modes are retained',()=>{
 const ui=fs.readFileSync(path.join(__dirname,'../src/ui/index.html'),'utf8'),moves=fs.readFileSync(path.join(__dirname,'../src/ui/moveset.js'),'utf8');
 for(const v of ['meu','todos','duelo','laboratorio'])assert(ui.includes('data-v="'+v+'"'));
 assert(ui.includes('pokemon-lab-ui.js'));assert(moves.includes("window.PokemonLabUI.view(v === 'laboratorio')"));
});
