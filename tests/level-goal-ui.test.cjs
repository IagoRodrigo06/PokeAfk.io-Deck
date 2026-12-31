const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const curve=require('../data/curve.json').curve,api=require('../src/lib/level-goal');
class Node{constructor(){this.value='';this.children=[];this.style={};this.classList={toggle(){}};this.textContent='';}replaceChildren(...n){this.children=n;}append(...n){this.children.push(...n);}querySelectorAll(){return this.children;}querySelector(){return this.children[0];}}
test('automatic updates, manual simulation, account switching, missing XP and limits',()=>{
 const html=fs.readFileSync('src/ui/index.html','utf8'),nodes=new Map();for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Node());
 const $=id=>nodes.get(id),now=Date.now();const am=new Node(),mm=new Node();am.dataset={mode:'auto'};mm.dataset={mode:'manual'};$('lgModes').children=[am,mm];$('lgProgressMode').children=[new Node()];
 for(const [k,v] of Object.entries({lgKind:'trainer',lgRateSource:'hunt',lgProgressMode:'percent',lgHours:'24',lgRateUnit:'hour'}))$(k).value=v;
 const S={curve,accounts:[{i:0,name:'Principal',trainer:{lv:225,xp:curve[224]},status:'online',ws:true,trainerAt:now,hunt:{ms:3600000,xph:1000000,at:now,name:'Rota'}},{i:1,name:'Alt',trainer:{lv:50,xp:curve[49]},status:'online',ws:true,trainerAt:now}]};
 const window={LevelGoal:api};let tick;vm.runInNewContext(fs.readFileSync('src/ui/level-goal-ui.js','utf8'),{window,S,document:{getElementById:$,createElement:()=>new Node()},localStorage:{getItem:()=>null,setItem(){}},setInterval:f=>tick=f,Date});
 window.LevelGoalUI.tab('levels');assert.equal($('lgAccount').children.length,4);$('lgTarget').value='250';$('lgTarget').oninput();assert.equal($('lgRemaining').textContent,'669.678.967');
 S.accounts[0].trainer.xp+=1000;tick();assert.equal($('lgRemaining').textContent,'669.677.967');
 mm.onclick();assert.equal($('lgCurrent').value,'225');$('lgProgressMode').value='percent';$('lgProgressMode').onchange();$('lgProgress').value='0';$('lgRate').value='12000000';$('lgRateUnit').value='day';$('lgHours').value='12';$('lgRate').oninput();assert.equal($('lgHourly').textContent,'1.000.000');
 am.onclick();$('lgAccount').value='1';$('lgAccount').onchange();assert.equal($('lgTarget').value,'60');assert.equal($('lgTime').textContent,'—');
 $('lgAccount').value='2';$('lgAccount').onchange();assert.equal($('lgRemaining').textContent,'—');assert.match($('lgFeedback').textContent,/Sem leitura/);
 $('lgAccount').value='0';$('lgAccount').onchange();assert.equal($('lgTarget').value,'250');
});
