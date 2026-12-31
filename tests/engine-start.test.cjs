'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/main.js'),'utf8');
const block=source.slice(source.indexOf('let engineFails ='),source.indexOf('async function engineCall'));
function context(overrides={}){
 const records=[], messages=[], timers=[];
 const sandbox={engine:{ready:false,status:'iniciando'},quitting:false,engineWin:null,accounts:[],GAME:'https://pokeafk.io/',app:{getPath:()=>'/fake',getVersion:()=> '0.1.2'},fs:{readFileSync:()=> '/* mock */',writeFileSync:(p,s)=>records.push([p,JSON.parse(s)])},path,__dirname:'/fake',log(){},send:(channel,state)=>messages.push(state),setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout(){},hardenSession(){},...overrides};
 const ctx=vm.createContext(sandbox); vm.runInContext(block+'\nstartEngine(true);',ctx);
 return {ctx,records,messages,timers};
}
test('writes a diagnostic even if the hidden window cannot be created',()=>{
 const {records,messages,timers}=context({BrowserWindow:class{constructor(){throw Error('mock startup failure');}}});
 assert.equal(records[0][1].status,'iniciando');
 assert.match(records.at(-1)[1].error,/criando janela do motor: mock startup failure/);
 assert.equal(messages.at(-1).status,'erro');assert(timers.some(x=>x.ms===10000));
});
test('writes progress and final catalog only after validation',async()=>{
 class W{constructor(){this.webContents={session:{},on(){},setAudioMuted(){},setBackgroundThrottling(){},executeJavaScript:async js=>js.includes('catalog()')?{species:[1],huntNames:{route:1}}:js.includes('validate()')?{ok:true}:js.includes('.art')?'':{version:'test'}};}once(){} async loadURL(){}}
 const {ctx,records,messages}=context({BrowserWindow:W});
 await new Promise(r=>setImmediate(r));
 assert.equal(ctx.engine.ready,true);assert.equal(messages.at(-1).status,'pronto');
 assert(records.some(([p,r])=>p.endsWith('motor-diagnostico.json')&&r.status==='validando cálculo'));
 assert(records.some(([p,r])=>p.endsWith('motor-diagnostico.json')&&r.status==='pronto'));
});
