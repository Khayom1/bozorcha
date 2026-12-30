import test from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {transitions,groupCart,money} from '../web/core.js';
import {resolveLocale,text,dictionary} from '../web/locale.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('web/app.js');
const p={id:'p',shop_id:'a',title:'Чой',price:.10,stock:4},q={id:'q',shop_id:'b',title:'Нон',price:.75,stock:3};
const fields=['name','phone','address'];
function create(){
 let focus=null,uid='buyer-a',epoch=0,calls=0,seq=0;const rpcCalls=[];
 const walk=e=>[e,...e.children.flatMap(walk)];
 const element=tag=>{
  const children=[],attributes={},dataset={},lead={nodeValue:''};
  const e={tag,children,attributes,dataset,value:'',disabled:false,get firstChild(){return lead},get textContent(){return lead.nodeValue+children.map(x=>x.textContent).join('')},set textContent(v){lead.nodeValue=String(v);children.splice(0)},append(...xs){children.push(...xs)},replaceChildren(...xs){children.splice(0,children.length,...xs)},setAttribute(k,v){attributes[k]=v},focus(){focus=e},querySelectorAll(s){return walk(e).filter(x=>s==='form[data-cart-shop]'?x.tag==='form'&&x.dataset.cartShop!==undefined:s==='button[data-cart-action]'?x.tag==='button'&&x.dataset.cartAction!==undefined:s==='button[type="submit"]'?x.tag==='button'&&x.type==='submit':false)},querySelector(s){return this.querySelectorAll(s)[0]??null}};
  e.elements={namedItem:k=>walk(e).find(x=>x.name===k)};
  return e;
 };
 const nodes=new Map(),get=k=>{if(!nodes.has(k))nodes.set(k,element(k));return nodes.get(k)},root=get('#view'),notice=get('#notice');
 const document={documentElement:{lang:'tg'},createElement:element,querySelector:get,querySelectorAll(s){return [...nodes.values()].flatMap(walk).filter(x=>s==='[data-i18n]'&&Object.hasOwn(x.attributes,'data-i18n'))}};
 const fail=()=>{calls++;throw Error('unexpected API or storage write')};
 const env=vm.createContext({document,configured:true,current:()=>uid?{user:{id:uid}}:null,authGeneration:()=>epoch,renderCatalog:fail,db:async()=>[],rpc:(name,payload)=>new Promise((resolve,reject)=>rpcCalls.push({name,payload:JSON.parse(JSON.stringify(payload)),resolve,reject})),crypto:{randomUUID:()=> '00000000-0000-4000-8000-'+String(++seq).padStart(12,'0')},FormData:class{constructor(f){this.map=new Map(walk(f).filter(x=>x.name).map(x=>[x.name,x.value]))}get(k){return this.map.get(k)}},login:fail,signup:fail,logout:fail,localStorage:{getItem:()=>null,setItem:fail},transitions,groupCart,money,resolveLocale,text});
 vm.runInContext(source.replace(/^import .*\n/gm,'').split("for(const b of document.querySelectorAll('[data-view]'))")[0],env);
 vm.runInContext("shops=[{id:'a',name:'A'},{id:'b',name:'B'}];",env);
 env.change(p,2);env.change(q,1);
 const form=k=>walk(root).find(x=>x.tag==='form'&&x.dataset.cartShop===k);
 const values=k=>fields.map(f=>form(k).elements.namedItem(f).value);
 return {env,root,notice,form,values,get,walk,focus:()=>focus,calls:()=>calls,rpcCalls,owner:v=>{uid=v;epoch++},submit:k=>form(k).onsubmit({preventDefault(){}}),state:()=>JSON.parse(vm.runInContext("JSON.stringify({cart:[...cart].map(([id,v])=>[id,v.quantity]),attempts:[...checkoutAttempts].map(([k,a])=>[k,a.state]),requests:[...requests],reconcile:[...reconcileBuyers]})",env)),button:(k,a)=>walk(root).find(x=>x.dataset.cartProduct===k&&x.dataset.cartAction===a),requests:()=>JSON.parse(vm.runInContext("JSON.stringify([...requests])",env)),async start(){await env.show('cart');for(const k of ['a','b'])for(const f of fields)form(k).elements.namedItem(f).value=k+' '+f+' 中文'}};
}

