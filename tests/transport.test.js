import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {config} from '../web/config.js';

let instance=0;

// All traffic stays on the loopback interface. No external service or real data.
async function withApi(run) {
  const calls=[];
  const server=createServer(async (req,res)=>{
    let body='';
    for await (const chunk of req) body+=chunk;
    calls.push({url:req.url,method:req.method,headers:req.headers,body});
    if(req.url==='/rest/v1/redirect') {
      res.writeHead(307,{Location:'/unexpected'}).end();
    } else if(req.url==='/auth/v1/token?grant_type=password') {
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'synthetic-user'}}));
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
