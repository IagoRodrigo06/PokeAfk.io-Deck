'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {groups,groupFor,mount}=require('../src/ui/workspace');
const html=fs.readFileSync(path.join(__dirname,'../src/ui/index.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../src/ui/workspace.css'),'utf8');
test('every legacy module remains reachable once; accounts pinned outside side-scroll',()=>{
 const tabs=[...html.matchAll(/<section id="tab-([^"]+)"/g)].map(m=>m[1]);
 const registered=Object.values(groups).flat();
 assert.equal(new Set(registered).size,registered.length);
 assert.deepEqual([...registered,'contas','jogo'].sort(),tabs.sort());
 for(const t of registered)assert.equal((html.match(new RegExp('data-tab="'+t+'"','g'))||[]).length,1);
 assert(html.indexOf('id="accountNav"')<html.indexOf('class="side-scroll"'));
 assert.match(css,/#accountNav\s*\{flex:none/);
 assert.match(css,/body\.noside \.topbar #quickAccounts\s*\{display:inline-flex/);
 assert.match(css,/\.contextbar\s*\{position:fixed/);
});
test('groups remember last section, keep badge references, and handle cross-module navigation',()=>{
 function node(data={}) {
  const classes=new Set(),attrs=new Map(),dot={hidden:true};
  return {dataset:data,hidden:false,attrs,dot,classes,classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k);}},setAttribute(k,v){attrs.set(k,v)},removeAttribute(k){attrs.delete(k)},querySelector(s){return s==='.group-dot'?dot:s==='.badge:not([hidden])'&&this.badge&&!this.badge.hidden?this.badge:null;}};
 }
 const tabs=Object.values(groups).flat().map(tab=>node({tab}));
 const monitor= tabs.find(b=>b.dataset.tab==='notificacoes');monitor.badge={hidden:false};
 const primary=Object.keys(groups).map(group=>node({group}));
 const account=node(),shortcut=node(),sub={appendChild(b){assert(tabs.includes(b));}},doc={body:{dataset:{}},querySelectorAll(s){return s==='#nav button[data-tab]'?tabs:s==='#groupNav button[data-group]'?primary:s==='#nav .badge'?[monitor.badge]:[];},querySelector(){return account;},getElementById(id){return id==='nav'?sub:shortcut;}};
 const prev=global.MutationObserver;let changed;
 global.MutationObserver=class{constructor(cb){changed=cb;}observe(){}disconnect(){}};
 try{
 let current;const nav=mount(doc,t=>{current=t;nav.select(t)});
 assert(account.classes.has('on'));assert(tabs.every(b=>b.hidden));
 const grp=g=>primary.find(b=>b.dataset.group===g);
 assert.equal(grp('monitor').dot.hidden,false);
 grp('monitor').onclick();assert.equal(current,'dashboard');
 tabs.find(b=>b.dataset.tab==='saude').onclick();assert.equal(current,'saude');
 grp('progress').onclick();assert.equal(current,'hunts');
 assert.deepEqual(tabs.filter(b=>!b.hidden).map(b=>b.dataset.tab),groups.progress);
 grp('monitor').onclick();assert.equal(current,'saude');
 monitor.badge.hidden=true;changed();assert(grp('monitor').dot.hidden);
 nav.select('financeiro');assert(grp('market').classes.has('on'));
 shortcut.onclick();assert.equal(current,'contas');assert(account.classes.has('on'));
 nav.select('jogo');assert(tabs.every(b=>b.hidden));assert(!account.classes.has('on'));
 nav.disconnect();
 }finally{global.MutationObserver=prev;}
});
