'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync('local-storage.js','utf8');
function localDb(initial, idGenerator){
  const store=new Map();
  let counter=0, notifications=0;
  const window={
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)},
    crypto:{randomUUID:idGenerator||(()=> 'demo-'+(++counter))},
    dispatchEvent(){notifications++;}
  };
  vm.runInNewContext(code,{window,CustomEvent:class {}},{timeout:1000});
  const db=window.FacchiniLocalDB;
  if(initial!==undefined)store.set(db.key,JSON.stringify(initial));
  return {db,raw:()=>store.get(db.key),notifications:()=>notifications};
}
test('cria e atualiza mantendo ID, numeração e proteção de campos',()=>{
  const {db,notifications}=localDb();
  const a=db.createRequest({item:'00123'});
  const b=db.createRequest({item:'00124'});
  assert.equal(a.numero_retrabalho,1);
  assert.equal(b.numero_retrabalho,2);
  assert.notEqual(a.id,b.id);
  assert.equal(db.updateRequest(a.id,{ordemretrabalho:'0001'}).ordemretrabalho,'0001');
  assert.throws(()=>db.updateRequest(a.id,{numero_retrabalho:99}));
  assert.equal(db.deleteRequest(a.id,{onlyPending:true}),false);
  assert.equal(db.deleteRequest(b.id,{onlyPending:true}),true);
  assert.equal(db.listRequests().length,1);
  assert.equal(notifications(),4);
});
test('recusa base inconsistente sem sobrescrever dados existentes',()=>{
  const cases=[
    {schema:1,nextNumber:3,solicitacoes:[{id:'a',numero_retrabalho:1},{id:'a',numero_retrabalho:2}]},
    {schema:1,nextNumber:3,solicitacoes:[{id:'a',numero_retrabalho:1},{id:'b',numero_retrabalho:1}]},
    {schema:1,nextNumber:1,solicitacoes:[{id:'a',numero_retrabalho:1}]}
  ];
  for(const data of cases){
    const {db,raw,notifications}=localDb(data);
    const before=raw();
    assert.throws(()=>db.createRequest({item:'DEMO'}));
    assert.equal(raw(),before);
    assert.equal(notifications(),0);
  }
});
test('recusa colisão de ID e esgotamento de numeração',()=>{
  const collision=localDb({schema:1,nextNumber:2,solicitacoes:[{id:'a',numero_retrabalho:1}]},()=> 'a');
  const before=collision.raw();
  assert.throws(()=>collision.db.createRequest({}));
  assert.equal(collision.raw(),before);
  const max=localDb({schema:1,nextNumber:Number.MAX_SAFE_INTEGER,solicitacoes:[]});
  const original=max.raw();
  assert.throws(()=>max.db.createRequest({}));
  assert.equal(max.raw(),original);
});
