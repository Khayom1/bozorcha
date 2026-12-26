// Native-browser acceptance of private TG/EN locale UI; every network request is a fixture.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),{join}=require('node:path'),{chromium}=require('playwright');
let browser;
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})});
after(async()=>browser?.close());
const origin='http://127.0.0.1:3100';
const root=join(__dirname,'../web');
const files=new Set(['/index.html','/app.js','/api.js','/config.js','/core.js','/catalog.js','/locale.js','/style.css']);
async function platform(t,configured){
 const context=await browser.newContext({viewport:{width:320,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 const calls=[],orders=[],errors=[];
 const shops=[{id:'s1',name:'Дӯкони Нав',approved:true},{id:'s2',name:'Дӯкони Дуюм',approved:true}];
 const products=[{id:'p1',shop_id:'s1',title:'Чой',description:'Чойи сабз',category:'Нӯшокӣ',price:.10,stock:2,active:true},{id:'p2',shop_id:'s2',title:'Нон',description:'Нони гарм',category:'Хӯрок',price:.75,stock:5,active:true}];
 if(configured)await context.addInitScript(({origin})=>sessionStorage.setItem('bozorcha.session.'+origin,JSON.stringify({user:{id:'fixture-buyer',email:'fixture@example.invalid'},expires_at:Date.now()/1000+3600,access_token:'fixture-only'})),{origin});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/config.js'&&configured)return route.fulfill({body:"export const config={url:"+JSON.stringify(origin)+",key:'sb_publishable_fixture'};",contentType:'text/javascript'});
  if(files.has(url.pathname))return route.fulfill({path:join(root,url.pathname)});
  if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
  if(!url.pathname.startsWith('/rest/v1/'))return route.abort();
  calls.push([req.method(),url.pathname+url.search]);
  if(!configured)throw Error('unconfigured marketplace must not use backend');
  if(url.pathname==='/rest/v1/rpc/bz_is_admin'&&req.method()==='POST')return route.fulfill({json:false});
  if(url.pathname==='/rest/v1/bz_shops'&&req.method()==='GET')return route.fulfill({json:url.searchParams.has('owner_id')?[]:shops});
  if(url.pathname==='/rest/v1/bz_products'&&req.method()==='GET')return route.fulfill({json:products});
  if(url.pathname==='/rest/v1/bz_orders'&&req.method()==='GET')return route.fulfill({json:[]});
  if(url.pathname==='/rest/v1/rpc/bz_checkout'&&req.method()==='POST'){
   orders.push(req.postDataJSON());
   return orders.length===1?route.fulfill({status:503,json:{message:'Synthetic transport failure'}}):route.fulfill({json:'fixture-order-id'});
  }
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/index.html');
 return {page,context,calls,orders,errors};
}
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
test('unconfigured UI language preference: visible chooser, keyboard, reload, strict fallback; no backend',async t=>{
 const {page,calls,errors}=await platform(t,false);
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
 await page.evaluate(()=>localStorage.setItem('bozorcha.locale','constructor'));
 await page.reload();await page.getByRole('combobox',{name:'Забон',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('lang'),'tg');
 assert.deepEqual(calls,[]);assert.deepEqual(errors,[]);
});
test('synthetic two-seller checkout: accessible quantity names, locale changes, retry with same request and other seller retained',async t=>{
 const {page,calls,orders,errors}=await platform(t,true);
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
 assert.deepEqual(await values(),before);assert.equal(calls.length,requests);assert.equal(await page.locator('#count').textContent(),'3');
 for(const lang of ['tg','en']){
  await language.selectOption(lang);
  assert.deepEqual(await values(),before);assert.equal(calls.length,requests);
  assert.equal(await page.locator('#count').textContent(),'3');assert(await fits(page));
 }
 await forms.nth(0).getByRole('button',{name:'Place order'}).click();
 await page.getByText('Synthetic transport failure',{exact:true}).waitFor();
 assert.equal(orders.length,1);assert.equal(await page.locator('#count').textContent(),'3');
 assert.deepEqual(await values(),before);
 await language.selectOption('tg');await language.selectOption('en');
 await forms.nth(0).getByRole('button',{name:'Place order'}).click();
 await page.getByText('Order accepted: fixture-order-id',{exact:true}).waitFor();
 assert.equal(orders.length,2);assert.deepEqual(orders[1],orders[0]);
 assert.equal(orders[0].p_shop,'s1');assert.deepEqual(orders[0].p_items,[{id:'p1',quantity:2}]);
 assert.equal(orders[0].p_name,before[0][0]);assert.equal(orders[0].p_phone,before[0][1]);assert.equal(orders[0].p_address,before[0][2]);assert(orders[0].p_request);
 assert.equal(await page.locator('#count').textContent(),'1');
 await page.locator('[data-view=cart]').click();
 assert.equal(await forms.count(),1);assert(await page.locator('#view').innerText().then(s=>s.includes('Нон')));
 assert.deepEqual(errors,[]);
});
