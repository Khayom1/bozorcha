import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {config} from '../web/config.js';
let instance=0;
const orderId='11111111-2222-4333-8444-555555555555';
const requestId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
async function fixture(mode,run){
  const calls=[];
  const server=createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    calls.push(JSON.parse(body));
    if(calls.length===1&&mode==='headers')return;
    if(calls.length===1&&mode==='body'){
      res.writeHead(200,{'Content-Type':'application/json'});
      res.write('"11111111');return;
    }
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(orderId));
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const previous={...config},originalTimer=globalThis.setTimeout;
  try{
    config.url=`http://127.0.0.1:${server.address().port}`;
    config.key='sb_publishable_synthetic';
    globalThis.setTimeout=(fn,ms,...args)=>originalTimer(fn,ms===30000?500:ms,...args);
    const api=await import(`../web/api.js?deadline=${++instance}`);
    await run(api,calls);
  }finally{
    globalThis.setTimeout=originalTimer;Object.assign(config,previous);
    server.closeAllConnections();await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
  }
}
for(const mode of ['headers','body']){
  test(`checkout deadline covers stalled ${mode} without an automatic retry`,{timeout:4000},()=>fixture(mode,async(api,calls)=>{
    const body={p_request:requestId,p_items:[{id:orderId,quantity:1}]};
    await assert.rejects(api.rpc('bz_checkout',body),/API request timed out/);
    assert.deepEqual(calls,[body]);
    assert.equal(await api.rpc('bz_checkout',body),orderId);
    assert.deepEqual(calls,[body,body]);
  }));
}
test('normal checkout still succeeds before deadline',()=>fixture('normal',async(api,calls)=>{
  assert.equal(await api.rpc('bz_checkout',{p_request:requestId}),orderId);
  assert.equal(calls.length,1);
}));
