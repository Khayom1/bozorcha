import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {config} from '../web/config.js';

let instance=0;

// All traffic stays on the loopback interface. No external service or real data.
async function withApi(run,checkoutResponse=[200,JSON.stringify("11111111-2222-4333-8444-555555555555"),"application/json"]) {
  const calls=[];
  const server=createServer(async (req,res)=>{
    let body='';
    for await (const chunk of req) body+=chunk;
    calls.push({url:req.url,method:req.method,headers:req.headers,body});
    if(req.url==='/rest/v1/redirect') {
      res.writeHead(307,{Location:'/unexpected'}).end();
    } else if(req.url==='/auth/v1/token?grant_type=password') {
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'synthetic-user'}}));
    } else if(req.url==='/rest/v1/rpc/bz_checkout') {
      const [status,payload,type]=checkoutResponse;
      res.writeHead(status,{'Content-Type':type}).end(payload);
    } else if(req.url==='/rest/v1/minimal') {
      res.writeHead(201).end();
    } else if(req.url==='/rest/v1/rpc/bz_change_status') {
      res.writeHead(204).end();
    } else if(req.url==='/rest/v1/denied') {
      res.writeHead(403,{'Content-Type':'application/json'}).end(JSON.stringify({message:'Denied by fixture'}));
    } else {
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true}));
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const previous={...config};
  const originalFetch=globalThis.fetch;
  const options=[];
  try {
    config.url=`http://127.0.0.1:${server.address().port}`;
    config.key='sb_publishable_synthetic';
    globalThis.fetch=(url,init)=>{options.push(init);return originalFetch(url,init);};
    const api=await import(`../web/api.js?instance=${++instance}`);
    await run(api,calls,options);
  } finally {
    globalThis.fetch=originalFetch;
    Object.assign(config,previous);
    server.closeAllConnections();
    await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  }
}

test('transport rejects redirects instead of following them',()=>withApi(async(api,calls)=>{
  await assert.rejects(api.db('redirect'));
  assert.deepEqual(calls.map(c=>c.url),['/rest/v1/redirect']);
}));

test('public reads use explicit no-cache and cookie-free transport',()=>withApi(async(api,calls,options)=>{
  assert.deepEqual(await api.db('bz_products'),{ok:true});
  assert.equal(options[0].cache,'no-store');
  assert.equal(options[0].credentials,'omit');
  assert.equal(options[0].redirect,'error');
  assert.equal(calls[0].headers.apikey,'sb_publishable_synthetic');
  assert.equal(calls[0].headers.authorization,undefined);
}));

test('authenticated RPC retains explicit bearer, JSON body and transport policy',()=>withApi(async(api,calls,options)=>{
  await api.login('fixture@example.invalid','fixture-password');
  assert.deepEqual(await api.rpc('fixture',{quantity:2}),{ok:true});
  assert.equal(calls[1].method,'POST');
  assert.equal(calls[1].headers.authorization,'Bearer synthetic-token');
  assert.deepEqual(JSON.parse(calls[1].body),{quantity:2});
  for(const opts of options){assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');}
}));

test('HTTP authorization failures still propagate',()=>withApi(async(api,calls)=>{
  await assert.rejects(api.db('denied'),/Denied by fixture/);
  assert.equal(calls.length,1);
}));

// Checkout must not be confirmed on a proxy/error page, truncated or missing
// response, or a JSON value that is not the UUID returned by bz_checkout.
for(const [label,response,error] of [
  ['HTML success page',[200,'<html>Maintenance</html>','text/html'],/Invalid JSON response/],
  ['malformed JSON',[200,'{"id":','application/json'],/Invalid JSON response/],
  ['empty HTTP 200',[200,'','application/json'],/Invalid JSON response/],
  ['empty HTTP 204',[204,'','application/json'],/Invalid checkout confirmation/],
  ['JSON null',[200,'null','application/json'],/Invalid checkout confirmation/],
  ['wrong JSON object',[200,'{"id":"not-an-order"}','application/json'],/Invalid checkout confirmation/],
  ['invalid UUID string',[200,'"not-an-order"','application/json'],/Invalid checkout confirmation/]
]) {
  test(`checkout rejects ${label}`,()=>withApi(async(api,calls)=>{
    await assert.rejects(api.rpc('bz_checkout',{p_request:'synthetic-request'}),error);
    assert.equal(calls.length,1);
  },response));
}

test('checkout accepts canonical UUID returned by RPC',()=>withApi(async(api,calls)=>{
  assert.equal(await api.rpc('bz_checkout',{p_request:'synthetic-request'}),'11111111-2222-4333-8444-555555555555');
  assert.equal(JSON.parse(calls[0].body).p_request,'synthetic-request');
}));

test('explicit minimal writes and void RPCs retain empty-response compatibility',()=>withApi(async(api,calls)=>{
  assert.equal(await api.db('minimal',{method:'POST',body:{title:'fixture'},prefer:'return=minimal'}),'');
  assert.equal(calls[0].headers.prefer,'return=minimal');
  assert.equal(await api.rpc('bz_change_status',{p_status:'cancelled'}),'');
}));
