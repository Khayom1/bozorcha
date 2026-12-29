import test from 'node:test';
import A from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {transitions,groupCart,money} from '../web/core.js';
import * as original from '../web/locale.js';
const read=()=>fs.readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
const tick=async()=>{for(let i=0;i<18;i++)await Promise.resolve()};
function harness(src,dict){
 const calls=[],nodes=new Map();let seq=0,epoch=0,buyer='fixture-buyer';
 const walk=e=>[e,...e.children.flatMap(walk)];
 const element=tag=>{const attrs={},dataset={},children=[],lead={nodeValue:''};const e={tag,attrs,dataset,children,value:'',disabled:false,get firstChild(){return lead},get textContent(){return lead.nodeValue+children.map(x=>x.textContent).join('')},set textContent(v){lead.nodeValue=String(v);children.splice(0)},append(...xs){children.push(...xs)},replaceChildren(...xs){children.splice(0,children.length,...xs)},setAttribute(k,v){attrs[k]=v},focus(){},querySelectorAll(s){return walk(e).filter(x=>s==='form[data-cart-shop]'?x.tag==='form'&&x.dataset.cartShop!==undefined:s==='button[data-cart-action]'?x.tag==='button'&&x.dataset.cartAction!==undefined:s==='button[type="submit"]'?x.tag==='button'&&x.type==='submit':false)},querySelector(s){return this.querySelectorAll(s)[0]??null}};e.elements={namedItem:n=>walk(e).find(x=>x.name===n)};return e};
 const get=q=>{if(!nodes.has(q))nodes.set(q,element(q));return nodes.get(q)},root=get('#view');
 const document={documentElement:{lang:'tg'},createElement:element,querySelector:get,querySelectorAll(q){return [...nodes.values()].flatMap(walk).filter(x=>Object.hasOwn(x.attrs,q.slice(1,-1)))}};
 const c=vm.createContext({document,configured:true,current:()=>buyer?({user:{id:buyer}}):null,authGeneration:()=>epoch,resolveLocale:dict.resolveLocale,text:dict.text,transitions,groupCart,money,renderCatalog(){throw Error('no catalog request')},localStorage:{getItem:()=>null,setItem(){throw Error('unexpected storage')}},crypto:{randomUUID:()=> '00000000-0000-4000-8000-'+String(++seq).padStart(12,'0')},FormData:class{constructor(form){this.values=new Map(walk(form).filter(e=>e.name).map(e=>[e.name,e.value]))}get(k){return this.values.get(k)}},db:async()=>[],rpc:(name,payload)=>new Promise((resolve,reject)=>calls.push({name,body:JSON.parse(JSON.stringify(payload)),resolve,reject}))});
 vm.runInContext(src.replace(/^import .*\n/gm,'').split("for(const b of document.querySelectorAll('[data-view]'))")[0],c);
 vm.runInContext("shops=[{id:'a',name:'A'}];change({id:'p',shop_id:'a',title:'Чой',price:.1,stock:5},1)",c);
 const form=(seller='a')=>walk(root).find(e=>e.tag==='form'&&e.dataset.cartShop===seller);
 async function fill(seller='a',prefix='fixture'){for(const k of ['name','phone','address'])form(seller).elements.namedItem(k).value=prefix+' '+k}
 return {c,calls,form,fill,changeAccount(b){buyer=b;epoch++},async start(){await c.show('cart');await fill()},button:(seller='a')=>form(seller).querySelector('button[type="submit"]'),increase:()=>walk(root).find(e=>e.attrs['aria-label']===dict.text('tg','increaseQuantity',{title:'Чой'})),submit(seller='a'){return form(seller).onsubmit({preventDefault(){}})},state:()=>JSON.parse(vm.runInContext("JSON.stringify({cart:[...cart].map(([id,v])=>[id,v.quantity]),requests:[...requests],attempts:[...checkoutAttempts].map(([id,a])=>[id,a.state])})",c))};
}

const make=()=>harness(read('checkout-epoch-order-review'),original);
const id='00000000-0000-4000-8000-000000000091';
test('pending sender stays locked across rerender and navigation, other seller edit preserves draft, acceptance isolated',async()=>{
 const h=make();vm.runInContext("shops.push({id:'b',name:'B'});change({id:'q',shop_id:'b',title:'Нон',price:2,stock:5},1)",h.c);await h.start();await h.fill('b','B');
 h.submit();await tick();A.equal(h.calls.length,1);A(h.button().disabled);A(h.form().elements.namedItem('name').disabled);A(!h.button('b').disabled);
 await h.increase().onclick();A.deepEqual(h.state().cart,[['p',1],['q',1]]);
 await h.c.adjustCartQuantity(vm.runInContext("cart.get('q').product",h.c),'increase');A.deepEqual(h.state().cart,[['p',1],['q',2]]);A.equal(h.form('b').elements.namedItem('name').value,'B name');
 h.submit();await tick();A.equal(h.calls.length,1);
 await h.c.show('account');await h.c.show('cart');A(h.button().disabled);A.equal(h.form().elements.namedItem('name').value,'fixture name');h.submit();await tick();A.equal(h.calls.length,1);
 await h.fill('b','New B');h.calls[0].resolve(id);await tick();A.deepEqual(h.state().cart,[['q',2]]);A.equal(h.form('b').elements.namedItem('name').value,'New B name');A.equal(h.state().attempts.length,0);A.equal(h.state().requests.length,0);
});
test('ambiguous rejection and malformed receipt hold exact payload; explicit retry only; acceptance removes one seller',async()=>{
 const h=make();await h.start();h.submit();await tick();const body=h.calls[0].body;h.calls[0].reject(Error('synthetic HTTP 503'));await tick();A.deepEqual(h.state().attempts,[['a','unknown']]);A(!h.button().disabled);A(h.form().elements.namedItem('name').disabled);
 await h.increase().onclick();A.deepEqual(h.state().cart,[['p',1]]);A.equal(h.calls.length,1);
 await h.c.show('account');await h.c.show('cart');A.equal(h.form().elements.namedItem('name').value,'fixture name');h.form().elements.namedItem('name').value='injected change';h.submit();await tick();A.equal(h.calls.length,2);A.deepEqual(h.calls[1].body,body);
 h.calls[1].resolve('malformed');await tick();A.deepEqual(h.state().attempts,[['a','unknown']]);h.submit();await tick();A.equal(h.calls.length,3);A.deepEqual(h.calls[2].body,body);h.calls[2].resolve(id);await tick();A.deepEqual(h.state().cart,[]);A.deepEqual(h.state().attempts,[]);
});
