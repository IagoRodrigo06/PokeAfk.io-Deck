'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require('node:path').join(__dirname,'../src/engine/inject.js'),'utf8');
const probe=code.slice(0,code.indexOf('  const load = async'))+'return urls;})()';
test('discover transitive chunks under a versioned asset path',async()=>{
 const base='https://pokeafk.io/v/release/assets/', graph={
  'main-a.js':'import "./feature-b.js";',
  'feature-b.js':'import "./selectStyle-c.js"; const deps=["socialLinks-d.js","roster-e.js"];'
 };
 const calls=[];
 const result=await vm.runInNewContext(probe,{window:{},location:new URL('https://pokeafk.io/'),URL,AbortSignal,Date,setTimeout,document:{querySelectorAll:()=>[{src:base+'main-a.js'}]},performance:{getEntriesByType:()=>[]},fetch:async url=>{calls.push(url);const name=url.split('/').at(-1);return {ok:!!graph[name],url,text:async()=>graph[name]};}});
 assert.equal(result.ss,base+'selectStyle-c.js');assert.equal(result.sl,base+'socialLinks-d.js');assert.equal(result.ro,base+'roster-e.js');assert.deepEqual(calls,[base+'main-a.js',base+'feature-b.js']);
});
test('use actual resource URLs already loaded without fetching',async()=>{
 const base='https://pokeafk.io/assets/',names=['selectStyle-a.js','socialLinks-b.js','roster-c.js'];
 const result=await vm.runInNewContext(probe,{window:{},location:new URL('https://pokeafk.io/'),URL,AbortSignal,Date,setTimeout,document:{querySelectorAll:()=>[]},performance:{getEntriesByType:()=>names.map(name=>({name:base+name}))},fetch:()=>{throw Error('unexpected fetch');}});
 assert.equal(result.ss,base+names[0]);assert.equal(result.ro,base+names[2]);
});
test('module references from a connected account bootstrap an otherwise empty page',async()=>{
 const base='https://pokeafk.io/v/current/assets/',names=['selectStyle-one.js','socialLinks-two.js','roster-three.js'];
 const result=await vm.runInNewContext(probe,{window:{__pokeDeckModuleHints:names.map(x=>base+x)},location:new URL('https://pokeafk.io/'),URL,AbortSignal,Date,setTimeout,document:{querySelectorAll:()=>[]},performance:{getEntriesByType:()=>[]},fetch:()=>{throw Error('unexpected fetch');}});
 assert.equal(result.ss,base+names[0]);assert.equal(result.ro,base+names[2]);
});
