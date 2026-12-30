import test from 'node:test';import A from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {resolveLocale,text,dictionary} from '../web/locale.js';
import {transitions,groupCart,money} from '../web/core.js';
const src=fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').split("for(const b of document.querySelectorAll('[data-view]'))")[0];
const shop={id:'s1',name:'Fixture',description:'',contact:'',approved:true},product={id:'p1',title:'Tea',description:'leaf',category:'grocery',price:2,stock:4,active:true};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
function harness(){
 let user='seller',epoch=1,fail='',writeWait=null,readWait=null;
 const nodes=new Map(),calls=[];
 function element(tag){let lead={nodeValue:''};return {tag,children:[],attributes:{},value:'',get firstChild(){return lead},get textContent(){return lead.nodeValue+this.children.map(x=>x.textContent).join('')},set textContent(v){lead.nodeValue=String(v);this.children=[]},append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},setAttribute(k,v){this.attributes[k]=v}}}
 const get=s=>{if(!nodes.has(s))nodes.set(s,element(s));return nodes.get(s)};
 const walk=n=>[n,...n.children.flatMap(walk)];
 const document={documentElement:{lang:'tg'},querySelector:get,createElement:element,querySelectorAll:()=>[...nodes.values()].flatMap(walk).filter(n=>Object.hasOwn(n.attributes,'data-i18n'))};
 const c=vm.createContext({document,resolveLocale,text,transitions,groupCart,money,configured:true,authGeneration:()=>epoch,current:()=>user?{user:{id:user,email:'fixture@example.invalid'}}:null,localStorage:{getItem:()=>null,setItem(){}},db:async(q,opt)=>{
  calls.push([q,opt?JSON.parse(JSON.stringify(opt)):null]);
  if(opt){if(writeWait)await writeWait.promise;if(fail==='write')throw Error('write blocked');return null}
  const kind=q.startsWith('bz_products')?'products':'orders';
  if(kind==='products'&&readWait)await readWait.promise;
  if(fail===kind)throw Error(kind+' refresh failed');return kind==='products'?[product]:[];
 },rpc:async()=>false,renderCatalog:async()=>{},FormData:class{},login(){},signup(){},logout(){},fixtureShop:shop});
 vm.runInContext(src,c);vm.runInContext("shop=fixtureShop;view='seller'",c);
 const data=new Map([['title','Tea'],['description','leaf'],['category','grocery'],['price','2'],['stock','4'],['active','on']]);
 // Invoke actual form callback using submitKey capture, leaving full source localization and view logic active.
 c.capture=data;vm.runInContext("let captured;submitKey=(f,k,fn)=>captured=fn;productForm("+JSON.stringify(product)+")",c);
 const submit=()=>vm.runInContext('captured(capture)',c);
 return{c,get,walk,calls,submit,setFail:v=>fail=v,setUser:v=>{user=v;epoch++},holdWrite:()=>writeWait=deferred(),holdRead:()=>readWait=deferred(),writes:()=>calls.filter(([,v])=>v),button:()=>walk(get('#view')).find(n=>n.tag==='button'&&Object.values(dictionary).some(d=>n.textContent===d.retrySellerRefresh))};
}
test('actual binding localizes warning and retry across three languages; repeated failure adds no write',async()=>{
 for(const fail of ['products','orders']){
  const h=harness();h.setFail(fail);await h.submit();const initial=h.calls.length;A.equal(h.writes().length,1);const b=h.button();A(b);
  for(const lang of ['tg','en','ru']){
   h.c.setLocale(lang);A.equal(h.get('#notice').textContent,text(lang,'productRefreshFailed'));A.equal(b.textContent,text(lang,'retrySellerRefresh'));A.equal(h.calls.length,initial);A.equal(h.button(),b);
  }
  await b.onclick();await new Promise(r=>setImmediate(r));A(h.button());A.equal(h.writes().length,1);
  h.setFail('');h.button().onclick();await new Promise(r=>setImmediate(r));A.equal(h.writes().length,1);A.equal(h.get('#notice').textContent,text('ru','productSaved'));A(!h.button());
  A.deepEqual(h.writes()[0],['bz_products?id=eq.p1',{method:'PATCH',body:{title:'Tea',description:'leaf',category:'grocery',price:2,stock:4,active:true},prefer:'return=minimal'}]);
 }
 for(const lang of ['tg','en','ru']){const {productRefreshFailed,retrySellerRefresh,checkoutPending,checkoutUnknown,checkoutRetry,checkoutEditLocked,checkoutReconcile,cartQuantityChanged,...old}=dictionary[lang];A.equal(Object.keys(old).length,88);A(productRefreshFailed&&retrySellerRefresh)}
});
test('originating save or retry cannot refresh after navigation/account change before response',async()=>{
 for(const mode of ['navigation','account']){
  const h=harness(),d=h.holdWrite(),p=h.submit();
  if(mode==='navigation')await h.c.show('catalog');else h.setUser('another');
  d.resolve();await p;A.equal(h.calls.length,1);A.equal(h.writes().length,1);A(!h.button());A.equal(h.get('#notice').textContent,'');
 }
 const h=harness();h.setFail('products');await h.submit();const b=h.button(),count=h.calls.length;await h.c.show('catalog');h.setFail('');b.onclick();await new Promise(r=>setImmediate(r));A.equal(h.calls.length,count);A.equal(h.writes().length,1);
});
test('stale seller read after navigation does not overwrite new view or trigger a retry mutation',async()=>{
 const h=harness(),d=h.holdRead(),p=h.submit();await new Promise(r=>setImmediate(r));await h.c.show('catalog');d.reject(Error('obsolete read'));await p;A.equal(h.writes().length,1);A.equal(h.get('#notice').textContent,'');A(!h.button());
});
test('same generation user change OR same UID reauth while seller read is pending suppresses stale raw error',async()=>{
 for(const user of ['another','seller']){
  const h=harness(),d=h.holdRead(),p=h.submit();await new Promise(r=>setImmediate(r));h.setUser(user);d.reject(Error('obsolete read'));await p;A.equal(h.writes().length,1);A.equal(h.get('#notice').textContent,'');A(!h.button());
 }
});
test('same-UID reauth during accepted write or rejected write suppresses obsolete feedback; no retry',async()=>{
 for(const rejected of [false,true]){
  const h=harness(),d=h.holdWrite(),p=h.submit();h.setUser('seller');
  if(rejected)d.reject(Error('obsolete write'));else d.resolve();
  await p;A.equal(h.calls.length,1);A.equal(h.writes().length,1);A.equal(h.get('#notice').textContent,'');A(!h.button());
 }
});
test('old retry cannot clear new notice after same-UID reauth or navigation',async()=>{
 for(const mode of ['reauth','navigation']){
  const h=harness();h.setFail('products');await h.submit();const b=h.button(),count=h.calls.length;
  if(mode==='reauth')h.setUser('seller');else await h.c.show('catalog');
  h.c.msg('current notice');await b.onclick();A.equal(h.get('#notice').textContent,'current notice');A.equal(h.calls.length,count);A.equal(h.writes().length,1);
 }
});
