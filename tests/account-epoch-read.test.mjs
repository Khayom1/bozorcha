import test from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {resolveLocale,text} from '../web/locale.js';
import {transitions,groupCart,money} from '../web/core.js';
const next=fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
function harness(source){
 let user='A',epoch=1;const rpc=[],db=[],nodes=new Map();
 function walk(n){return [n,...n.children.flatMap(walk)]}
 function el(tag){let lead={nodeValue:''};return {tag,children:[],attributes:{},value:'',get firstChild(){return lead},get textContent(){return lead.nodeValue+this.children.map(n=>n.textContent).join('')},set textContent(v){lead.nodeValue=String(v);this.children=[]},append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},setAttribute(k,v){this.attributes[k]=v}}}
 const get=q=>{if(!nodes.has(q))nodes.set(q,el(q));return nodes.get(q)};
 const document={documentElement:{lang:'tg'},createElement:el,querySelector:get,querySelectorAll(q){return [...nodes.values()].flatMap(walk).filter(x=>q==='[data-i18n]'&&Object.hasOwn(x.attributes,'data-i18n'))}};
 const c=vm.createContext({document,configured:true,resolveLocale,text,transitions,groupCart,money,renderCatalog(){throw Error('not in fixture')},localStorage:{getItem:()=>null,setItem(){throw Error('no storage write')}},current:()=>user?{user:{id:user}}:null,authGeneration:()=>epoch,rpc:q=>new Promise((resolve,reject)=>rpc.push({q,resolve,reject})),db:q=>new Promise((resolve,reject)=>db.push({q,resolve,reject}))});
 vm.runInContext(source.replace(/^import .*\n/gm,'').split("for(const b of document.querySelectorAll('[data-view]'))")[0],c);
 return {c,rpc,db,get,change:(id)=>{user=id;epoch++},role:()=>JSON.parse(vm.runInContext('JSON.stringify({admin,shop})',c))};
}
const order=name=>({id:name+'-123456789',status:'pending',total:1.25,created_at:'2026-12-26T00:00:00Z',customer_name:'ordinary '+name,phone:'000',address:'synthetic',bz_order_items:[]});
test('role response after account change does not launch stale second lookup; new guard',async()=>{
 for(const [source,guarded] of [[next,true]]){
  const h=harness(source),first=h.c.identity();h.change('B');const second=h.c.identity();
  h.rpc[1].resolve(false);await tick();A.equal(h.db.length,1);A.match(h.db[0].q,/owner_id=eq.B$/);h.db[0].resolve([{id:'shop-B'}]);await second;
  h.rpc[0].resolve(true);await tick();
  if(guarded){await first;A.equal(h.db.length,1);A.deepEqual(h.role(),{admin:false,shop:{id:'shop-B'}})}
  else{A.equal(h.db.length,2);A.match(h.db[1].q,/owner_id=eq.B$/);h.db[1].resolve([{id:'stale-shop'}]);await first;A.deepEqual(h.role(),{admin:true,shop:{id:'stale-shop'}})}
 }
});
test('same-user auth epoch invalidates role even with identical account ID; stale role/shop read cannot repopulate',async()=>{
 const h=harness(next);const role=h.c.identity();h.rpc[0].resolve(true);await tick();h.db[0].resolve([{id:'A-shop'}]);await role;A.equal(h.role().admin,true);
 h.change('A');await h.c.show('admin');A.deepEqual(h.role(),{admin:false,shop:null});A.equal(h.db.length,1);A(h.get('#view').textContent.includes(text('tg','forbidden')));
 const oldRead=h.c.identity();h.rpc[1].resolve(true);await tick();A.equal(h.db.length,2);
 h.change('A');const newRead=h.c.identity();h.rpc[2].resolve(false);await tick();A.equal(h.db.length,3);h.db[2].resolve([{id:'new-A-shop'}]);await newRead;h.db[1].resolve([{id:'old-A-shop'}]);await oldRead;
 A.deepEqual(h.role(),{admin:false,shop:{id:'new-A-shop'}});
});
test('same-UID epoch history result and stale error guarded independently of navigation; current read still renders',async()=>{
 for(const [source,guarded] of [[next,true]]){
  const h=harness(source),oldHistory=h.c.show('orders');A.equal(h.db.length,1);h.change('A');
  h.db[0].resolve([order('old')]);await oldHistory;A.equal(h.get('#view').textContent.includes('ordinary old'),!guarded);
  const newHistory=h.c.show('orders');h.db[1].resolve([order('new')]);await newHistory;A(h.get('#view').textContent.includes('ordinary new'));
  const fail=h.c.show('orders');h.change('A');h.db[2].reject(Error('old synthetic error'));await fail;A.equal(h.get('#notice').textContent.includes('old synthetic error'),!guarded);
 }
 const h=harness(next),stale=h.c.show('orders');await h.c.show('account');h.db[0].resolve([order('navigation')]);await stale;A(!h.get('#view').textContent.includes('ordinary navigation'));
});
test('seller and admin current-generation rows still display, stale navigation does not append',async()=>{
 const h=harness(next);vm.runInContext("shop={id:'shop-A',name:'Current seller',approved:true}",h.c);
 const seller=h.c.show('seller');await tick();h.db[0].resolve([{id:'new-p',title:'Current product',price:1,stock:1}]);await tick();
 A.equal(h.db.length,2);A(h.get('#view').textContent.includes('Current product'));h.db[1].resolve([]);await seller;
 vm.runInContext("admin=true",h.c);const admin=h.c.show('admin');await tick();h.db[2].resolve([{id:'s',name:'Current shop',approved:true}]);await tick();
 A(h.get('#view').textContent.includes('Current shop'));A.equal(h.db.length,4);h.db[3].resolve([]);await admin;
 const old=h.c.show('admin');await tick();await h.c.show('account');h.db[4].resolve([{id:'s',name:'Old shop',approved:true}]);await old;A(!h.get('#view').textContent.includes('Old shop'));
});
test('same-UID stale success/error cannot replace new #19 full visible order references in any locale',async()=>{
 const h=harness(next),oldRead=h.c.show('orders');h.change('A');
 const oldError=h.c.show('orders');h.change('A');
 const current=h.c.show('orders');
 const ids=['12345678-aaaa-4aaa-8aaa-aaaaaaaaaaaa','12345678-bbbb-4bbb-8bbb-bbbbbbbbbbbb'];
 h.db[2].resolve(ids.map((id,i)=>({...order('new'+i),id})));await current;
 const walk=n=>[n,...n.children.flatMap(walk)];
 const fields=()=>walk(h.get('#view')).filter(n=>n.tag==='textarea');
 A.deepEqual(fields().map(n=>n.value),ids);A(fields().every(n=>n.readOnly===true&&n.dir==='ltr'));
 h.db[0].resolve([order('obsolete')]);h.db[1].reject(Error('obsolete message'));await Promise.all([oldRead,oldError]);
 for(const lang of ['tg','en','ru']){
  h.c.setLocale(lang);A.deepEqual(fields().map(n=>n.value),ids);A(fields().every(n=>n.attributes['aria-label']===text(lang,'fullOrderReference')));
 }
 A.equal(h.db.length,3);A(!h.get('#notice').textContent.includes('obsolete'));A(!h.get('#view').textContent.includes('ordinary obsolete'));
});
