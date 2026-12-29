import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {renderCatalog} from '../web/catalog.js';
import {resolveLocale,text} from '../web/locale.js';
import {transitions,groupCart,money} from '../web/core.js';
const raw=fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const app=raw.replace(/^import .*\n/gm,'').split("for(const b of document.querySelectorAll('[data-view]'))")[0];
const products=[{id:'p1',shop_id:'s1',title:'Чой',price:.10,stock:5},{id:'p2',shop_id:'s2',title:'Нон',price:.75,stock:5}];
function harness({saved=null,fail=false,configured=true}={}){
 const nodes=new Map(),calls=[],writes=[];let attempt=0;
 function element(tag){
  let lead={nodeValue:''};const e={tag,children:[],attributes:{},dataset:{},value:'',style:{},focus(){},querySelectorAll(s){return walk(this).filter(n=>s==='form[data-cart-shop]'?n.tag==='form'&&n.dataset.cartShop!==undefined:s==='button[data-cart-action]'?n.tag==='button'&&n.dataset.cartAction!==undefined:false)},get firstChild(){return lead},get textContent(){return lead.nodeValue+this.children.map(x=>x.textContent).join('')},set textContent(v){lead.nodeValue=String(v);this.children=[]},append(...els){this.children.push(...els)},replaceChildren(...els){this.children=els},setAttribute(k,v){this.attributes[k]=v},isConnected:true,disabled:false};e.elements={namedItem:k=>walk(e).find(n=>n.name===k)};return e;
 }
 const get=s=>{if(!nodes.has(s))nodes.set(s,element(s));return nodes.get(s)};
 const walk=n=>[n,...n.children.flatMap(walk)];
 const document={documentElement:{lang:'tg'},querySelector:get,createElement:element,querySelectorAll(s){assert.equal(s,'[data-i18n]');return [...nodes.values()].flatMap(walk).filter(e=>Object.hasOwn(e.attributes,'data-i18n'))}};
 const c=vm.createContext({document,renderCatalog,resolveLocale,text,transitions,groupCart,money,configured,authGeneration:()=>0,localStorage:{getItem(k){assert.equal(k,'bozorcha.locale');if(fail)throw Error('storage unavailable');return saved},setItem(k,v){assert.equal(k,'bozorcha.locale');if(fail)throw Error('storage unavailable');writes.push([k,v]);}},current:()=>({user:{id:'buyer-fixture',email:'buyer@example.invalid'}}),db:async q=>{calls.push(['db',q]);return q.startsWith('bz_orders?')?[{id:'order-a-123456',status:'pending',total:.2,created_at:'2026-12-25T12:00:00Z',customer_name:'Synthetic',phone:'000',address:'Fixture',bz_order_items:[]}]:[]},rpc:async (name,body)=>{calls.push(['rpc',name,JSON.parse(JSON.stringify(body))]);if(name==='bz_checkout'&&++attempt===1)throw Error('synthetic transport');return '00000000-0000-4000-8000-000000000091'},crypto:{randomUUID:()=> 'synthetic-request-id'},FormData:class{constructor(form){this.fields=new Map(walk(form).filter(n=>n.name).map(n=>[n.name,n.value]))}get(k){return this.fields.get(k)}},login(){},signup(){},logout(){}});
 vm.runInContext(app,c);c.nav();vm.runInContext("shops=[{id:'s1',name:'Дӯкони аввал'},{id:'s2',name:'Дӯкони дуюм'}]",c);
 c.change(products[0],2);c.change(products[1],1);vm.runInContext("view='cart'",c);c.cartView();
 return {c,get,calls,walk,writes};
}

test('failed transport retries exact request across locale switches and preserves the unrelated seller',async()=>{
 const h=harness(),root=h.get('#view'),forms=h.walk(root).filter(n=>n.tag==='form'),fields=forms.map(f=>h.walk(f).filter(n=>n.name));
 for(const [i,list] of fields.entries())for(const f of list)f.value=f.name+' fixture '+i;
 const expected=fields.map(list=>list.map(f=>[f.name,f.value]));
 const liveFields=()=>h.walk(root).filter(n=>n.tag==='form').map(f=>h.walk(f).filter(n=>n.name).map(f=>[f.name,f.value]));
 h.c.setLocale('en');forms[0].onsubmit({preventDefault(){}});await new Promise(r=>setTimeout(r,0));
 assert.equal(h.get('#notice').textContent,text('en','checkoutUnknown'));
 assert.equal(h.get('#count').textContent,'3');
 assert.equal(vm.runInContext("requests.get('s1')",h.c),'synthetic-request-id');
 assert.equal(vm.runInContext("cart.get('p1').quantity",h.c),2);
 for(const lang of ['tg','ru','en']){h.c.setLocale(lang);assert.deepEqual(liveFields(),expected);}
 assert.equal(h.calls.length,1);
 const retryForm=h.walk(root).find(n=>n.tag==='form'&&n.dataset.cartShop==='s1');assert(h.walk(retryForm).some(n=>n.tag==='button'&&n.textContent===text('en','checkoutRetry')));retryForm.onsubmit({preventDefault(){}});await new Promise(r=>setTimeout(r,0));
 const checkout=h.calls.filter(x=>x[1]==='bz_checkout');
 assert.equal(checkout.length,2);assert.deepEqual(checkout[0],checkout[1]);
 assert.equal(h.get('#count').textContent,'1');assert.equal(vm.runInContext("cart.get('p2').quantity",h.c),1);
 assert.equal(vm.runInContext("requests.has('s1')",h.c),false);
 assert.deepEqual(liveFields(),[expected[1]]);await h.c.show('orders');
 const cancel=h.walk(root).find(x=>x.tag==='button'&&x.textContent==='Cancel');
 assert(cancel);h.c.setLocale('tg');assert.notEqual(cancel.textContent,'Cancel');
 assert.equal(h.calls.filter(x=>x[1]==='bz_change_status').length,0);
 cancel.onclick();await new Promise(r=>setTimeout(r,0));
 assert.deepEqual(h.calls.filter(x=>x[1]==='bz_change_status'),[['rpc','bz_change_status',{p_order:'order-a-123456',p_status:'cancelled'}]]);
});

