// Native-browser acceptance of private TG/EN/RU locale UI; every network request is a fixture.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),{join}=require('node:path'),{chromium}=require('playwright');
let browser;
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})});
after(async()=>browser?.close());
const origin='http://127.0.0.1:3100';
const root=join(__dirname,'../web');
const files=new Set(['/index.html','/app.js','/api.js','/config.js','/core.js','/catalog.js','/locale.js','/style.css']);
async function platform(t,configured,{cappedShops=false,orderRows=[]}={}){
 const context=await browser.newContext({viewport:{width:320,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 const calls=[],orders=[],errors=[],blocked=[];
 const shops=[{id:'s1',name:'Дӯкони Нав',approved:true},{id:'s2',name:'Дӯкони Дуюм',approved:true}];
 if(cappedShops)for(let i=2;i<1000;i++)shops.push({id:'s'+(i+1),name:'Synthetic shop '+i,approved:true});
 const products=[{id:'p1',shop_id:'s1',title:'Чой',description:'Чойи сабз',category:'Нӯшокӣ',price:.10,stock:2,active:true},{id:'p2',shop_id:'s2',title:'Нон',description:'Нони гарм',category:'Хӯрок',price:.75,stock:5,active:true}];
 if(configured)await context.addInitScript(({origin})=>sessionStorage.setItem('bozorcha.session.'+origin,JSON.stringify({user:{id:'fixture-buyer',email:'fixture@example.invalid'},expires_at:Date.now()/1000+3600,access_token:'fixture-only'})),{origin});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin){blocked.push(url.origin);return route.abort();}
  if(url.pathname==='/config.js'&&configured)return route.fulfill({body:"export const config={url:"+JSON.stringify(origin)+",key:'sb_publishable_fixture'};",contentType:'text/javascript'});
  if(files.has(url.pathname))return route.fulfill({path:join(root,url.pathname)});
  if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
  if(!url.pathname.startsWith('/rest/v1/'))return route.abort();
  calls.push([req.method(),url.pathname+url.search]);
  if(!configured)throw Error('unconfigured marketplace must not use backend');
  if(url.pathname==='/rest/v1/rpc/bz_is_admin'&&req.method()==='POST')return route.fulfill({json:false});
  if(url.pathname==='/rest/v1/bz_shops'&&req.method()==='GET')return route.fulfill({json:url.searchParams.has('owner_id')?[]:shops});
  if(url.pathname==='/rest/v1/bz_products'&&req.method()==='GET')return route.fulfill({json:products});
  if(url.pathname==='/rest/v1/bz_orders'&&req.method()==='GET')return route.fulfill({json:orderRows});
  if(url.pathname==='/rest/v1/rpc/bz_checkout'&&req.method()==='POST'){
   orders.push(req.postDataJSON());
   return orders.length===1?route.fulfill({status:503,json:{message:'Synthetic transport failure'}}):route.fulfill({json:'00000000-0000-4000-8000-000000000091'});
  }
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/index.html');
 return {page,context,calls,orders,errors,blocked};
}
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
test('unconfigured UI language preference: visible chooser, keyboard, reload, strict fallback; no backend',async t=>{
 const {page,calls,errors,blocked}=await platform(t,false);
 const control=page.getByRole('combobox',{name:'Забон',exact:true});
 await control.waitFor({state:'visible'});
 assert.equal(await control.inputValue(),'tg');
 await control.focus();
 assert.equal(await page.evaluate(()=>document.activeElement.id),'language');
 await control.selectOption('en');await page.keyboard.press('Tab');
 await page.waitForFunction(()=>document.documentElement.lang==='en');
 assert.equal(await page.getByRole('combobox',{name:'Language',exact:true}).inputValue(),'en');
 assert.equal(await page.evaluate(()=>localStorage.getItem('bozorcha.locale')),'en');
 assert(await page.locator('#view').innerText().then(s=>s.includes('To enable the marketplace')));
 assert(await fits(page));
 await page.reload();
 await page.waitForFunction(()=>document.documentElement.lang==='en');
 assert.equal(await page.getByRole('combobox',{name:'Language',exact:true}).inputValue(),'en');
 await page.locator('#language').selectOption('ru');
 await page.waitForFunction(()=>document.documentElement.lang==='ru');
 assert.equal(await page.getByRole('combobox',{name:'Язык',exact:true}).inputValue(),'ru');
 assert(await fits(page));await page.reload();await page.waitForFunction(()=>document.documentElement.lang==='ru');
 assert.equal(await page.evaluate(()=>localStorage.getItem('bozorcha.locale')),'ru');
 await page.evaluate(()=>localStorage.setItem('bozorcha.locale','constructor'));
 await page.reload();await page.getByRole('combobox',{name:'Забон',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('lang'),'tg');
 assert.deepEqual(calls,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
});
test('synthetic two-seller checkout: accessible quantity names, locale changes, retry with same request and other seller retained',async t=>{
 const {page,calls,orders,errors,blocked}=await platform(t,true);
 await page.waitForFunction(()=>document.querySelectorAll('.product').length===2);
 const language=page.locator('#language');
 assert(await language.isVisible());
 await page.selectOption('#language','en');
 await page.locator('.product').filter({hasText:'Чой'}).getByRole('button',{name:'Add to cart'}).click();
 await page.locator('.product').filter({hasText:'Нон'}).getByRole('button',{name:'Add to cart'}).click();
 await page.locator('[data-view=cart]').click();
 const forms=page.locator('#view form');
 assert.equal(await forms.count(),2);
 const increase=page.getByRole('button',{name:'Increase quantity of Чой',exact:true});
 assert.equal(await increase.textContent(),'+');
 await increase.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.getElementById('count').textContent==='3');
 // Quantity edits use the actual app rerender; fill afterward.
 for(let i=0;i<2;i++)for(const field of ['name','phone','address'])await forms.nth(i).locator('[name='+field+']').fill(field+' fixture '+i);
 const values=async()=>Promise.all([0,1].map(i=>Promise.all(['name','phone','address'].map(k=>forms.nth(i).locator('[name='+k+']').inputValue()))));
 const before=await values(),requests=calls.length;
 await language.selectOption('tg');
 await page.getByRole('button',{name:'Зиёд кардани миқдори Чой',exact:true}).click();
 await page.getByText('Захира намерасад',{exact:true}).waitFor();
 await language.selectOption('en');
 assert.equal(await page.locator('#notice').textContent(),'Insufficient stock');
 await language.selectOption('ru');assert.equal(await page.locator('#notice').textContent(),'Недостаточно товара в наличии');
 assert.deepEqual(await values(),before);assert.equal(calls.length,requests);assert.equal(await page.locator('#count').textContent(),'3');
 const quantityNames={tg:'Зиёд кардани миқдори Чой',ru:'Увеличить количество: Чой',en:'Increase quantity of Чой'};
 for(const lang of ['tg','ru','en']){
  await language.selectOption(lang);
  assert.deepEqual(await values(),before);assert.equal(calls.length,requests);
  assert.equal(await page.locator('#count').textContent(),'3');assert(await fits(page));
  assert.equal(await page.getByRole('button',{name:quantityNames[lang],exact:true}).textContent(),'+');
 }
 await forms.nth(0).getByRole('button',{name:'Place order'}).click();
 await page.waitForFunction(()=>document.querySelector('#notice').textContent==='The order outcome is unknown. Retry only this same request or check your order history.');
 assert.equal(orders.length,1);assert.equal(await page.locator('#count').textContent(),'3');
 assert.deepEqual(await values(),before);
 const afterFailure=calls.length;await language.selectOption('tg');await language.selectOption('ru');await language.selectOption('en');
 assert.deepEqual(await values(),before);assert.equal(calls.length,afterFailure);assert.equal(orders.length,1);
 await forms.nth(0).getByRole('button',{name:'Retry same request'}).click();
 await page.getByText('Order accepted: 00000000-0000-4000-8000-000000000091',{exact:true}).waitFor();
 assert.equal(orders.length,2);assert.deepEqual(orders[1],orders[0]);
 assert.equal(orders[0].p_shop,'s1');assert.deepEqual(orders[0].p_items,[{id:'p1',quantity:2}]);
 assert.equal(orders[0].p_name,before[0][0]);assert.equal(orders[0].p_phone,before[0][1]);assert.equal(orders[0].p_address,before[0][2]);assert(orders[0].p_request);
 assert.equal(await page.locator('#count').textContent(),'1');
 await page.locator('[data-view=cart]').click();
 assert.equal(await forms.count(),1);assert(await page.locator('#view').innerText().then(s=>s.includes('Нон')));
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
});
test('synthetic capped catalog retains filter IDs, query, results and honest limit warning across three locales',async t=>{
 const {page,calls,orders,errors,blocked}=await platform(t,true,{cappedShops:true});
 await page.waitForFunction(()=>document.querySelectorAll('.product').length===2);
 const language=page.locator('#language'),search=page.locator('.catalog-filters input[type=search]'),category=page.locator('.catalog-filters select'),status=page.locator('.catalog-filters [role=status]');
 const ids=await category.locator('option').evaluateAll(options=>options.map(o=>o.value));
 const priorCalls=calls.length;
 await category.selectOption('нӯшокӣ');await search.fill('Чой');
 assert.deepEqual(await page.locator('.product h2').allTextContents(),['Чой']);
 const expected={tg:'Натиҷаҳо: 1 аз 2 · Рӯйхати мағозаҳо метавонад нопурра бошад (ҳадди 1000 сабт).',en:'Results: 1 of 2 · The shop list may be incomplete (limit: 1000 records).',ru:'Результаты: 1 из 2 · Список магазинов может быть неполным (лимит: 1000 записей).'};
 for(const lang of ['tg','en','ru','tg']){
  await language.selectOption(lang);assert.equal(await status.textContent(),expected[lang]);
  assert.equal(await search.inputValue(),'Чой');assert.equal(await category.inputValue(),'нӯшокӣ');
  assert.deepEqual(await category.locator('option').evaluateAll(options=>options.map(o=>o.value)),ids);
  assert.deepEqual(await page.locator('.product h2').allTextContents(),['Чой']);assert.equal(calls.length,priorCalls);
  for(const width of [320,1024]){await page.setViewportSize({width,height:844});assert(await fits(page))}
 }
 await search.fill('no synthetic match');assert.equal(await page.locator('.product').count(),0);
 await language.selectOption('ru');assert.equal(await status.textContent(),expected.ru.replace('1 из 2','0 из 2'));
 assert.equal(await category.inputValue(),'нӯшокӣ');assert.equal(calls.length,priorCalls);assert.deepEqual(orders,[]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
});

test('same-prefix orders disclose exact selectable IDs in three languages without extra reads',async t=>{
 const ids=['12345678-aaaa-4aaa-8aaa-aaaaaaaaaaaa','12345678-bbbb-4bbb-8bbb-bbbbbbbbbbbb'];
 const orderRows=ids.map(id=>({id,status:'pending',total:.2,created_at:'2026-12-25T12:00:00Z',customer_name:'Fixture',phone:'000',address:'Fixture',bz_order_items:[]}));
 const {page,calls,orders,errors,blocked}=await platform(t,true,{orderRows});
 await page.waitForFunction(()=>document.querySelectorAll('.product').length===2);
 await page.selectOption('#language','en');await page.locator('[data-view=orders]').click();
 const summaries=page.locator('#view article details summary'),fields=page.locator('#view article details textarea');
 await summaries.nth(1).waitFor();assert.equal(await summaries.count(),2);assert.equal(await fields.count(),2);
 const count=calls.length;
 for(let i=0;i<ids.length;i++){
  assert.equal(await fields.nth(i).isVisible(),false);
  await summaries.nth(i).focus();await page.keyboard.press('Enter');
  await fields.nth(i).waitFor({state:'visible'});await page.keyboard.press('Tab');
  assert.equal(await fields.nth(i).evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('Control+a');
  const selection=await fields.nth(i).evaluate(e=>({value:e.value,selected:e.value.slice(e.selectionStart,e.selectionEnd),readOnly:e.readOnly,dir:e.dir}));
  assert.deepEqual(selection,{value:ids[i],selected:ids[i],readOnly:true,dir:'ltr'});
  await page.keyboard.type('x');assert.equal(await fields.nth(i).inputValue(),ids[i]);
  assert(await fits(page));
 }
 for(const [locale,label] of [['tg','Рақами пурраи фармоиш'],['ru','Полный номер заказа'],['en','Full order reference']]){
  await page.selectOption('#language',locale);assert.equal(await page.getByRole('textbox',{name:label,exact:true}).count(),2);
  assert.deepEqual(await fields.evaluateAll(els=>els.map(e=>e.value)),ids);
 }
 assert.equal(calls.length,count);assert.deepEqual(orders,[]);assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
});

test('same seller remains locked across navigation; explicit unknown retry, other seller controls and acceptance at 320/1024',async t=>{
 const receipt='00000000-0000-4000-8000-000000000091';
 for(const width of [320,1024]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});t.after(()=>ctx.close());
  await ctx.addInitScript(({origin})=>{sessionStorage.setItem('bozorcha.session.'+origin,JSON.stringify({user:{id:'fixture-buyer'},expires_at:Date.now()/1000+3600,access_token:'fixture-only'}))},{origin});
  const shops=[{id:'s1',name:'A',approved:true},{id:'s2',name:'B',approved:true}],products=[{id:'p1',shop_id:'s1',title:'Чой',description:'Tea fixture',category:'Drinks',price:1,stock:4,active:true},{id:'p2',shop_id:'s2',title:'Нон',description:'Bread fixture',category:'Food',price:2,stock:5,active:true}];
  const pending=[],unexpected=[],errors=[];
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin){unexpected.push(url.href);return route.abort()}
   if(url.pathname==='/config.js')return route.fulfill({body:"export const config={url:"+JSON.stringify(origin)+",key:'sb_publishable_fixture'};",contentType:'text/javascript'});
   if(files.has(url.pathname))return route.fulfill({path:join(root,url.pathname)});
   if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
   if(url.pathname==='/rest/v1/rpc/bz_is_admin')return route.fulfill({json:false});
   if(url.pathname==='/rest/v1/bz_shops')return route.fulfill({json:url.searchParams.has('owner_id')?[]:shops});
   if(url.pathname==='/rest/v1/bz_products')return route.fulfill({json:products});
   if(url.pathname==='/rest/v1/bz_orders')return route.fulfill({json:[]});
   if(url.pathname==='/rest/v1/rpc/bz_checkout'&&req.method()==='POST')return new Promise(resolve=>pending.push({body:req.postDataJSON(),async respond(status,data){await route.fulfill({status,json:data});resolve()}}));
   unexpected.push(url.href);return route.abort();
  });
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/index.html');await page.waitForFunction(()=>document.querySelectorAll('.product').length===2);await page.selectOption('#language','en');
  const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  for(const title of ['Чой','Нон'])await page.locator('.product').filter({hasText:title}).getByRole('button',{name:'Add to cart'}).click();
  await page.locator('[data-view=cart]').click();
  const a=page.locator('form[data-cart-shop="s1"]'),b=page.locator('form[data-cart-shop="s2"]');
  async function fill(f,tag){for(const k of ['name','phone','address'])await f.locator('[name="'+k+'"]').fill(tag+' '+k)}
  const vals=f=>Promise.all(['name','phone','address'].map(k=>f.locator('[name="'+k+'"]').inputValue()));
  await fill(a,'A');await fill(b,'B');const bBefore=await vals(b);
  await a.getByRole('button',{name:'Place order'}).click();await page.waitForFunction(()=>document.querySelector('form[data-cart-shop="s1"] button[type="submit"]').disabled);
  await page.waitForFunction(()=>document.querySelector('form[data-cart-shop="s1"] button[type="submit"]').disabled);await page.waitForTimeout(100);assert.equal(pending.length,1);const body=pending[0].body;
  assert(await a.locator('[name=name]').isDisabled());assert(await page.getByRole('button',{name:'Increase quantity of Чой'}).isDisabled());
  await page.getByRole('button',{name:'Increase quantity of Нон'}).click();assert.deepEqual(await vals(b),bBefore);assert(await fit());
  await page.locator('[data-view=account]').click();await page.locator('[data-view=cart]').click();assert(await a.locator('button[type=submit]').isDisabled());assert.deepEqual(await vals(a),['A name','A phone','A address']);
  await pending[0].respond(503,{message:'Ordinary synthetic failure'});
  await a.getByRole('button',{name:'Retry same request'}).waitFor();assert(await a.getByRole('button',{name:'Retry same request'}).isEnabled());
  for(const lang of ['tg','ru','en']){await page.selectOption('#language',lang);assert(await fit());assert.deepEqual(await vals(a),['A name','A phone','A address'])}
  await fill(b,'New B');await a.getByRole('button',{name:'Retry same request'}).click();await page.waitForTimeout(100);assert.equal(pending.length,2);assert.deepEqual(pending[1].body,body);
  await pending[1].respond(200,receipt);await a.waitFor({state:'detached'});assert.deepEqual(await vals(b),['New B name','New B phone','New B address']);assert.equal(await page.locator('#notice').textContent(),'Order accepted: '+receipt);assert(await fit());assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 }
});

