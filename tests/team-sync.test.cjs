'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {updateCollection,extractTeam,invalidateCollection}=require('../src/lib/sniffer');
const mon=(dex,uid,lv=100)=>({uid,dex,lv,ivs:[31,30,25,22,24,28],moves:[1,2]});
const team=[mon(26,'r',196),mon(160,'f',149),mon(248,'t',225),mon(76,'g',138),mon(65,'a',208),mon(9,'b',108)];
const welcome=(party,box=[])=>({t:'welcome',me:{party,box}});
test('opponent or NPC team cannot replace six Pokémon of own account',()=>{
 const c={party:[],box:[],partyReady:false,boxReady:false};
 assert(updateCollection(c,welcome(team,[mon(25,'p')])));
 const wrong=[mon(6,'x',431),mon(257,'y',300),team[0]];
 for(const packet of [{t:'pvp',opponent:{team:wrong}},{t:'battle',party:wrong},{t:'market',me:{party:wrong}},{t:'me',other:{party:wrong}},{t:'other',team:wrong}]){
  assert.equal(updateCollection(c,packet),false);assert.equal(extractTeam(packet),null);
 }
 assert.deepEqual(c.party.map(x=>x.dex),[26,160,248,76,65,9]);assert.equal(c.partyReady,true);
});
test('nested and top-level own deltas can move, reorder and patch members without clearing IVs',()=>{
 const c={party:[],box:[],partyReady:false,boxReady:false};updateCollection(c,welcome(team,[mon(25,42)]));
 assert(updateCollection(c,{t:'me',me:{party:{del:['b'],set:[mon(25,'42')],order:['r','f','t','g','a',42]},box:{del:['42'],set:[team[5]]}}}));
 assert.equal(c.party.length,6);assert.equal(c.party[5].dex,25);assert.equal(c.box[0].dex,9);
 assert(updateCollection(c,{t:'me',party:{set:[{uid:'r',lv:197}]}}));assert.equal(c.party[0].lv,197);assert.deepEqual(c.party[0].ivs,team[0].ivs);
 assert(updateCollection(c,{t:'me',party:{order:['f','r','t','g','a',42]}}));assert.equal(c.party[0].dex,160);
 assert.equal(updateCollection(c,{t:'me',party:{hp:[['r',55]]}}),false);
});
test('incomplete UID order retains last list, marks stale, and waits for complete snapshot',()=>{
 const c={party:[],box:[],partyReady:false,boxReady:false};updateCollection(c,welcome(team));
 assert(updateCollection(c,{t:'me',party:{order:['r','unknown']}}));assert.equal(c.partyReady,false);assert.equal(c.party.length,6);
 assert.equal(updateCollection(c,{t:'me',party:{set:[mon(6,'x')]}}),false);assert.equal(c.party.length,6);
 assert(updateCollection(c,{t:'me',me:{party:team.slice(0,3)}}));assert.equal(c.partyReady,true);assert.equal(c.party.length,3);
 invalidateCollection(c);assert.equal(c.partyReady,false);assert.equal(c.boxReady,false);
 assert(updateCollection(c,welcome(team)));assert.equal(c.party.length,6);
});
test('fresh full welcome repairs bad saved team; accounts isolated, empty snapshot recognized',()=>{
 const a={party:[mon(6,'wrong')],box:[],partyReady:false,boxReady:false},b={party:[],box:[]};
 updateCollection(b,welcome([mon(25,'other')]));
 assert.equal(updateCollection(a,{t:'me',party:{set:[team[0]]}}),false);assert.equal(a.party[0].dex,6);
 assert(updateCollection(a,welcome(team)));assert.equal(a.party.length,6);assert.equal(b.party[0].dex,25);
 assert(updateCollection(a,{t:'me',party:[]}));assert.equal(a.party.length,0);assert.equal(a.partyReady,true);
});
test('Hunts and calculator selection fingerprints change when same-size team swaps members',()=>{
 const code=fs.readFileSync(path.join(__dirname,'../src/ui/app.js'),'utf8');
 const selection=code.slice(code.indexOf('function myMons(i)'),code.indexOf('function teamSyncLabel(i)'));
 const ctx={S:{accounts:[{team:team.slice(),box:[mon(25,'p')],teamFresh:true,boxFresh:true}]}};
 const result=vm.runInNewContext(selection+'\nJSON.stringify(ownedSignature(0))',ctx);
 ctx.S.accounts[0].team[1]=mon(25,'p');ctx.S.accounts[0].box=[team[1]];
 assert.notEqual(vm.runInNewContext('JSON.stringify(ownedSignature(0))',ctx),result);
 assert.match(code,/side: JSON\.stringify\([^\n]*ownedSignature\(i,owned\)/);
 assert.match(fs.readFileSync(path.join(__dirname,'../src/ui/moveset.js'),'utf8'),/mineState[^\n]+ownedSignature\(i\)/);
 const main=fs.readFileSync(path.join(__dirname,'../src/main.js'),'utf8');assert.doesNotMatch(main,/else if \(maybeTeam/);
});
