const assert=require('node:assert/strict');
const vm=require('node:vm');
const {codeFor}=require('../src/deck/live-rewards');
const clicked=[];
class El {
  constructor(name,text='',attrs={}){Object.assign(this,{name,innerText:text,textContent:text,attrs,isConnected:true,disabled:false,childElementCount:0,queries:{},members:[]});}
  getAttribute(k){return this.attrs[k]||null}
  getBoundingClientRect(){return {width:10,height:10}}
  closest(q){return q==='button'?this.button||null:null}
  querySelectorAll(q){return this.queries[q]||[]}
  querySelector(q){return this.querySelectorAll(q)[0]||null}
  contains(el){return this.members.includes(el)}
  matches(q){return q==='button'&&this.name.startsWith('button')}
  click(){clicked.push(this.name)}
}
const doc=new El('document');
const balanceSel='[data-test-selector="copo-balance-string"],[data-a-target="community-points-balance"]';
const storeSel='.reward-center-body,[data-a-target="reward-center-body"]';
const cardsSel='.reward-list-item,[data-test-selector="reward-list-item"]';
const costSel='[data-test-selector*="cost"],[data-a-target*="cost"],[class*="reward-cost"],[class*="reward-price"]';
const submitSel='button[data-test-selector="reward-fulfillment-submit"],button[data-a-target="reward-fulfillment-submit"],button[data-test-selector="redeem-button"]';
const bonus=new El('button-bonus','Claim bonus');
const icon=new El('icon');icon.button=bonus;
const balance=new El('balance','1.000');
const shop=new El('button-shop','1000');shop.queries[balanceSel]=[balance];
doc.queries[balanceSel]=[balance];
doc.queries['.community-points-summary .claimable-bonus__icon']=[icon];
doc.queries['.community-points-summary button']=[shop,bonus];
const ctx={document:doc,location:{hostname:'www.twitch.tv',protocol:'https:',pathname:'/tester'},getComputedStyle:()=>({display:'block',visibility:'visible'})};
const perform=(phase,rule=null,claim=false)=>vm.runInNewContext(codeFor({platform:'twitch',channel:'tester',phase,rule,claim}),ctx);
assert.equal(perform('scan').balance,1000);assert.deepEqual(clicked,[]);
assert.equal(perform('scan',null,true).status,'bonus-clicked');assert.deepEqual(clicked,['button-bonus']);
const rule={name:'Boost de teste',cost:200};
assert.equal(perform('open',rule).status,'opened');
const store=new El('store');doc.queries[storeSel]=[store];
const card=new El('card','Boost de teste 200');const title=new El('title','Boost de teste'),cost=new El('cost','200'),cardButton=new El('button-reward');
card.queries['*']=[title,cost,cardButton];card.queries[costSel]=[cost];card.queries.button=[cardButton];store.queries[cardsSel]=[card];
assert.equal(perform('select',{...rule,cost:201}).status,'reward-not-verified');
assert.equal(perform('select',rule).status,'selected');
assert.equal(perform('confirm',rule).status,'confirmation-not-verified');
store.queries[cardsSel]=[];store.queries['*']=[title,cost];store.queries[costSel]=[cost];store.queries[submitSel]=[new El('button-confirm')];
assert.equal(perform('confirm',{...rule,minBalance:1001}).status,'balance-changed');
assert.equal(perform('confirm',rule).status,'submitted');
assert.deepEqual(clicked,['button-bonus','button-shop','button-reward','button-confirm']);
ctx.location.pathname='/different';assert.equal(perform('scan',null,true).status,'wrong-page');
console.log('DOM simulado: saldo, bônus, loja, correspondência exata e falha segura OK');
