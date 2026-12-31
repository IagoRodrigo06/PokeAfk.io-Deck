'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LevelGoal=api;})(typeof window==='object'?window:globalThis,function(){
 const num=v=>v===null||v===undefined||String(v).trim()===''?NaN:Number(v);
 const validLevel=(c,l)=>Number.isInteger(l)&&l>=1&&l<=c.length&&Number.isSafeInteger(c[l-1]);
 function calculate(c,o){
  const l=num(o.currentLevel),t=num(o.targetLevel),p=num(o.progress),h=num(o.hoursPerDay),r=num(o.xpRate),pokemon=o.kind==='pokemon';
  const fail=message=>({ok:false,message});
  if(!Array.isArray(c)||c.length<2)return fail('Curva de XP indisponível.');
  if(!validLevel(c,l)||!validLevel(c,t))return fail('Informe níveis inteiros entre 1 e '+c.length+'.');
  if(pokemon&&(l<226||l>1000||t>1000))return fail('A curva de Pokémon só está confirmada do nível 226 ao 1000.');
  if(pokemon&&(!Number.isInteger(num(o.trainerLevel))||num(o.trainerLevel)<l))return fail('Informe o nível do treinador (igual ou superior ao Pokémon).');
  if(pokemon&&t>num(o.trainerLevel))return fail('O Pokémon não pode superar o nível do treinador.');
  const base=c[l-1],next=l<c.length?c[l]:base,need=next-base;
  let gained;
  if(o.progressMode==='total'&&!pokemon)gained=p-base;
  else if(o.progressMode==='within')gained=p;
  else {if(!Number.isFinite(p)||p<0||p>100||(!need&&p!==0))return fail('Informe o progresso entre 0 e 100%.');gained=Math.floor(need*p/100);}
  if(!Number.isFinite(gained)||gained<0||gained>need||(!need&&gained!==0))return fail('O XP informado não corresponde ao nível atual.');
  if((o.progressMode==='total'||o.progressMode==='within')&&!Number.isSafeInteger(gained))return fail('Informe XP em números inteiros.');
  if(!Number.isFinite(h)||h<=0||h>24)return fail('Informe de mais de 0 a 24 horas de farm por dia.');
  if(o.xpRate!==''&&o.xpRate!==null&&o.xpRate!==undefined&&(!Number.isFinite(r)||r<0))return fail('Informe uma taxa de XP válida.');
  const xp=base+gained,remaining=Math.max(0,c[t-1]-xp),rate=r>0?(o.rateUnit==='day'?r/h:r):null;
  const activeHours=remaining===0?0:rate?remaining/rate:null,days=activeHours===null?null:activeHours/h;
  const points=[];if(t>l){const delta=t-l,step=delta<=10?1:Math.ceil(delta/10/5)*5;for(let k=l+step;k<t;k+=step)points.push(k);points.push(t);}
  return {ok:true,currentLevel:l,targetLevel:t,remaining,nextRemaining:(l===c.length||(pokemon&&l===1000))?null:Math.max(0,need-gained),currentXp:pokemon?null:xp,targetXp:pokemon?null:c[t-1],percent:need?gained/need*100:100,rate,dayRate:rate?rate*h:null,activeHours,days,reached:remaining===0,points:points.map(level=>{const xpLeft=Math.max(0,c[level-1]-xp);return {level,xpLeft,days:rate?xpLeft/rate/h:null};})};
 }
 return {calculate};
});
