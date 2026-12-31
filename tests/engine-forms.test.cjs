'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const inject=fs.readFileSync(require('node:path').join(__dirname,'../src/engine/inject.js'),'utf8');
const getResolver=vm.runInNewContext(inject.slice(inject.indexOf('  const obj ='),inject.indexOf('  // o roster exporta'))+inject.slice(inject.indexOf('  function makeFormResolver'),inject.indexOf('  const forms = makeFormResolver'))+'\nmakeFormResolver');
const base={id:26,name:'Espécie teste',base:{hp:60,atk:60,def:60,spa:60,spd:60,spe:60},types:['electric'],learnset:[[1,1]],forms:{variant:{base:{hp:70,atk:80,def:60,spa:60,spd:60,spe:60},types:['psychic'],moves:[2]}}};
test('regression for diagnostic pg: all formulas still start with no form export',()=>{
 const r=getResolver([{}, {}, {}]);assert.equal(r.mode,'base-only');assert.equal(r.resolve(base),base);assert.equal(r.resolve(base,null),base);assert.equal(r.resolve(base,'normal'),base);
 assert.throws(()=>r.resolve(base,'variant'),/Forma especial.*compatível/);
 const required=inject.slice(inject.indexOf('  const f = {'),inject.indexOf('  const NATURES'));
 assert.doesNotMatch(required,/\bpg\s*:/);
});
test('native form resolver moved to roster module is discovered',()=>{
 const moved=(sp,form)=>{const x=sp.forms[form];return {...sp,...x,formMoves:x.moves};};
 const other=x=>x.formMoves;
 const r=getResolver([{other},{},{moved}]);assert.equal(r.mode,'native');const result=r.resolve(base,'variant');assert.equal(result.base.atk,80);assert.deepEqual(result.types,['psychic']);assert.deepEqual(result.formMoves,[2]);assert.equal(base.base.atk,60);
});
test('ambiguity cannot substitute incorrect variant data',()=>{
 const a=(sp,form)=>({...sp,...sp.forms[form],formMoves:[]}),b=(sp,form)=>({...sp,...sp.forms[form],formMoves:[3]});
 const r=getResolver([{a,b}]);assert.equal(r.mode,'base-only');assert.throws(()=>r.resolve(base,'variant'),/Forma especial/);
});
test('a candidate that yields wrong variant stats fails safely',()=>{
 const bad=(sp,form)=>({...sp,types:sp.forms[form].types,formMoves:[]});
 const r=getResolver([{bad}]);assert.throws(()=>r.resolve(base,'variant'),/atributos da forma divergentes/);
});