const tick=async()=>{for(let i=0;i<18;i++)await Promise.resolve()};const id='00000000-0000-4000-8000-0000000000a1';
test('independent two-seller pending and accepted out of order, locale and inactive stale form guarded',async()=>{
 const h=create();await h.start();const stale=h.form('a'),beforeB=h.values('b');
 h.submit('a');await tick();A.equal(h.rpcCalls.length,1);A(h.form('a').querySelector('button[type="submit"]').disabled);A.deepEqual(h.values('b'),beforeB);
 stale.onsubmit({preventDefault(){}});await tick();A.equal(h.rpcCalls.length,1); // detached callback
 A.throws(()=>h.env.change(p,3));A.equal(h.state().cart[0][1],2);
 h.submit('b');await tick();A.equal(h.rpcCalls.length,2);A.notEqual(h.rpcCalls[0].payload.p_request,h.rpcCalls[1].payload.p_request);
 h.rpcCalls[0].resolve(id);await tick();A.deepEqual(h.state().cart,[['q',1]]);A.deepEqual(h.state().attempts,[['b','pending']]);A.deepEqual(h.values('b'),beforeB);
 for(const lang of ['en','ru','tg']){h.env.setLocale(lang);A(h.form('b').querySelector('button[type="submit"]').disabled);A(h.form('b').textContent.includes(text(lang,'checkoutPending')));A.deepEqual(h.values('b'),beforeB)}
 h.rpcCalls[1].reject(Error('ordinary transport failure'));await tick();A.deepEqual(h.state().attempts,[['b','unknown']]);const payload=h.rpcCalls[1].payload;
 h.submit('b');await tick();A.equal(h.rpcCalls.length,3);A.deepEqual(h.rpcCalls[2].payload,payload);h.rpcCalls[2].resolve(id);await tick();A.deepEqual(h.state().cart,[]);A.equal(h.calls(),0);
});
test('same-UID new epoch does not allow former response to clear new cart; unresolved hold, contacts cleared',async()=>{
 const h=create();await h.start();const old=h.form('a'),oldContact=h.values('a');
 h.submit('a');await tick();h.owner('buyer-a');await h.env.show('account');A.deepEqual(h.state().cart,[]);A.deepEqual(h.state().attempts,[]);A.deepEqual(h.state().reconcile,['buyer-a']);
 h.env.change(p,1);await h.env.show('cart');A.deepEqual(h.values('a'),['','','']);A.notDeepEqual(h.values('a'),oldContact);A(h.form('a').querySelector('button[type="submit"]').disabled);
 old.onsubmit({preventDefault(){}});h.submit('a');await tick();A.equal(h.rpcCalls.length,1);
 h.rpcCalls[0].resolve(id);await tick();A.deepEqual(h.state().cart,[['p',1]]);A.deepEqual(h.state().attempts,[]);A(!h.notice.textContent.includes(id));A.equal(h.calls(),0);
});
test('different buyer independent; stale acknowledgement cannot clear new buyer pending request',async()=>{
 const h=create();await h.start();h.submit('a');await tick();h.owner('buyer-b');await h.env.show('account');h.env.change(p,1);await h.env.show('cart');A.deepEqual(h.values('a'),['','','']);for(const f of fields)h.form('a').elements.namedItem(f).value='new '+f;
 h.submit('a');await tick();A.equal(h.rpcCalls.length,2);const newId=h.rpcCalls[1].payload.p_request;A.deepEqual(h.state().attempts,[['a','pending']]);
 h.rpcCalls[0].resolve(id);await tick();A.deepEqual(h.state().cart,[['p',1]]);A.deepEqual(h.state().requests,[['a',newId]]);A(h.form('a').querySelector('button[type="submit"]').disabled);
 h.rpcCalls[1].resolve('bad receipt');await tick();A.deepEqual(h.state().attempts,[['a','unknown']]);A.deepEqual(h.values('a'),fields.map(f=>'new '+f));A.equal(h.calls(),0);
});
test('all three locale dictionaries contain the same checkout status labels',()=>{
 for(const lang of ['tg','en','ru'])for(const key of ['checkoutPending','checkoutUnknown','checkoutRetry','checkoutEditLocked','checkoutReconcile','cartQuantityChanged'])A(dictionary[lang][key].trim());
});
test('explicit retries after HTTP 503 and malformed acknowledgement retain exact immutable payload and other seller data',async()=>{
 const h=create();await h.start();const b=h.values('b');
 h.submit('a');await tick();const original=h.rpcCalls[0].payload;
 h.rpcCalls[0].reject(Error('synthetic HTTP 503'));await tick();
 A.deepEqual(h.state().attempts,[['a','unknown']]);A.equal(h.rpcCalls.length,1);
 for(const lang of ['en','ru','tg']){
  h.env.setLocale(lang);A(h.form('a').textContent.includes(text(lang,'checkoutUnknown')));A.deepEqual(h.values('b'),b);
 }
 A.throws(()=>h.env.change(p,1));A.deepEqual(h.state().cart,[['p',2],['q',1]]);
 // A disabled input is not a trusted data source; retry uses the frozen request instead.
 for(const field of fields)h.form('a').elements.namedItem(field).value='mutated fixture';
 h.submit('a');await tick();A.deepEqual(h.rpcCalls[1].payload,original);
 h.rpcCalls[1].resolve({id:'not a UUID value'});await tick();
 A.deepEqual(h.state().attempts,[['a','unknown']]);A.equal(h.rpcCalls.length,2);
 h.submit('a');await tick();A.deepEqual(h.rpcCalls[2].payload,original);h.rpcCalls[2].resolve(id);await tick();
 A.equal(h.rpcCalls.length,3);A.deepEqual(h.state().cart,[['q',1]]);A.deepEqual(h.values('b'),b);A.equal(h.state().attempts.length,0);
 A(h.notice.textContent.includes(id));A.equal(h.calls(),0);
});