const sessionReceiptIds={s1:'00000000-0000-4000-8000-0000000000a1',s2:'00000000-0000-4000-8000-0000000000b2'};
test('native receipt continuity, explicit retry, copyable exact references, narrow screen, no additional live region',async t=>{
 const origin='http://127.0.0.1:3102';
 for(const first of ['s1','s2']){
  const second=first==='s1'?'s2':'s1',ctx=await browser.newContext({viewport:{width:320,height:844},serviceWorkers:'block'});
  t.after(()=>ctx.close());await ctx.addInitScript(({origin})=>sessionStorage.setItem('bozorcha.session.'+origin,JSON.stringify({user:{id:'fixture-only'},expires_at:Date.now()/1000+3600,access_token:'fixture-only'})),{origin});
  const shops=[{id:'s1',name:'A',approved:true},{id:'s2',name:'B',approved:true}],products=[{id:'p1',shop_id:'s1',title:'Чой',description:'Tea fixture',category:'Drink',price:1,stock:4,active:true},{id:'p2',shop_id:'s2',title:'Нон',description:'Bread fixture',category:'Food',price:2,stock:5,active:true}];
  const pending=[],calls=[],unexpected=[],errors=[];
  await ctx.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==origin){unexpected.push(u.href);return r.abort()}
   if(u.pathname==='/config.js')return r.fulfill({body:"export const config={url:"+JSON.stringify(origin)+",key:'sb_publishable_fixture'};",contentType:'text/javascript'});
   if(files.has(u.pathname))return r.fulfill({path:join(root,u.pathname)});if(u.pathname==='/favicon.ico')return r.fulfill({status:204});calls.push([q.method(),u.pathname+u.search]);
   if(q.method()==='POST'&&u.pathname==='/rest/v1/rpc/bz_is_admin')return r.fulfill({json:false});
   if(q.method()==='GET'&&u.pathname==='/rest/v1/bz_shops')return r.fulfill({json:u.searchParams.has('owner_id')?[]:shops});
   if(q.method()==='GET'&&u.pathname==='/rest/v1/bz_products')return r.fulfill({json:products});
   if(u.pathname==='/rest/v1/rpc/bz_checkout'&&q.method()==='POST')return new Promise(resolve=>pending.push({body:q.postDataJSON(),async respond(status,json){await r.fulfill({status,json});resolve()}}));
   unexpected.push(q.method()+' '+u.pathname);return r.abort();
  });
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/index.html');await page.waitForFunction(()=>document.querySelectorAll('.product').length===2);await page.selectOption('#language','en');
  for(const title of ['Чой','Нон'])await page.locator('.product').filter({hasText:title}).getByRole('button',{name:'Add to cart'}).click();
  await page.locator('[data-view=cart]').click();const form=k=>page.locator('form[data-cart-shop="'+k+'"]'),vals=f=>Promise.all(['name','phone','address'].map(k=>f.locator('[name="'+k+'"]').inputValue()));
  for(const k of ['s1','s2'])for(const n of ['name','phone','address'])await form(k).locator('[name="'+n+'"]').fill(k+' '+n+' fixture');
  await form('s1').getByRole('button',{name:'Place order'}).click();await form('s2').getByRole('button',{name:'Place order'}).click();for(let i=0;i<100&&pending.length<2;i++)await new Promise(r=>setTimeout(r,20));assert.equal(pending.length,2);
  const a=pending.find(p=>p.body.p_shop===first),b=pending.find(p=>p.body.p_shop===second),before=await vals(form(second));
  await a.respond(200,sessionReceiptIds[first]);const region=page.getByRole('region',{name:'Orders accepted in this session'});await region.waitFor();assert.equal(await region.locator('textarea').inputValue(),sessionReceiptIds[first]);assert.equal(await region.locator('[role=status]').count(),0);
  await b.respond(503,{message:'Synthetic unknown'});await form(second).getByRole('button',{name:'Retry same request'}).waitFor();assert.equal(await region.locator('textarea').inputValue(),sessionReceiptIds[first]);assert.deepEqual(await vals(form(second)),before);
  const priorCalls=calls.length,langNames={tg:'Фармоишҳои қабулшуда дар ин ҷаласа',ru:'Заказы, принятые в этом сеансе',en:'Orders accepted in this session'};
  for(const lang of ['tg','ru','en']){await page.selectOption('#language',lang);const r=page.getByRole('region',{name:langNames[lang]});assert.equal(await r.locator('textarea').inputValue(),sessionReceiptIds[first]);assert.equal(await r.locator('textarea').evaluate(e=>e===document.activeElement),false);for(const width of [320,1024]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}}
  assert.equal(calls.length,priorCalls);await form(second).getByRole('button',{name:'Retry same request'}).click();for(let i=0;i<100&&pending.length<3;i++)await new Promise(r=>setTimeout(r,20));assert.equal(pending.length,3);assert.deepEqual(pending[2].body,b.body);
  await pending[2].respond(200,sessionReceiptIds[second]);await region.locator('textarea').nth(1).waitFor();assert.equal(await page.locator('#view form').count(),0);assert.deepEqual(await region.locator('textarea').evaluateAll(xs=>xs.map(e=>e.value)),[sessionReceiptIds[first],sessionReceiptIds[second]]);
  const beforeKeyboard=calls.length;const refs=region.getByRole('textbox',{name:'Full order reference',exact:true});assert.equal(await refs.count(),2);await refs.nth(0).focus();for(let i=0;i<2;i++){const ref=refs.nth(i);if(i)await page.keyboard.press('Tab');assert.equal(await ref.evaluate(e=>e===document.activeElement),true);await page.keyboard.press('Control+a');assert.equal(await ref.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),[sessionReceiptIds[first],sessionReceiptIds[second]][i]);assert.equal(await ref.evaluate(e=>e.readOnly&&e.dir==='ltr'),true);await page.keyboard.type('x');assert.equal(await ref.inputValue(),[sessionReceiptIds[first],sessionReceiptIds[second]][i]);}assert.equal(calls.length,beforeKeyboard);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('[data-view=account]').click();await page.locator('[data-view=cart]').click();assert.equal(await region.locator('textarea').count(),2);
  await page.reload();await page.waitForFunction(()=>document.querySelectorAll('.product').length===2);await page.locator('[data-view=cart]').click();assert.equal(await region.count(),0);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 }
});
