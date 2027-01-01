'use strict';
// Local simulator: user's supplied model + optional existing game engine.
const {evaluate,validIVs,baseFor}=require('./collection-intel');
const DB=require('../../data/pokemon-lab.json');
const KEYS=['hp','atk','def','spa','spd','spe'];
const NAMES=['Hardy','Lonely','Brave','Adamant','Naughty','Bold','Docile','Relaxed','Impish','Lax','Timid','Hasty','Serious','Jolly','Naive','Modest','Mild','Quiet','Bashful','Rash','Calm','Gentle','Sassy','Careful','Quirky'];
const NATURE_KEYS=[1,2,5,3,4];
const sum=a=>a.reduce((x,y)=>x+y,0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const str=s=>typeof s==='string'?s.slice(0,180):'';
const formName=f=>f===null||f===undefined||f===''||f===0?'':String(f);
const baseObj=a=>Object.fromEntries(KEYS.map((k,i)=>[k,a[i]]));
const generation=d=>d<=151?1:d<=251?2:d<=386?3:d<=493?4:d<=649?5:d<=721?6:d<=809?7:d<=905?8:9;
function catalogEntries(catalog){
 const reference=DB.map((p,i)=>({id:'ref:'+i,dex:p[0],name:p[1],form:p[2]||'',gen:p[3],types:p[4].filter(Boolean),gen4:p[5],modern:p[6]||p[5]}));
 const game=[];
 for(const s of catalog?.species||[]){
  if(!s||!Number.isInteger(s.dex))continue;
  for(const form of ['',...new Set((s.forms||[]).map(String).filter(Boolean))]){
   const b=baseFor(s,form);
   if(!b)continue;
   game.push({id:'game:'+s.dex+':'+form,dex:s.dex,name:str(s.name)||'#'+s.dex,form,gen:generation(s.dex),types:Array.isArray(s.types)?s.types.map(String):[],game:KEYS.map(k=>b[k])});
  }
 }
 return {reference,game};
}
function natureName(m,catalog){
 if(typeof m.nature==='string')return NAMES.find(n=>norm(n)===norm(m.nature))||null;
 return Number.isInteger(m.nature)?NAMES.find(n=>norm(n)===norm(catalog?.natures?.[m.nature]))||null:null;
}
function rosterVersion(data){return JSON.stringify(Array.from({length:4},(_,i)=>[data?.teams?.[i]?.at??null,data?.accounts?.[i]?.name??null]));}
function roster(data,catalog){
 const names=new Map((catalog?.species||[]).map(s=>[s.dex,s.name]));
 for(const p of DB)if(!p[2]&&!names.has(p[0]))names.set(p[0],p[1]);
 return Array.from({length:4},(_,i)=>{
  const t=data?.teams?.[i],seen=new Set(),mons=[];
  for(const [location,list] of [['Time',t?.team],['Caixa',t?.box]])for(const [j,m] of (Array.isArray(list)?list:[]).entries()){
   if(!m||!Number.isInteger(m.dex)||m.dex<1)continue;
   if(m.uid!==null&&m.uid!==undefined){const uid=String(m.uid);if(seen.has(uid))continue;seen.add(uid);}
   mons.push({key:i+':'+location+':'+j,dex:m.dex,name:str(names.get(m.dex))||'#'+m.dex,nick:str(m.nick),form:formName(m.form),level:Number.isInteger(m.lv)&&m.lv>=1&&m.lv<=1000?m.lv:null,ivs:validIVs(m.ivs)||Array(6).fill(null),nature:natureName(m,catalog),shiny:!!m.shiny,starSign:['string','number','boolean'].includes(typeof m.starSign)?m.starSign:undefined,location});
  }
  return {account:i+1,name:str(data?.accounts?.[i]?.name)||'Conta '+(i+1),observedAt:Number.isFinite(t?.at)&&t.at>0?t.at:null,mons};
 });
}
function natureFactor(n,i){
 const index=NAMES.indexOf(n),up=NATURE_KEYS[Math.floor(index/5)],down=NATURE_KEYS[index%5];
 return up===down?1:i===up?1.1:i===down?0.9:1;
}
function natureText(n){
 if(!NAMES.includes(n))return 'Natureza não recebida';
 const index=NAMES.indexOf(n),up=NATURE_KEYS[Math.floor(index/5)],down=NATURE_KEYS[index%5];
 return up===down?'Neutra':'+10% '+KEYS[up]+' / −10% '+KEYS[down];
}
function options(p={}){
 const model=['engine','estimate','common','all','classic','custom'].includes(p.model)?p.model:'estimate';
 const base=['game','gen4','modern'].includes(p.base)?p.base:'gen4';
 if(model==='engine'&&base!=='game')throw Error('O motor requer os atributos base do jogo.');
 return {model,base,rounding:['floor','round','decimal'].includes(p.rounding)?p.rounding:'floor',bonus:Number.isFinite(p.bonus)?clamp(p.bonus,0,500):5};
}
function monInput(m,entries,o){
 if(!m||typeof m!=='object')throw Error('Selecione um Pokémon.');
 const entry=(o.base==='game'?entries.game:entries.reference).find(x=>x.id===m.id);
 if(!entry)throw Error('Espécie ou forma não encontrada na base selecionada.');
 const ivs=validIVs(m.ivs);
 if(!ivs)throw Error('Preencha os seis IVs de 0 a 31 (não foi presumido nenhum IV).');
 if(!Number.isInteger(m.level)||m.level<1||m.level>1000)throw Error('Informe um nível inteiro entre 1 e 1000.');
 if(!NAMES.includes(m.nature))throw Error('Selecione uma natureza válida.');
 if(typeof m.shiny!=='boolean')throw Error('Selecione uma variante.');
 return {entry,ivs,level:m.level,nature:m.nature,shiny:m.shiny,starSign:['string','number','boolean'].includes(typeof m.starSign)?m.starSign:undefined};
}
function bonusPercent(m,o){
 return o.model==='estimate'?(sum(m.ivs)===186?5:0):o.model==='common'?(m.shiny?0:5):o.model==='all'?5:o.model==='custom'?o.bonus:0;
}
function estimate(m,o){
 const base=m.entry[o.base],b=1+bonusPercent(m,o)/100;
 const round=x=>o.rounding==='round'?Math.round(x):o.rounding==='decimal'?Math.round(x*10000)/10000:Math.floor(x+1e-9);
 return base.map((v,i)=>{let a=m.entry.dex===292&&i===0?1:Math.floor((2*v+m.ivs[i])*m.level/100)+(i===0?m.level+10:5);
 a=Math.floor(a*natureFactor(m.nature,i)+1e-9);return round(round(a*b)*(m.shiny?1.5:1));});
}
async function simulateOne(raw,entries,o,catalog,calculate){
 const m=monInput(raw,entries,o),base=m.entry[o.base];
 let stats;
 if(o.model==='engine'){
  const n=catalog?.natures?.findIndex(x=>norm(x)===norm(m.nature));
  if(!Number.isInteger(n)||n<0)throw Error('Natureza não encontrada no catálogo do motor.');
  if(typeof calculate!=='function')throw Error('Motor indisponível. Escolha um modelo manual.');
  const v=await calculate({dex:m.entry.dex,form:m.entry.form||undefined,lv:m.level,ivs:m.ivs,nature:n,shiny:m.shiny,starSign:m.starSign});
  stats=KEYS.map(k=>v?.stats?.[k]);
 }else stats=estimate(m,o);
 if(!stats.every(x=>Number.isFinite(x)&&x>=0))throw Error('O motor não retornou os seis atributos.');
 const evaluation=evaluate({dex:m.entry.dex,ivs:m.ivs,lv:m.level,nature:m.nature,shiny:m.shiny},{name:m.entry.name,base:baseObj(base)},null);
 return {stats,total:sum(stats),evaluation,base,level:m.level,nature:m.nature,shiny:m.shiny,natureText:natureText(m.nature),bonus:o.model==='engine'?null:bonusPercent(m,o),name:m.entry.name,form:m.entry.form};
}
async function simulate(payload,catalog,calculate){
 const o=options(payload?.options),entries=catalogEntries(catalog),sides=payload?.sides;
 if(!Array.isArray(sides)||sides.length!==2)throw Error('A comparação deve ter dois Pokémon.');
 // A missing/incomplete side must not suppress the valid other side.
 const results=await Promise.all(sides.map(async side=>{
  try{
   const result=await simulateOne(side?.mon,entries,o,catalog,calculate);
   let baseline=null,baselineError=null;
   if(side?.baseline)try{baseline=await simulateOne(side.baseline,entries,o,catalog,calculate);}catch(e){baselineError=e.message;}
   return {result,baseline,baselineError};
  }catch(e){return {error:String(e.message||e).slice(0,250)};}
 }));
 return {results,options:o};
}
module.exports={catalogEntries,roster,rosterVersion,options,estimate,simulate,NAMES,KEYS,natureFactor,bonusPercent};
