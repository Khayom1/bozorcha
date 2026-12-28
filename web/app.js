import {configured,current,login,signup,logout,db,rpc} from './api.js';
import {transitions,groupCart,money} from './core.js';
import {renderCatalog} from './catalog.js';
import {resolveLocale,text} from './locale.js';
const root=document.querySelector('#view'),notice=document.querySelector('#notice');
const languagePreference='bozorcha.locale';
let locale='tg';
try{locale=resolveLocale(localStorage.getItem(languagePreference))}catch{}
const bindings=new WeakMap();
function localize(el,key,values={},property='textContent'){
 const value=text(locale,key,values);
 if(property==='label') el.firstChild.nodeValue=value;
 else if(property==='aria-label') el.setAttribute(property,value);
 else el[property]=value;
 bindings.set(el,{key,values,property});el.setAttribute('data-i18n','');
 return el;
}
function setLocale(value){
 locale=resolveLocale(value);document.documentElement.lang=locale;document.querySelector('#language').value=locale;
 for(const el of document.querySelectorAll('[data-i18n]')){
  const binding=bindings.get(el);if(binding)localize(el,binding.key,binding.values,binding.property);
 }
}
for(const [selector,key] of [['[data-view=catalog]','navCatalog'],['#cartLabel','navCart'],['[data-view=orders]','navOrders'],['[data-view=seller]','navSeller'],['[data-view=admin]','navAdmin']])localize(document.querySelector(selector),key);
const languageControl=document.querySelector('#language');
localize(languageControl,'language',{},'aria-label');
const initialLoading=document.querySelector('#initialLoading');
if(initialLoading)localize(initialLoading,'loading');
setLocale(locale);languageControl.hidden=false;
languageControl.onchange=e=>{setLocale(e.target.value);try{localStorage.setItem(languagePreference,locale)}catch{}};

