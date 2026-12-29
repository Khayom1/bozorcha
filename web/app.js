import {configured,current,login,signup,logout,db,rpc,authGeneration} from './api.js';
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
languageControl.onchange=e=>{syncAcceptedReceipts();setLocale(e.target.value);try{localStorage.setItem(languagePreference,locale)}catch{}};

const statusKeys={pending:'statusPending',confirmed:'statusConfirmed',shipped:'statusShipped',fulfilled:'statusFulfilled',cancelled:'statusCancelled'};
const actionKeys={confirmed:'actionConfirm',shipped:'actionShip',fulfilled:'actionFulfill',cancelled:'actionCancel'};
let view='catalog',admin=false,shop=null,shops=[],generation=0,identityTicket=0,roleEpoch=authGeneration();
const cart=new Map(),requests=new Map();
const uid=()=>current()?.user?.id;
const checkoutAttempts=new Map();
const reconcileBuyers=new Set();
let cartOwner=uid(),cartEpoch=authGeneration();
// Confirmed receipts contain only seller label and acknowledged order ID, in page memory.
const acceptedReceipts=new Map();
let receiptOwner=uid(),receiptEpoch=authGeneration(),receiptPanel=null;
function syncAcceptedReceipts(){
 const buyer=uid(),epoch=authGeneration();
 if(buyer===receiptOwner&&epoch===receiptEpoch)return;
 acceptedReceipts.clear();receiptOwner=buyer;receiptEpoch=epoch;
 if(receiptPanel){receiptPanel.replaceChildren();receiptPanel.hidden=true;receiptPanel=null;}
 if(bindings.get(notice)?.key==='orderAccepted')msg('');
}
function renderAcceptedReceipts(){
 syncAcceptedReceipts();
 if(!uid()||!acceptedReceipts.size)return;
 const section=localize(node('section',undefined,'panel stack'),'acceptedThisSession',{},'aria-label');
 section.append(localize(node('h2'),'acceptedThisSession'));
 for(const {seller,id} of acceptedReceipts.values()){
  const ref=node('textarea');ref.readOnly=true;ref.rows=2;ref.dir='ltr';ref.value=id;
  localize(ref,'fullOrderReference',{},'aria-label');
  section.append(add(node('div',undefined,'stack'),node('strong',seller),ref));
 }
 root.append(section);receiptPanel=section;
}

function syncCheckoutOwner(){
 syncAcceptedReceipts();
 const buyer=uid(),epoch=authGeneration();
 if(buyer===cartOwner&&epoch===cartEpoch)return false;
 if(cartOwner&&checkoutAttempts.size)reconcileBuyers.add(cartOwner);
 if(cartOwner)cart.clear();
 requests.clear();checkoutAttempts.clear();cartOwner=buyer;cartEpoch=epoch;return true;
}
function checkoutAttempt(shopId){const a=checkoutAttempts.get(shopId);return a?.buyer===uid()&&a?.epoch===authGeneration()?a:null;}
function checkoutLocked(shopId){return Boolean(checkoutAttempt(shopId));}
function checkoutMessage(shopId){return checkoutAttempt(shopId)?.state==='pending'?'checkoutPending':'checkoutUnknown';}
const validReceipt=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const checkoutBlocked=new Error('checkoutLocked');

function viewGuard(){const token=generation,buyer=uid(),epoch=authGeneration();return ()=>token===generation&&buyer===uid()&&epoch===authGeneration();}
function resetStaleRoles(){if(roleEpoch!==authGeneration()){admin=false;shop=null;roleEpoch=authGeneration();}}

