'use strict';
const os=require('node:os');
const profiles={
 maximum:{stateMs:330,uiMs:3000},
 balanced:{stateMs:800,uiMs:5000},
 economy:{stateMs:2000,uiMs:10000}
};
function cleanPerformance(raw={}){
 raw=raw&&typeof raw==='object'?raw:{};
 return {mode:Object.hasOwn(profiles,raw.mode)?raw.mode:'balanced',autoTray:raw.autoTray!==false,hideRendering:raw.hideRendering===true,protect:Array.from({length:4},(_,i)=>raw.protect?.[i]===true)};
}
function performanceState(raw,hidden=false){
 const config=cleanPerformance(raw),effective=hidden&&config.autoTray?'economy':config.mode;
 return {config,effective,hidden:!!hidden,...profiles[effective]};
}
// This function ONLY controls native view display. It never changes navigation,
// page timers, audio, session, bounds, network or game events.
function shouldDraw(state,{visible=false,popout=false,sync=false,slot=null}={}){
 if(popout||visible||sync||!state.config.hideRendering||state.effective==='maximum')return true;
 if(!Number.isInteger(slot)||slot<0||slot>3||state.config.protect[slot])return true;
 return state.effective==='balanced'&&!state.hidden;
}
class ViewDrawing{
 constructor(){this.last=new WeakMap();}
 apply(view,draw){
  if(!view||typeof view.setVisible!=='function')return false;
  if(this.last.get(view)===draw)return true;
  try{view.setVisible(draw);this.last.set(view,draw);return true;}catch{return false;}
 }
}
const finite=x=>Number.isFinite(x)&&x>=0?x:null;
const sum=arr=>arr.length&&arr.every(v=>v!==null)?arr.reduce((a,b)=>a+b,0):null;
function pidOf(wc){try{if(wc&&!wc.isDestroyed()){const pid=wc.getOSProcessId();if(Number.isInteger(pid)&&pid>0)return pid;}}catch{}return null;}
class ResourceMonitor{
 constructor({metrics,refs,now=Date.now,totalmem=os.totalmem,freeMem=os.freemem,cores=()=>os.cpus().length}){
  Object.assign(this,{metrics,refs,now,totalmem,freeMem,cores});this.last=null;this.previous=new Map();
 }
 sample(){
  const now=this.now();if(this.last&&now-this.last.at<1500)return this.last;
  const refs=this.refs(),byPid=new Map();
  for(const ref of refs){const pid=pidOf(ref.wc);if(pid===null)continue;const list=byPid.get(pid)||[];list.push(ref);byPid.set(pid,list);}
  let list=[];try{list=this.metrics()||[];}catch{}
  const prior=this.previous,next=new Map(),elapsed=this.last?(now-this.last.at)/1000:0,coreCount=Math.max(1,this.cores()||1);
  const rows=list.filter(m=>Number.isInteger(m.pid)&&m.pid>0).map(m=>{
   const key=m.pid+':'+(m.creationTime??''),cumulative=finite(m.cpu?.cumulativeCPUUsage),old=prior.get(key);
   next.set(key,cumulative);
   // Use Electron's per-process percentage consistently. When cumulative CPU
   // is available, also expose a normalized machine-capacity percentage.
   const nativeCpu=this.last&&prior.has(key)?finite(m.cpu?.percentCPUUsage):null;
   const machineCpu=elapsed>0&&cumulative!==null&&old!=null&&cumulative>=old?(cumulative-old)/elapsed/coreCount*100:null;
   const owners=byPid.get(m.pid)||[];
   return {pid:m.pid,type:String(m.type||'Outros'),cpu:nativeCpu,machineCpu,ramKiB:finite(m.memory?.workingSetSize),privateKiB:finite(m.memory?.privateBytes),owners:owners.map(x=>x.label),shared:owners.length>1};
  });
  this.previous=next;
  const gpu=rows.filter(r=>r.type.toUpperCase()==='GPU'),total=this.totalmem(),free=this.freeMem();
  const accounts=refs.filter(r=>r.kind==='account').map(r=>{const pid=pidOf(r.wc),row=rows.find(x=>x.pid===pid);return {slot:r.slot,name:r.label,connected:!!r.connected,loaded:!!r.wc,pid,shared:row?.shared??false,cpu:row?.cpu??null,machineCpu:row?.machineCpu??null,ramKiB:row?.ramKiB??null,owners:row?.owners??[],drawing:r.drawing??null};});
  return this.last={at:now,processCount:rows.length,sampleSeconds:elapsed||null,cpu:sum(rows.map(r=>r.cpu)),machineCpu:sum(rows.map(r=>r.machineCpu)),ramKiB:sum(rows.map(r=>r.ramKiB)),privateKiB:sum(rows.map(r=>r.privateKiB)),systemTotalKiB:finite(total/1024),systemUsedKiB:finite((total-free)/1024),gpu:{processes:gpu.length,cpu:sum(gpu.map(r=>r.cpu)),ramKiB:sum(gpu.map(r=>r.ramKiB)),utilization:null},accounts,processes:rows};
 }
}
module.exports={cleanPerformance,performanceState,shouldDraw,ViewDrawing,ResourceMonitor};