const statusKeys={pending:'statusPending',confirmed:'statusConfirmed',shipped:'statusShipped',fulfilled:'statusFulfilled',cancelled:'statusCancelled'};
const actionKeys={confirmed:'actionConfirm',shipped:'actionShip',fulfilled:'actionFulfill',cancelled:'actionCancel'};
let view='catalog',admin=false,shop=null,shops=[],generation=0;
const cart=new Map(),requests=new Map();
const uid=()=>current()?.user?.id;
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function add(p,...children){p.append(...children);return p;}
function msg(text,error=false){bindings.delete(notice);notice.textContent=text;notice.className=error?'error':'';}
function msgKey(key,values={},error=false){localize(notice,key,values);notice.className=error?'error':'';}
const stockLimitError=new Error('stockInsufficient');
async function run(fn,b){if(b)b.disabled=true;try{msg('');await fn()}catch(e){if(e===stockLimitError)msgKey('stockInsufficient',{},true);else msg(e.message||String(e),true)}finally{if(b)b.disabled=false}}
function btn(text,fn,primary=false){const b=node('button',text,primary?'primary':'');b.type='button';b.onclick=()=>run(fn,b);return b;}
function field(f,name,title,type='text',value='',required=true,key=null){const l=node('label',title),i=node(type==='textarea'?'textarea':'input');if(key)localize(l,key,{},'label');if(type!=='textarea')i.type=type;i.name=name;i.required=required;if(type==='checkbox')i.checked=Boolean(value);else i.value=value;add(f,add(l,i));return i;}
function form(title,key=null,values={}){const f=node('form',undefined,'panel stack');const label=node('h2',title);f.append(key?localize(label,key,values):label);return f;}
function fieldKey(f,name,key,type='text',value='',required=true){return field(f,name,text(locale,key),type,value,required,key);}
function formKey(key,values={}){return form(text(locale,key,values),key,values);}
function submit(f,label,fn,key=null){const b=node('button',label,'primary');if(key)localize(b,key);b.type='submit';f.append(b);f.onsubmit=e=>{e.preventDefault();run(()=>fn(new FormData(f)),b)};}
function submitKey(f,key,fn){return submit(f,text(locale,key),fn,key);}
function nav(){document.querySelector('#count').textContent=[...cart.values()].reduce((a,b)=>a+b.quantity,0);for(const v of ['orders','seller','admin'])document.querySelector('[data-view='+v+']').hidden=v==='admin'?!admin:!uid();localize(document.querySelector('#account'),uid()?'navAccount':'navSignIn');}
function heading(t,desc){root.append(node('h1',t));if(desc)root.append(node('p',desc,'muted'));}
function resetRequest(shopId){requests.delete(shopId);}
function change(p,n){if(n<1)cart.delete(p.id);else if(n>Math.min(p.stock,1000))throw stockLimitError;else cart.set(p.id,{product:p,quantity:n});resetRequest(p.shop_id);nav();}
async function identity(){admin=false;shop=null;if(uid()){admin=await rpc('bz_is_admin');const rows=await db('bz_shops?select=*&owner_id=eq.'+encodeURIComponent(uid()));shop=rows[0]||null;}nav();}
async function catalog(target){await renderCatalog(target,{db,node,btn,money,localize,onAdd:p=>{change(p,(cart.get(p.id)?.quantity||0)+1);msgKey('addedToCart');},onCatalog:rows=>{shops=rows;}});}
function cartView(){root.append(localize(node('h1'),'navCart'),localize(node('p',undefined,'muted'),'separateOrders'));if(!cart.size){root.append(localize(node('p'),'cartEmpty'));return;}for(const [shopId,items] of groupCart(cart)){const box=node('div',undefined,'panel stack');const sellerName=shops.find(s=>s.id===shopId)?.name;box.append(sellerName?node('h2',sellerName):localize(node('h2'),'navSeller'));let total=0;for(const item of items){const p=cart.get(item.id).product;total+=Number(p.price)*item.quantity;box.append(add(node('div',undefined,'row'),node('strong',p.title+' · '+money(p.price)),localize(btn('−',()=>{change(p,item.quantity-1);show('cart')}),'decreaseQuantity',{title:p.title},'aria-label'),node('span',String(item.quantity)),localize(btn('+',()=>{change(p,item.quantity+1);show('cart')}),'increaseQuantity',{title:p.title},'aria-label'),localize(btn('',()=>{change(p,0);show('cart')}),'remove')));}box.append(localize(node('strong'),'total',{amount:money(total)}));if(!uid()){box.append(localize(btn('',()=>show('account'),true),'signInRequired'));}else{const f=formKey('checkoutHeading');fieldKey(f,'name','name');fieldKey(f,'phone','phone','tel');fieldKey(f,'address','address','textarea');submitKey(f,'placeOrder',async d=>{if(!requests.has(shopId))requests.set(shopId,crypto.randomUUID());const id=await rpc('bz_checkout',{p_shop:shopId,p_items:items,p_name:d.get('name'),p_phone:d.get('phone'),p_address:d.get('address'),p_request:requests.get(shopId)});for(const x of items)cart.delete(x.id);requests.delete(shopId);nav();await show('orders');msgKey('orderAccepted',{id});});box.append(f);}root.append(box);}}
function account(){root.append(localize(node('h1'),'accountHeading'));if(uid()){root.append(current().user.email?node('p',current().user.email):localize(node('p'),'user'),localize(btn('',async()=>{await logout();cart.clear();requests.clear();await identity();await show('catalog');}),'signOut'));return;}for(const register of [false,true]){const f=formKey(register?'register':'navSignIn');fieldKey(f,'email','email','email');const pass=fieldKey(f,'password','password','password');pass.minLength=8;submitKey(f,register?'register':'signInAction',async d=>{if(register&&!await signup(d.get('email'),d.get('password'))){msgKey('emailConfirm');return;}if(!register)await login(d.get('email'),d.get('password'));await identity();await show('catalog');});root.append(f);}}
async function orders(target,mode){const filter=mode==='buyer'?'&buyer_id=eq.'+encodeURIComponent(uid()):mode==='seller'?'&shop_id=eq.'+encodeURIComponent(shop.id):'';const rows=await db('bz_orders?select=*,bz_order_items(title,quantity,unit_price)&order=created_at.desc&limit=100'+filter);if(!rows.length)target.append(localize(node('p'),'noOrders'));for(const o of rows){const c=node('article',undefined,'panel stack');const status=Object.hasOwn(statusKeys,o.status)?localize(node('span'),statusKeys[o.status]):node('span',o.status);const summary=add(node('strong',o.id.slice(0,8)+' · '),status,node('span',' · '+money(o.total)));const reference=node('textarea');reference.readOnly=true;reference.rows=2;reference.dir='ltr';reference.value=o.id;localize(reference,'fullOrderReference',{},'aria-label');const disclosure=add(node('details'),localize(node('summary'),'showOrderReference'),reference);add(c,summary,disclosure,node('small',new Date(o.created_at).toLocaleString()),node('p',o.customer_name+' · '+o.phone+' · '+o.address));for(const i of o.bz_order_items||[])c.append(node('p',i.title+' × '+i.quantity+' · '+money(i.unit_price)));for(const s of transitions(o.status,mode!=='buyer'))c.append(localize(btn('',async()=>{await rpc('bz_change_status',{p_order:o.id,p_status:s});await show(view);}),actionKeys[s]));target.append(c);}}
function shopForm(existing){const f=formKey(existing?'shopSettings':'openShop');fieldKey(f,'name','shopName','text',existing?.name||'');fieldKey(f,'description','description','textarea',existing?.description||'',false);fieldKey(f,'contact','publicContact','text',existing?.contact||'',false);submitKey(f,'save',async d=>{await db('bz_shops'+(existing?'?id=eq.'+existing.id:''),{method:existing?'PATCH':'POST',body:Object.fromEntries(d),prefer:'return=minimal'});await identity();await show('seller');msgKey('saved');});return f;}
function productForm(p){const f=formKey(p?'editProduct':'newProduct',p?{title:p.title}:{});fieldKey(f,'title','name','text',p?.title||'');fieldKey(f,'description','description','textarea',p?.description||'',false);fieldKey(f,'category','category','text',p?.category||'',false);const price=fieldKey(f,'price','price','number',p?.price||'');price.min='.01';price.step='.01';const stock=fieldKey(f,'stock','stock','number',p?.stock??0);stock.min='0';stock.step='1';fieldKey(f,'active','visible','checkbox',p?.active??true,false);submitKey(f,'save',async d=>{const body={title:d.get('title'),description:d.get('description'),category:d.get('category'),price:Number(d.get('price')),stock:Number(d.get('stock')),active:d.has('active')};if(!p)body.shop_id=shop.id;await db('bz_products'+(p?'?id=eq.'+p.id:''),{method:p?'PATCH':'POST',body,prefer:'return=minimal'});await show('seller');msgKey('productSaved');});return f;}
async function seller(target){root.append(localize(node('h1'),'sellerHeading'));target.append(shopForm(shop));if(!shop)return;target.append(localize(node('p'),shop.approved?'shopApproved':'shopPending'));const rows=await db('bz_products?select=*&shop_id=eq.'+shop.id+'&order=created_at.desc&limit=1000');target.append(productForm(null),localize(node('h2'),'myProducts'));for(const p of rows){const details=node('details',undefined,'panel');details.append(node('summary',p.title+' · '+money(p.price)+' · '+p.stock),productForm(p));target.append(details);}target.append(localize(node('h2'),'shopOrders'));await orders(target,'seller');}
async function adminView(target){root.append(localize(node('h1'),'adminHeading'));const rows=await db('bz_shops?select=*&order=created_at.desc&limit=1000');target.append(localize(node('h2'),'sellers'));for(const s of rows)target.append(add(node('article',undefined,'panel'),node('h3',s.name),node('p',s.description),localize(node('p'),s.approved?'approved':'notApproved'),localize(btn('',async()=>{await rpc('bz_approve',{p_shop:s.id,p_approved:!s.approved});await show('admin');}),s.approved?'revokeApproval':'approve')));target.append(localize(node('h2'),'allOrders'));await orders(target,'admin');}
async function show(v){view=v;const token=++generation;root.replaceChildren();const target=node('div');root.append(target);if(!configured){heading('Bozorcha · Open Source');root.append(localize(node('p',undefined,'muted'),'configuration'));return;}if(['seller','orders','admin'].includes(v)&&!uid()){account();return;}if(v==='admin'&&!admin){root.append(localize(node('h1'),'forbidden'));return;}try{if(v==='catalog')await catalog(target);else if(v==='cart')cartView();else if(v==='account')account();else if(v==='seller')await seller(target);else if(v==='admin')await adminView(target);else if(v==='orders'){root.append(localize(node('h1'),'myPurchases'));await orders(target,'buyer');}}catch(e){if(token===generation)msg(e.message,true);}}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>run(()=>show(b.dataset.view),b);
document.querySelector('.brand').onclick=e=>{e.preventDefault();run(()=>show('catalog'))};
nav();run(async()=>{if(configured)await identity();await show('catalog');});
