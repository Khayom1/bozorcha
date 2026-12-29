const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),test=require('node:test');
const next=fs.readFileSync(path.join(__dirname,'../web/api.js'),'utf8');
const session=(prefix,expired=false)=>({user:{id:'ordinary-fixture'},access_token:'fixture-access-'+prefix,refresh_token:'fixture-refresh-'+prefix,expires_at:expired?0:4102444800});
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
const stale=e=>e?.code==='STALE_SESSION';
function harness(source,initial){
 const slot='bozorcha.session.https://fixture.invalid',store=new Map([[slot,JSON.stringify(initial)]]),calls=[];
 const ctx=vm.createContext({config:{url:'https://fixture.invalid',key:'sb_publishable_fixture'},URL,sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},fetch:(url,opts)=>new Promise((resolve,reject)=>calls.push({url,opts,respond(data,ok=true){resolve({ok,status:ok?200:400,text:async()=>JSON.stringify(data)})},reject}))});
 vm.runInContext(source.replace(/^import .*\n/gm,'').replaceAll('export ',''),ctx);
 return {ctx,calls,store,slot,current:()=>vm.runInContext('current()',ctx),history:()=>vm.runInContext("db('bz_orders?select=id&buyer_id=eq.ordinary-fixture')",ctx)};
}
test('stale refresh cannot overwrite same-user login or dispatch history',async()=>{
 for(const [source,guard] of [[next,true]]){
  const h=harness(source,session('old',true)),read=h.history();const rejected=guard?A.rejects(read,stale):null;
  const login=h.ctx.login('fixture@example.invalid','placeholder');A.equal(h.calls.length,2);
  h.calls[1].respond(session('new'));await login;A.equal(h.current().access_token,'fixture-access-new');
  h.calls[0].respond(session('old-refreshed'));await tick();
  if(guard){await rejected;A.equal(h.calls.length,2);A.equal(h.current().access_token,'fixture-access-new');A.equal(JSON.parse(h.store.get(h.slot)).access_token,'fixture-access-new')}
  else{A.equal(h.calls.length,3);A.equal(h.calls[2].opts.headers.Authorization,'Bearer fixture-access-old-refreshed');h.calls[2].respond([{id:'old-history'}]);A.equal((await read)[0].id,'old-history');A.equal(h.current().access_token,'fixture-access-old-refreshed')}
 }
});
test('already dispatched history response after new same-user generation ignored by guarded API only, no cancellation claim',async()=>{
 for(const [source,guard] of [[next,true]]){
  const h=harness(source,session('old')),read=h.history();const rejected=guard?A.rejects(read,stale):null;await tick();A.equal(h.calls.length,1);
  const login=h.ctx.login('fixture@example.invalid','placeholder');h.calls[1].respond(session('new'));await login;
  h.calls[0].respond([{id:'old-history'}]);if(guard)await rejected;else A.equal((await read)[0].id,'old-history');
  A.equal(h.calls.length,2);A.equal(h.current().access_token,'fixture-access-new');A.equal(JSON.parse(h.store.get(h.slot)).access_token,'fixture-access-new');
 }
});
test('current guarded API still shares refresh only within current epoch and latest read uses new synthetic authorization',async()=>{
 const h=harness(next,session('expired',true)),a=h.history(),b=h.history();A.equal(h.calls.length,1);
 h.calls[0].respond(session('refreshed'));await tick();A.equal(h.calls.length,3);
 for(const c of h.calls.slice(1)){A.equal(c.opts.headers.Authorization,'Bearer fixture-access-refreshed');c.respond([])}
 await Promise.all([a,b]);A.equal(h.current().access_token,'fixture-access-refreshed');
});
test('logout advances generation immediately and refuses old pending refresh without dispatch',async()=>{
 const h=harness(next,session('expired',true)),read=h.history(),rejected=A.rejects(read,stale);A.equal(h.calls.length,1);
 const logout=h.ctx.logout();A.equal(h.current(),null);A.equal(h.store.has(h.slot),false);A.equal(h.calls.length,2);
 h.calls[1].respond({});await logout;h.calls[0].respond(session('old-refreshed'));await rejected;
 A.equal(h.calls.length,2);A.equal(h.current(),null);A.equal(h.store.has(h.slot),false);
});
test('late logout result cannot clear a newly signed-in synthetic session',async()=>{
 const h=harness(next,session('old')),logout=h.ctx.logout(),staleLogout=A.rejects(logout,stale);
 const login=h.ctx.login('fixture@example.invalid','placeholder');A.equal(h.calls.length,2);h.calls[1].respond(session('new'));await login;
 h.calls[0].respond({});await staleLogout;A.equal(h.current().access_token,'fixture-access-new');A.equal(JSON.parse(h.store.get(h.slot)).access_token,'fixture-access-new');
});
