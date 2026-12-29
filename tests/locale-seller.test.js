import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {renderCatalog,buildCatalog} from '../web/catalog.js';
import {resolveLocale,text,dictionary} from '../web/locale.js';
import {transitions,groupCart,money} from '../web/core.js';
const raw=fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const app=raw.replace(/^import .*\n/gm,'').split("for(const b of document.querySelectorAll('[data-view]'))")[0];
const shop={id:'s1',name:'Дӯкон {title}',description:'Тавсиф 中文',contact:'000',approved:true};
const waiting={id:'s2',name:'Дӯкон 2',description:'Санҷиш',contact:'111',approved:false};
const product={id:'p1',shop_id:'s1',title:'Чой {reason} 中文',description:'Нав',category:'Нӯшокӣ',price:.25,stock:0,active:true};
const order={id:'order-test',status:'pending',total:.25,created_at:'2026-12-25T12:00:00Z',customer_name:'Fixture',phone:'000',address:'Fixture',bz_order_items:[]};
function harness(approved=true,active=true,stock=0,status='pending'){
 const s={...shop,approved};const pr={...product,active,stock};const o={...order,status};
 const nodes=new Map(),calls=[];
 function element(tag){
  let lead={nodeValue:''};return {tag,children:[],attributes:{},value:'',style:{},get firstChild(){return lead},get textContent(){return lead.nodeValue+this.children.map(x=>x.textContent).join('')},set textContent(v){lead.nodeValue=String(v);this.children=[]},append(...els){this.children.push(...els)},replaceChildren(...els){this.children=els},setAttribute(k,v){this.attributes[k]=v},isConnected:true,disabled:false};
 }
 const get=s=>{if(!nodes.has(s))nodes.set(s,element(s));return nodes.get(s)};
 const walk=n=>[n,...n.children.flatMap(walk)];
 const document={documentElement:{lang:'tg'},querySelector:get,createElement:element,querySelectorAll(s){assert.equal(s,'[data-i18n]');return [...nodes.values()].flatMap(walk).filter(e=>Object.hasOwn(e.attributes,'data-i18n'))}};
 const c=vm.createContext({document,renderCatalog,resolveLocale,text,transitions,groupCart,money,configured:true,authGeneration:()=>0,current:()=>({user:{id:'buyer-fixture',email:'buyer@example.invalid'}}),db:async (q,options)=>{calls.push(['db',q,options&&JSON.parse(JSON.stringify(options))]);if(options)throw Error('unexpected write');if(q.startsWith('bz_products?'))return [pr];if(q.startsWith('bz_shops?'))return [s,waiting];if(q.startsWith('bz_orders?'))return [o];return []},rpc:async (name,body)=>{calls.push(['rpc',name,JSON.parse(JSON.stringify(body))]);return 'order-test'},crypto:{randomUUID:()=> 'synthetic-request-id'},FormData:class{constructor(form){this.fields=new Map(walk(form).filter(n=>n.name&&(n.type!=='checkbox'||n.checked)).map(n=>[n.name,n.type==='checkbox'?'on':String(n.value)]))}get(k){return this.fields.get(k)}has(k){return this.fields.has(k)}[Symbol.iterator](){return this.fields[Symbol.iterator]()}},login(){},signup(){},logout(){},fixtureShop:s});
 vm.runInContext(app,c);c.nav();vm.runInContext("shop=fixtureShop;admin=true",c);
 return {c,get,calls,walk};
}