const ids={a:'00000000-0000-4000-8000-0000000000a1',b:'00000000-0000-4000-8000-0000000000b2'};
const panel=h=>h.walk(h.root).find(e=>e.tag==='section'&&e.attributes['aria-label']===text(h.env.resolveLocale(vm.runInContext('locale',h.env)),'acceptedThisSession'));
const refs=h=>h.walk(h.root).filter(x=>x.tag==='textarea'&&x.readOnly).map(x=>x.value);
test('both completion orders: accepted ID persists through unknown, exact retry, empty cart, three language switches',async()=>{
 for(const first of ['a','b']){
  const second=first==='a'?'b':'a',h=create();await h.start();
  h.submit('a');await tick();h.submit('b');await tick();const at={a:0,b:1};
  h.rpcCalls[at[first]].resolve(ids[first]);await tick();
  A.deepEqual(refs(h),[ids[first]]);const other=h.values(second);
  h.rpcCalls[at[second]].reject(Error('synthetic transport'));await tick();A.deepEqual(refs(h),[ids[first]]);A.deepEqual(h.values(second),other);A(h.form(second).textContent.includes(text('tg','checkoutUnknown')));
  for(const lang of ['en','ru','tg']){h.env.setLocale(lang);const region=panel(h);A(region);A.equal(h.walk(region).filter(x=>x.attributes.role==='status').length,0);const ref=h.walk(region).find(e=>e.tag==='textarea');A.equal(ref.value,ids[first]);A.equal(ref.dir,'ltr');A.equal(ref.attributes['aria-label'],text(lang,'fullOrderReference'));A.deepEqual(h.values(second),other)}
  const orig=h.rpcCalls[at[second]].payload;h.submit(second);await tick();A.deepEqual(h.rpcCalls[2].payload,orig);h.rpcCalls[2].resolve(ids[second]);await tick();A.deepEqual(h.state().cart,[]);A.deepEqual(refs(h),[ids[first],ids[second]]);A.equal(h.focus(),null);A.equal(h.calls(),0);
 }
});
test('UID changes, same UID epoch, and stale old response hide existing receipt and global notice',async()=>{
 for(const owner of ['buyer-a','buyer-b',null]){
  const h=create();await h.start();h.submit('a');await tick();h.rpcCalls[0].resolve(ids.a);await tick();A.deepEqual(refs(h),[ids.a]);
  h.submit('b');await tick();const detached=panel(h);h.owner(owner);
  // A stale async completion observes the new generation and clears visible receipt.
  h.rpcCalls[1].resolve(ids.b);await tick();A.equal(detached.hidden,true);A.deepEqual(detached.children,[]);A.deepEqual(refs(h),[]);A(!h.notice.textContent.includes(ids.a));A(!h.notice.textContent.includes(ids.b));
  await h.env.show('cart');A.deepEqual(refs(h),[]);A.equal(h.calls(),0);A.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([...acceptedReceipts.values()])',h.env)),[]);
 }
});
