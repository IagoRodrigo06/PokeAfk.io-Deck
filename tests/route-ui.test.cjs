'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../src/ui/rota.js'),'utf8');
const start=code.indexOf('async function calcRota()');
const main=fs.readFileSync(path.join(__dirname,'../src/main.js'),'utf8');
test('route result survives global ranking failure and incompatible comparison Pokémon',async()=>{
 const nodes={'#rOut':{innerHTML:'',dataset:{},append(){}},'#rMine':{innerHTML:'',insertAdjacentHTML(_p,value){this.innerHTML+=value;}}};
 const mon={key:'one',dex:26,lv:173},other={key:'two',dex:100,lv:100};
 const calls=[];
 const rows=[{id:'route',name:'Victory Road',region:'johto',top:162,pack:4,kph:900,hurt:.1,raw:.3}];
 const context={sel:{hunts:0},rotaOf:()=>({mon:'one',hunt:'route'}),rotaMon:()=>mon,rotaSeq:0,profile:()=>({trainerLv:200,pct:10}),S:{engine:{ready:true},catalog:{huntNames:{route:{dex:242}}},curve:[]},$:id=>nodes[id]||null,$$:()=>[],esc:String,nf:String,big:String,dur:String,REGION_PT:{johto:'Johto'},VEREDITO:[['SEGURA','Pode farmar']],monImg:()=>'',monThumb:()=>'',boostKnown:()=>false,rotaFalta:()=>[],toMon:x=>x,myMons:()=>[mon,other],console:{warn(){}},SkyFarm:{xpToLevel:()=>5000},rotaEval:()=>({row:rows[0],hit:{safe:{idx:0,gap:11,risk:{key:'seguro'}}},xp:500,mon:400,cal:{share:1,paceN:0},fullRanking:false}),sky:{sim:async(m,opt)=>{calls.push([m.key,opt.only]);if(!opt.only){assert.match(nodes['#rOut'].innerHTML,/Victory Road/);throw Error('another route failed');}if(m.key==='two')throw Error('special form');return {mon:{name:'Raichu',moves:[]},rows};}}};
 await vm.runInNewContext(code.slice(start)+'\ncalcRota()',context);
 assert.match(nodes['#rOut'].innerHTML,/Victory Road/);assert.match(nodes['#rOut'].innerHTML,/XP treinador\/h/);assert.match(nodes['#rMine'].innerHTML,/1 Pokémon/);assert.deepEqual(calls.map(x=>x[0]),['one','one','two']);
});
test('engine errors returned across IPC preserve their actual message',async()=>{
 const fn=main.slice(main.indexOf('async function engineCall'),main.indexOf('// ---------- Janela principal'));
 const sandbox={engine:{ready:true},engineWin:{webContents:{executeJavaScript:async js=>vm.runInNewContext(js,{window:{__sky:{sim:()=>{throw Error('Rota johto: erro específico');}}}})}},bounded:p=>p,fs:{writeFileSync(){}},path,app:{getPath:()=>'/tmp',getVersion:()=> 'test'}};
 await assert.rejects(vm.runInNewContext(fn+'\nengineCall("sim",{}, {})',sandbox),/Rota johto: erro específico/);
});
