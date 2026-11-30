import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {defaults,simulate} from '../engine.mjs';

class Element {
  constructor(){this.listeners=new Map();this.children=[];this.value='';this.textContent='';}
  get valueAsNumber(){return Number(this.value);}
  addEventListener(key,fn){this.listeners.set(key,fn);}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(){}
  click(){this.listeners.get('click')?.();}
  getBoundingClientRect(){return {top:0,left:0,width:750,height:245};}
  getContext(){
    return new Proxy({}, {
      get:(_,key)=>key==='measureText'?text=>({width:text.length*7}):()=>{},
      set:()=>true
    });
  }
}

test('offline page initializes and responds to reversal, presets, export and import',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const [,js]=html.match(/<script>([\s\S]*?)<\/script>/);
  const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>['#'+id,new Element()]));
  const exports=[];
  const cache=new Map();
  const context={
    document:{querySelector:key=>nodes.get(key),createElement:()=>new Element()},
    localStorage:{getItem:key=>cache.get(key),setItem:(key,val)=>cache.set(key,val)},
    getComputedStyle:()=>({getPropertyValue:()=> '#abc'}),devicePixelRatio:1,
    window:{addEventListener:()=>{}},cancelAnimationFrame:()=>{},requestAnimationFrame:fn=>fn(),
    setTimeout:()=>{},Blob,URL:{createObjectURL:blob=>{exports.push(blob);return 'blob:export';}}
  };
  runInNewContext(js,context,{timeout:3000});
  assert.match(nodes.get('#delta').textContent,/^\+/);
  nodes.get('#flip').click();
  assert.match(nodes.get('#delta').textContent,/^−/);
  nodes.get('#preset').listeners.get('change')({target:{value:'burst'}});
  nodes.get('#json').click();
  const [s] = JSON.parse(await exports[0].text());
  assert.equal(s.burst,3);
  nodes.get('#csv').click();
  assert.equal((await exports[1].text()).split('\n').length,2+s.pairs*s.burst*2);
  nodes.get('#reset').click();
  const data = {engine:'Brian2',results:[{settings:defaults,finalWeight:simulate(defaults).weight}]};
  await nodes.get('#file').listeners.get('change')({target:{files:[{size:343,text:async()=>JSON.stringify(data)}]}});
  assert.match(nodes.get('#reference').textContent,/^PASS.*current protocol included/);
});