function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function add(p,...children){p.append(...children);return p;}
function msg(text,error=false){bindings.delete(notice);notice.textContent=text;notice.className=error?'error':'';}
function msgKey(key,values={},error=false){localize(notice,key,values);notice.className=error?'error':'';}
const stockLimitError=new Error('stockInsufficient');
async function run(fn,b){if(b)b.disabled=true;try{msg('');await fn()}catch(e){if(e===stockLimitError)msgKey('stockInsufficient',{},true);else if(e===checkoutBlocked)msgKey('checkoutEditLocked',{},true);else msg(e.message||String(e),true)}finally{syncAcceptedReceipts();if(b)b.disabled=false}}
function btn(text,fn,primary=false){const b=node('button',text,primary?'primary':'');b.type='button';b.onclick=()=>run(fn,b);return b;}
function field(f,name,title,type='text',value='',required=true,key=null){const l=node('label',title),i=node(type==='textarea'?'textarea':'input');if(key)localize(l,key,{},'label');if(type!=='textarea')i.type=type;i.name=name;i.required=required;if(type==='checkbox')i.checked=Boolean(value);else i.value=value;add(f,add(l,i));return i;}
function form(title,key=null,values={}){const f=node('form',undefined,'panel stack');const label=node('h2',title);f.append(key?localize(label,key,values):label);return f;}
function fieldKey(f,name,key,type='text',value='',required=true){return field(f,name,text(locale,key),type,value,required,key);}
function formKey(key,values={}){return form(text(locale,key,values),key,values);}
function submit(f,label,fn,key=null){const b=node('button',label,'primary');if(key)localize(b,key);b.type='submit';f.append(b);f.onsubmit=e=>{e.preventDefault();run(()=>fn(new FormData(f)),b)};}
function submitKey(f,key,fn){return submit(f,text(locale,key),fn,key);}
function nav(){resetStaleRoles();document.querySelector('#count').textContent=[...cart.values()].reduce((a,b)=>a+b.quantity,0);for(const v of ['orders','seller','admin'])document.querySelector('[data-view='+v+']').hidden=v==='admin'?!admin:!uid();localize(document.querySelector('#account'),uid()?'navAccount':'navSignIn');}
function heading(t,desc){root.append(node('h1',t));if(desc)root.append(node('p',desc,'muted'));}
function resetRequest(shopId){requests.delete(shopId);}
function change(p,n){syncCheckoutOwner();if(checkoutLocked(p.shop_id))throw checkoutBlocked;if(n<1)cart.delete(p.id);else if(n>Math.min(p.stock,1000))throw stockLimitError;else cart.set(p.id,{product:p,quantity:n});resetRequest(p.shop_id);nav();}
async function identity(){
 syncCheckoutOwner();
 const buyer=uid(),epoch=authGeneration(),ticket=++identityTicket;const valid=()=>buyer===uid()&&epoch===authGeneration()&&ticket===identityTicket;
 admin=false;shop=null;roleEpoch=epoch;nav();
 if(!buyer)return;
 try{
  const isAdmin=await rpc('bz_is_admin');if(!valid())return;
  const rows=await db('bz_shops?select=*&owner_id=eq.'+encodeURIComponent(buyer));if(!valid())return;
  admin=isAdmin===true;shop=rows[0]||null;nav();
 }catch(e){if(valid())throw e;}
}
async function catalog(target){await renderCatalog(target,{db,node,btn,money,localize,onAdd:p=>{change(p,(cart.get(p.id)?.quantity||0)+1);msgKey('addedToCart');},onCatalog:rows=>{shops=rows;}});}
const checkoutFields=['name','phone','address'];
function checkoutForms(){return [...root.querySelectorAll('form[data-cart-shop]')];}
// The drafts are held only for this synchronous same-view render, never in storage.
async function adjustCartQuantity(product,action){
 if(view!=='cart'||!cart.has(product.id))return;
 const forms=checkoutForms(),buyer=uid(),epoch=authGeneration();
 if(syncCheckoutOwner()||checkoutLocked(product.shop_id)){msgKey('checkoutEditLocked',{},true);return;}
 const drafts=new Map(forms.filter(f=>f.dataset.cartOwner===buyer).map(f=>[f.dataset.cartShop,checkoutFields.map(name=>f.elements.namedItem(name).value)]));
 const quantity=action==='remove'?0:cart.get(product.id).quantity+(action==='increase'?1:-1);
 try{change(product,quantity);}catch(e){if(e===stockLimitError)msgKey('stockInsufficient',{},true);else msg(e.message||String(e),true);return;}
 const token=generation+1;
 await show('cart',drafts);
 if(view!=='cart'||generation!==token||uid()!==buyer||authGeneration()!==epoch)return;
 const buttons=[...root.querySelectorAll('button[data-cart-action]')];
 const same=buttons.find(b=>b.dataset.cartProduct===product.id&&b.dataset.cartAction===action);
 (same||buttons.find(b=>b.dataset.cartSeller===product.shop_id)||buttons[0]||document.querySelector('[data-view="cart"]')).focus({preventScroll:true});
 msgKey('cartQuantityChanged',{title:product.title,count:quantity});
}
function cartQuantityButton(label,product,action){
 const b=node('button',label);b.type='button';b.dataset.cartAction=action;b.dataset.cartProduct=product.id;b.dataset.cartSeller=product.shop_id;
 b.disabled=checkoutLocked(product.shop_id);b.onclick=()=>adjustCartQuantity(product,action);
 return action==='remove'?localize(b,'remove'):localize(b,action==='decrease'?'decreaseQuantity':'increaseQuantity',{title:product.title},'aria-label');
}
function captureCartDrafts(){return new Map(checkoutForms().filter(f=>f.dataset.cartOwner===uid()).map(f=>[f.dataset.cartShop,checkoutFields.map(name=>f.elements.namedItem(name).value)]));}
function renderCheckoutState(key,values={},error=false){
 if(view==='cart'){const drafts=captureCartDrafts();void show('cart',drafts);}
 msgKey(key,values,error);
}
async function checkoutSeller(f,shopId,buyer,epoch){
 if(syncCheckoutOwner()||view!=='cart'||!buyer||buyer!==uid()||epoch!==authGeneration()||!checkoutForms().includes(f))return;
 if(reconcileBuyers.has(buyer)){msgKey('checkoutReconcile',{},true);return;}
 let attempt=checkoutAttempt(shopId);
 if(attempt?.state==='pending')return;
 if(!attempt){
  const items=groupCart(cart).get(shopId);if(!items?.length)return;
  const d=new FormData(f);if(!requests.has(shopId))requests.set(shopId,crypto.randomUUID());
  const payload=Object.freeze({p_shop:shopId,p_items:Object.freeze(items.map(item=>Object.freeze({...item}))),p_name:d.get('name'),p_phone:d.get('phone'),p_address:d.get('address'),p_request:requests.get(shopId)});
  attempt={buyer,epoch,payload,state:'pending',ticket:null};checkoutAttempts.set(shopId,attempt);
 }
 attempt.state='pending';const ticket={};attempt.ticket=ticket;
 renderCheckoutState('checkoutPending');
 const active=()=>buyer===uid()&&epoch===authGeneration()&&checkoutAttempts.get(shopId)===attempt&&attempt.ticket===ticket&&attempt.state==='pending';
 let id;
 try{id=await rpc('bz_checkout',attempt.payload);if(!validReceipt(id))throw Error('Unknown checkout result');}
 catch{if(!active()){syncAcceptedReceipts();return;}attempt.state='unknown';renderCheckoutState('checkoutUnknown',{},true);return;}
 if(!active()){syncAcceptedReceipts();return;}
 syncAcceptedReceipts();
 if(!acceptedReceipts.has(id.toLowerCase()))acceptedReceipts.set(id.toLowerCase(),{seller:shops.find(s=>s.id===shopId)?.name||shopId,id});
 for(const item of attempt.payload.p_items)cart.delete(item.id);
 checkoutAttempts.delete(shopId);requests.delete(shopId);nav();
 // A valid acknowledgement is distinct from any optional history retrieval.
 renderCheckoutState('orderAccepted',{id});
}
function checkoutForm(shopId,drafts){
 const f=formKey('checkoutHeading'),buyer=uid(),epoch=authGeneration(),attempt=checkoutAttempt(shopId);
 f.dataset.cartShop=shopId;f.dataset.cartOwner=buyer;
 const values=attempt?[attempt.payload.p_name,attempt.payload.p_phone,attempt.payload.p_address]:(drafts.get(shopId)||[]);
 const inputs=[fieldKey(f,'name','name','text',values[0]??''),fieldKey(f,'phone','phone','tel',values[1]??''),fieldKey(f,'address','address','textarea',values[2]??'')];
 inputs.forEach(i=>i.disabled=Boolean(attempt));
 const blocked=reconcileBuyers.has(buyer);
 if(attempt||blocked){const status=localize(node('p',undefined,'muted'),blocked?'checkoutReconcile':checkoutMessage(shopId));status.setAttribute('role','status');f.append(status);}
 const b=localize(node('button',undefined,'primary'),attempt?.state==='unknown'?'checkoutRetry':'placeOrder');b.type='submit';b.disabled=blocked||attempt?.state==='pending';f.append(b);
 f.onsubmit=e=>{e.preventDefault();if(!b.disabled)return checkoutSeller(f,shopId,buyer,epoch);};
 return f;
}
function cartView(drafts=new Map()){root.append(localize(node('h1'),'navCart'),localize(node('p',undefined,'muted'),'separateOrders'));if(!cart.size){root.append(localize(node('p'),'cartEmpty'));return;}for(const [shopId,items] of groupCart(cart)){const box=node('div',undefined,'panel stack');const sellerName=shops.find(s=>s.id===shopId)?.name;box.append(sellerName?node('h2',sellerName):localize(node('h2'),'navSeller'));let total=0;for(const item of items){const p=cart.get(item.id).product;total+=Number(p.price)*item.quantity;box.append(add(node('div',undefined,'row'),node('strong',p.title+' · '+money(p.price)),cartQuantityButton('−',p,'decrease'),node('span',String(item.quantity)),cartQuantityButton('+',p,'increase'),cartQuantityButton('',p,'remove')));}box.append(localize(node('strong'),'total',{amount:money(total)}));if(!uid()){box.append(localize(btn('',()=>show('account'),true),'signInRequired'));}else{box.append(checkoutForm(shopId,drafts));}root.append(box);}}
function account(){root.append(localize(node('h1'),'accountHeading'));if(uid()){root.append(current().user.email?node('p',current().user.email):localize(node('p'),'user'),localize(btn('',async()=>{await logout();syncCheckoutOwner();cart.clear();requests.clear();await identity();await show('catalog');}),'signOut'));return;}for(const register of [false,true]){const f=formKey(register?'register':'navSignIn');fieldKey(f,'email','email','email');const pass=fieldKey(f,'password','password','password');pass.minLength=8;submitKey(f,register?'register':'signInAction',async d=>{if(register&&!await signup(d.get('email'),d.get('password'))){msgKey('emailConfirm');return;}if(!register)await login(d.get('email'),d.get('password'));await identity();await show('catalog');});root.append(f);}}
async function orders(target,mode){const valid=viewGuard();const filter=mode==='buyer'?'&buyer_id=eq.'+encodeURIComponent(uid()):mode==='seller'?'&shop_id=eq.'+encodeURIComponent(shop.id):'';const rows=await db('bz_orders?select=*,bz_order_items(title,quantity,unit_price)&order=created_at.desc&limit=100'+filter);if(!valid())return;if(!rows.length)target.append(localize(node('p'),'noOrders'));for(const o of rows){const c=node('article',undefined,'panel stack');const status=Object.hasOwn(statusKeys,o.status)?localize(node('span'),statusKeys[o.status]):node('span',o.status);const summary=add(node('strong',o.id.slice(0,8)+' · '),status,node('span',' · '+money(o.total)));const reference=node('textarea');reference.readOnly=true;reference.rows=2;reference.dir='ltr';reference.value=o.id;localize(reference,'fullOrderReference',{},'aria-label');const disclosure=add(node('details'),localize(node('summary'),'showOrderReference'),reference);add(c,summary,disclosure,node('small',new Date(o.created_at).toLocaleString()),node('p',o.customer_name+' · '+o.phone+' · '+o.address));for(const i of o.bz_order_items||[])c.append(node('p',i.title+' × '+i.quantity+' · '+money(i.unit_price)));for(const s of transitions(o.status,mode!=='buyer'))c.append(localize(btn('',async()=>{await rpc('bz_change_status',{p_order:o.id,p_status:s});await show(view);}),actionKeys[s]));target.append(c);}}
function shopForm(existing){const f=formKey(existing?'shopSettings':'openShop');fieldKey(f,'name','shopName','text',existing?.name||'');fieldKey(f,'description','description','textarea',existing?.description||'',false);fieldKey(f,'contact','publicContact','text',existing?.contact||'',false);submitKey(f,'save',async d=>{await db('bz_shops'+(existing?'?id=eq.'+existing.id:''),{method:existing?'PATCH':'POST',body:Object.fromEntries(d),prefer:'return=minimal'});await identity();await show('seller');msgKey('saved');});return f;}
function productForm(p){const f=formKey(p?'editProduct':'newProduct',p?{title:p.title}:{});fieldKey(f,'title','name','text',p?.title||'');fieldKey(f,'description','description','textarea',p?.description||'',false);fieldKey(f,'category','category','text',p?.category||'',false);const price=fieldKey(f,'price','price','number',p?.price||'');price.min='.01';price.step='.01';const stock=fieldKey(f,'stock','stock','number',p?.stock??0);stock.min='0';stock.step='1';fieldKey(f,'active','visible','checkbox',p?.active??true,false);submitKey(f,'save',async d=>{const owner=uid(),shopId=shop?.id,epoch=authGeneration(),valid=viewGuard();const body={title:d.get('title'),description:d.get('description'),category:d.get('category'),price:Number(d.get('price')),stock:Number(d.get('stock')),active:d.has('active')};if(!p)body.shop_id=shop.id;try{await db('bz_products'+(p?'?id=eq.'+p.id:''),{method:p?'PATCH':'POST',body,prefer:'return=minimal'});}catch(e){if(valid())throw e;return;}if(valid())await refreshSellerAfterSave(owner,shopId,epoch);});return f;}
async function refreshSellerAfterSave(owner,shopId,epoch){
 if(view!=='seller'||!owner||uid()!==owner||shop?.id!==shopId||authGeneration()!==epoch)return;
 const expected=generation+1,ok=await show('seller');
 if(generation!==expected||view!=='seller'||uid()!==owner||shop?.id!==shopId||authGeneration()!==epoch)return;
 if(ok){msgKey('productSaved');return;}
 msgKey('productRefreshFailed',{},true);
 const retry=localize(btn('',()=>refreshSellerAfterSave(owner,shopId,epoch)),'retrySellerRefresh');
 const onClick=retry.onclick;retry.onclick=()=>{if(generation===expected&&authGeneration()===epoch&&uid()===owner&&shop?.id===shopId)return onClick();};root.append(retry);
}
async function seller(target){const valid=viewGuard(),shopId=shop?.id;root.append(localize(node('h1'),'sellerHeading'));target.append(shopForm(shop));if(!shopId)return;target.append(localize(node('p'),shop.approved?'shopApproved':'shopPending'));const rows=await db('bz_products?select=*&shop_id=eq.'+shopId+'&order=created_at.desc&limit=1000');if(!valid()||shop?.id!==shopId)return;target.append(productForm(null),localize(node('h2'),'myProducts'));for(const p of rows){const details=node('details',undefined,'panel');details.append(node('summary',p.title+' · '+money(p.price)+' · '+p.stock),productForm(p));target.append(details);}target.append(localize(node('h2'),'shopOrders'));await orders(target,'seller');}
async function adminView(target){const valid=viewGuard();root.append(localize(node('h1'),'adminHeading'));const rows=await db('bz_shops?select=*&order=created_at.desc&limit=1000');if(!valid()||!admin)return;target.append(localize(node('h2'),'sellers'));for(const s of rows)target.append(add(node('article',undefined,'panel'),node('h3',s.name),node('p',s.description),localize(node('p'),s.approved?'approved':'notApproved'),localize(btn('',async()=>{await rpc('bz_approve',{p_shop:s.id,p_approved:!s.approved});await show('admin');}),s.approved?'revokeApproval':'approve')));target.append(localize(node('h2'),'allOrders'));await orders(target,'admin');}
async function show(v,cartDrafts){if(syncCheckoutOwner())cartDrafts=undefined;resetStaleRoles();view=v;++generation;const valid=viewGuard();receiptPanel=null;root.replaceChildren();const target=node('div');root.append(target);if(!configured){heading('Bozorcha · Open Source');root.append(localize(node('p',undefined,'muted'),'configuration'));return;}if(['seller','orders','admin'].includes(v)&&!uid()){account();return;}if(v==='admin'&&!admin){root.append(localize(node('h1'),'forbidden'));return;}try{if(v==='catalog')await catalog(target);else if(v==='cart'){cartView(cartDrafts);renderAcceptedReceipts();}else if(v==='account')account();else if(v==='seller')await seller(target);else if(v==='admin')await adminView(target);else if(v==='orders'){root.append(localize(node('h1'),'myPurchases'));await orders(target,'buyer');}return valid();}catch(e){if(valid())msg(e.message,true);return false;}}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>run(()=>show(b.dataset.view),b);
document.querySelector('.brand').onclick=e=>{e.preventDefault();run(()=>show('catalog'))};
nav();run(async()=>{if(configured)await identity();await show('catalog');});