test('only explicit locale preference writes, invalid fallback, storage denied and configuration screen without API calls',async()=>{
 for(const [saved,fail,expected] of [['en',false,'en'],['ru',false,'ru'],['RU',false,'tg'],['constructor',false,'tg'],[null,false,'tg'],['en',true,'tg']]){
  const h=harness({saved,fail,configured:false});const ctrl=h.get('#language');await h.c.show('catalog');
  assert.equal(ctrl.value,expected);assert.equal(ctrl.hidden,false);assert.equal(ctrl.attributes['aria-label'],text(expected,'language'));
  assert.equal(h.get('#initialLoading').textContent,text(expected,'loading'));
  assert.equal(h.calls.length,0);assert.equal(h.writes.length,0);
  assert(h.walk(h.get('#view')).some(n=>n.textContent===text(expected,'configuration')));
  ctrl.onchange({target:{value:'en'}});
  assert.equal(ctrl.value,'en');assert(h.walk(h.get('#view')).some(n=>n.textContent===text('en','configuration')));
  assert.equal(h.calls.length,0);assert.deepEqual(h.writes,fail?[]:[['bozorcha.locale','en']]);
  ctrl.onchange({target:{value:['en']}});
  assert.equal(ctrl.value,'tg');assert.equal(h.calls.length,0);
  assert.deepEqual(h.writes,fail?[]:[['bozorcha.locale','en'],['bozorcha.locale','tg']]);
 }
});
test('quantity buttons keep visible glyphs, translated names and two-seller form state across explicit language switch',()=>{
 const h=harness({saved:'tg'}),root=h.get('#view'),ctrl=h.get('#language');
 const buttons=h.walk(root).filter(n=>n.tag==='button'&&['−','+'].includes(n.textContent));
 assert.equal(buttons.length,4);
 const forms=h.walk(root).filter(n=>n.tag==='form');
 for(const form of forms)for(const f of h.walk(form).filter(n=>n.name))f.value='fixture '+f.name;
 for(const lang of ['en','ru','tg','en']){
  ctrl.onchange({target:{value:lang}});
  assert.equal(h.calls.length,0);assert.equal(h.get('#count').textContent,'3');
  assert.deepEqual(h.walk(root).filter(n=>n.tag==='form'),forms);
  for(const [i,b] of buttons.entries()){
   const expectedKey=i%2?'increaseQuantity':'decreaseQuantity';
   assert.equal(b.attributes['aria-label'],text(lang,expectedKey,{title:products[Math.floor(i/2)].title}));
   assert.equal(b.textContent,i%2?'+':'−');
  }
  for(const form of forms)for(const f of h.walk(form).filter(n=>n.name))assert.equal(f.value,'fixture '+f.name);
 }
 assert.deepEqual(h.writes,[['bozorcha.locale','en'],['bozorcha.locale','ru'],['bozorcha.locale','tg'],['bozorcha.locale','en']]);
});

test('a displayed stock-limit notice switches language without repeating action, altering form values or making requests',async()=>{
 const h=harness({saved:'tg'});h.c.change(products[0],5);await h.c.show('cart');
 const root=h.get('#view'),forms=h.walk(root).filter(n=>n.tag==='form'),ctrl=h.get('#language');
 const fields=forms.flatMap(f=>h.walk(f).filter(n=>n.name));
 for(const f of fields)f.value='fixture '+f.name;
 const before=fields.map(f=>f.value),plus=h.walk(root).find(n=>n.tag==='button'&&n.attributes['aria-label']===text('tg','increaseQuantity',{title:products[0].title}));assert(plus);
 plus.onclick();await new Promise(r=>setTimeout(r,0));
 assert.equal(h.get('#notice').textContent,text('tg','stockInsufficient'));
 assert.equal(h.get('#count').textContent,'6');assert.equal(h.calls.length,0);
 ctrl.onchange({target:{value:'en'}});
 assert.equal(h.get('#notice').textContent,text('en','stockInsufficient'));
 assert.equal(h.get('#notice').className,'error');assert.equal(h.get('#count').textContent,'6');
 assert.equal(h.calls.length,0);assert.deepEqual(fields.map(f=>f.value),before);
 assert.deepEqual(h.walk(root).filter(n=>n.tag==='form'),forms);
 ctrl.onchange({target:{value:'ru'}});assert.equal(h.get('#notice').textContent,text('ru','stockInsufficient'));
 ctrl.onchange({target:{value:'tg'}});assert.equal(h.get('#notice').textContent,text('tg','stockInsufficient'));
 assert.equal(h.calls.length,0);
});
