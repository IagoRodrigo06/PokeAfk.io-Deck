'use strict';
// Avaliação local de IV. Não é cálculo de DPS nem avaliação monetária.
const KEYS=['hp','atk','def','spa','spd','spe'];
const WEIGHTS={physical:[16,40,12,0,12,20],special:[16,0,12,40,12,20],mixed:[15,25,10,25,10,15]};
const arr=v=>Array.isArray(v)?v:[];
const text=v=>typeof v==='string'?v.slice(0,120):null;
const formKey=f=>f===null||f===undefined||f===''||f===0?'':String(f);
function validIVs(v){return Array.isArray(v)&&v.length===6&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=31)?v.slice():null;}
function baseFor(s,form){
 if(!s)return null;
 const f=formKey(form);
 const base=!f||(['normal','base','default','standard'].includes(f.toLowerCase())&&!arr(s.forms).map(String).includes(f))?s.base:s.formBases&&Object.hasOwn(s.formBases,f)?s.formBases[f]:null;
 return base&&KEYS.every(k=>Number.isFinite(base[k])&&base[k]>0)?Object.fromEntries(KEYS.map(k=>[k,base[k]])):null;
}
function roleFor(base){
 if(!base)return 'unknown';
 if(base.atk>=base.spa*1.15)return 'physical';
 if(base.spa>=base.atk*1.15)return 'special';
 return 'mixed';
}
function weighted(ivs,role){
 const w=WEIGHTS[role];
 return ivs&&w?Math.round(ivs.reduce((sum,v,i)=>sum+v*w[i],0)/31*10)/10:null;
}
function evaluate(m,s,catalog){
 const ivs=validIVs(m.ivs),total=ivs?ivs.reduce((a,b)=>a+b,0):null,base=baseFor(s,m.form),role=roleFor(base),score=weighted(ivs,role);
 const tier=score===null?'unknown':score>=95?'elite':score>=88?'great':score>=78?'good':'common';
 const nature=Number.isInteger(m.nature)&&m.nature>=0&&m.nature<25?m.nature:null;
 const name=text(s?.name)||'#'+m.dex;
 return {dex:m.dex,name,form:formKey(m.form)||null,level:Number.isFinite(m.lv)?m.lv:null,shiny:!!m.shiny,favorite:!!m.fav,ivs,total,role,score,tier,baseAttack:base?.atk??null,baseSpecial:base?.spa??null,nature:nature===null?null:text(catalog?.natures?.[nature]),perfect:total===186,highTotal:total!==null&&total>=170,priority:score!==null&&score>=88};
}
function summarize(rows){
 return {total:rows.length,shiny:rows.filter(r=>r.shiny).length,perfect:rows.filter(r=>r.perfect).length,highTotal:rows.filter(r=>r.highTotal).length,elite:rows.filter(r=>r.tier==='elite').length,great:rows.filter(r=>r.tier==='great').length,knownIV:rows.filter(r=>r.ivs).length,knownRole:rows.filter(r=>r.role!=='unknown').length,unrated:rows.filter(r=>r.score===null).length};
}
class CollectionIntel{
 constructor({store,catalog,accounts,now=Date.now}){this.store=store;this.catalog=catalog;this.accounts=accounts;this.now=now;this.cache=Array(4);this.lastCatalog=undefined;this.species=new Map();}
 query(){
  const d=this.store.get(),cat=this.catalog(),live=this.accounts(),now=this.now();
  if(cat!==this.lastCatalog){this.lastCatalog=cat;this.species=new Map(arr(cat?.species).filter(s=>s&&Number.isInteger(s.dex)).map(s=>[s.dex,s]));this.cache=Array(4);}
  const accounts=[],rows=[];
  for(let i=0;i<4;i++){
   const t=d.teams?.[i],a=live[i]||{},cached=this.cache[i];
   let entry=cached;
   if(!entry||entry.source!==t||entry.team!==t?.team||entry.box!==t?.box||entry.at!==t?.at){
    const seen=new Set(),items=[];
    for(const [location,list] of [['team',t?.team],['box',t?.box]]){
     for(const [index,m] of arr(list).entries()){
      if(!m||!Number.isInteger(m.dex)||m.dex<1)continue;
      const uid=(typeof m.uid==='string'&&m.uid.length||Number.isSafeInteger(m.uid))?String(m.uid):null;
      if(uid!==null){if(seen.has(uid))continue;seen.add(uid);}
      items.push({...evaluate(m,this.species.get(m.dex),cat),account:i+1,location,index:index+1});
     }
    }
    entry={source:t,team:t?.team,box:t?.box,at:t?.at,items,summary:summarize(items)};this.cache[i]=entry;
   }
   const at=Number.isFinite(t?.at)&&t.at>0?t.at:null;
   accounts.push({account:i+1,name:text(d.accounts?.[i]?.name)||'Conta '+(i+1),connected:!!a.wsOpen,loaded:!!a.view,observedAt:at,hasTeam:Array.isArray(t?.team),hasBox:Array.isArray(t?.box),...entry.summary});
   rows.push(...entry.items);
  }
  // Melhor IV útil entre exemplares comparáveis, sem misturar shiny, forma ou espécie.
  const ranks=new Map();
  for(const r of rows){const key=JSON.stringify([r.dex,r.form,r.shiny]);if(!ranks.has(key))ranks.set(key,{count:0,max:null});const g=ranks.get(key);g.count++;if(r.score!==null&&(g.max===null||r.score>g.max))g.max=r.score;}
  const result=rows.map(r=>{const g=ranks.get(JSON.stringify([r.dex,r.form,r.shiny]));return {...r,similar:g.count,bestOfSpecies:g.count>1&&r.score!==null&&r.score===g.max};});
  return {generatedAt:now,catalogReady:this.species.size>0,summary:summarize(result),accounts,rows:result};
 }
}
module.exports={CollectionIntel,evaluate,validIVs,roleFor,weighted,baseFor,summarize};