test('24 seller locale-state combinations preserve independent approval, visibility, stock, native form naming semantics and loaded-catalog rule',async()=>{
 for(const approved of [false,true])for(const active of [false,true])for(const stock of [0,5]){
  const h=harness(approved,active,stock),root=h.get('#view');await h.c.show('seller');
  const edit=h.walk(root).filter(n=>n.tag==='form')[2];
  const labels=h.walk(edit).filter(n=>n.tag==='label');
  assert.equal(labels.length,6);
  const initial=labels.map(l=>l.children[0]);
  const calls=h.calls.length;
  for(const lang of ['tg','en','ru']){
   h.c.setLocale(lang);
   assert.equal(h.calls.length,calls);
   assert.equal(h.walk(root).filter(n=>n.tag==='form')[2],edit);
   assert.deepEqual(labels.map(l=>l.children[0]),initial);
   const expected={title:'name',description:'description',category:'category',price:'price',stock:'stock',active:'visible'};
   for(const l of labels){
    const control=l.children[0];
    assert(['input','textarea'].includes(control.tag));
    assert.equal(l.firstChild.nodeValue,text(lang,expected[control.name]));
    assert(l.firstChild.nodeValue.length>0);
    assert.equal(l.children.length,1);
   }
   assert.equal(initial.find(c=>c.name==='active').checked,active);
   assert.equal(initial.find(c=>c.name==='stock').value,stock);
   assert(h.walk(root).some(n=>n.tag==='p'&&n.textContent===text(lang,approved?'shopApproved':'shopPending')));
   assert.equal(h.walk(root).find(n=>n.tag==='summary').textContent,product.title+' · '+money(product.price)+' · '+stock);
   assert.equal(buildCatalog([{...shop,approved}],[{...product,active,stock}]).length,approved&&active?1:0);
   const save=h.walk(edit).find(n=>n.tag==='button');
   assert.equal(save.type,'submit');assert.equal(save.textContent,text(lang,'save'));
  }
  assert.equal(h.calls.filter(c=>c[0]==='rpc'||c[2]).length,0);
 }
});
test('45 mode/status/locale scenarios retain canonical finite action sets and never query on locale changes',async()=>{
 const statuses=['pending','confirmed','shipped','fulfilled','cancelled'];
 const buyer={pending:['cancelled'],confirmed:[],shipped:[],fulfilled:[],cancelled:[]};
 const manager={pending:['confirmed','cancelled'],confirmed:['shipped','fulfilled','cancelled'],shipped:['fulfilled'],fulfilled:[],cancelled:[]};
 const statusKey={pending:'statusPending',confirmed:'statusConfirmed',shipped:'statusShipped',fulfilled:'statusFulfilled',cancelled:'statusCancelled'};
 const actionKey={confirmed:'actionConfirm',shipped:'actionShip',fulfilled:'actionFulfill',cancelled:'actionCancel'};
 for(const mode of ['buyer','seller','admin'])for(const status of statuses){
  const h=harness(true,true,0,status),root=h.get('#view');
  await h.c.show(mode==='buyer'?'orders':mode);
  const article=h.walk(root).find(n=>n.tag==='article'&&h.walk(n).some(c=>c.tag==='span'));
  assert(article);const count=h.calls.length;
  for(const lang of ['tg','en','ru']){
   h.c.setLocale(lang);
   assert.equal(h.calls.length,count);
   assert(h.walk(article).some(n=>n.tag==='span'&&n.textContent===text(lang,statusKey[status])));
   const details=h.walk(article).find(n=>n.tag==='details');assert(details);
   assert.equal(details.children[0].textContent,text(lang,'showOrderReference'));
   const reference=details.children[1];assert.equal(reference.tag,'textarea');assert.equal(reference.value,order.id);assert.equal(reference.readOnly,true);assert.equal(reference.dir,'ltr');assert.equal(reference.attributes['aria-label'],text(lang,'fullOrderReference'));
   const expected=(mode==='buyer'?buyer:manager)[status].map(s=>text(lang,actionKey[s]));
   assert.deepEqual(h.walk(article).filter(n=>n.tag==='button').map(n=>n.textContent),expected);
   assert(h.walk(article).filter(n=>n.tag==='button').every(n=>n.type==='button'&&n.textContent.length>0));
  }
  assert.equal(h.calls.filter(c=>c[0]==='rpc'||c[2]).length,0);
 }
});
test('translation key parity and strict fallback',()=>{
 const keys=Object.keys(dictionary.en).sort();
 assert.equal(keys.length,96);assert.deepEqual(keys,Object.keys(dictionary.tg).sort());assert.deepEqual(keys,Object.keys(dictionary.ru).sort());
 for(const k of keys)for(const lang of ['tg','ru']){assert(dictionary.en[k].trim()&&dictionary[lang][k].trim());assert.deepEqual((dictionary.en[k].match(/\{\w+\}/g)||[]).sort(),(dictionary[lang][k].match(/\{\w+\}/g)||[]).sort());}
 for(const invalid of [null,undefined,[],['en'],{},'EN','constructor','__proto__','RU',['ru']])assert.equal(resolveLocale(invalid),'tg');
 assert.equal(resolveLocale('ru'),'ru');assert.match(fs.readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),/<select[^>]*id="language"[^>]*hidden|<select[^>]*hidden[^>]*id="language"/);
});
