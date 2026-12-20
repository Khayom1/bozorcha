import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {config} from '../web/config.js';

let instance=0;
async function withRpc(name,status,payload,run){
  const calls=[];
  const server=createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    calls.push({path:req.url,method:req.method,body:JSON.parse(body)});
    res.writeHead(status,{'Content-Type':'application/json'}).end(payload);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const previous={...config};
  try{
    config.url=`http://127.0.0.1:${server.address().port}`;
    config.key='sb_publishable_synthetic';
    const api=await import(`../web/api.js?rpc-response=${++instance}`);
    const body={synthetic:true};
    await run(()=>api.rpc(name,body));
    assert.deepEqual(calls,[{path:'/rest/v1/rpc/'+name,method:'POST',body}]);
  }finally{
    Object.assign(config,previous);
    server.closeAllConnections();
    await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
  }
}

for(const value of [true,false]){
  test(`admin response preserves boolean ${value}`,()=>withRpc('bz_is_admin',200,JSON.stringify(value),async call=>{
    assert.equal(await call(),value);
  }));
}
for(const [label,status,payload] of [
  ['string false',200,'"false"'],['object',200,'{"error":"fixture"}'],
  ['null',200,'null'],['number',200,'1'],['empty',204,'']
]){
  test(`admin response rejects ${label}`,()=>withRpc('bz_is_admin',status,payload,async call=>{
    await assert.rejects(call(),/Invalid admin authorization response/);
  }));
}
for(const name of ['bz_change_status','bz_approve']){
  for(const [label,status,payload,value] of [['JSON null',200,'null',null],['no content',204,'',''],['reset content',205,'','']]){
    test(`${name} accepts ${label}`,()=>withRpc(name,status,payload,async call=>{
      assert.equal(await call(),value);
    }));
  }
  for(const [label,payload] of [['object','{"error":"fixture"}'],['false','false'],['string','"ok"'],['empty JSON string','""'],['array','[]']]){
    test(`${name} rejects unexpected ${label}`,()=>withRpc(name,200,payload,async call=>{
      await assert.rejects(call(),/Invalid mutation confirmation/);
    }));
  }
  test(`${name} preserves server rejection`,()=>withRpc(name,403,'{"message":"Denied by fixture"}',async call=>{
    await assert.rejects(call(),/Denied by fixture/);
  }));
}
test('unrelated RPCs preserve existing JSON contract',()=>withRpc('fixture',200,'{"ok":true}',async call=>{
  assert.deepEqual(await call(),{ok:true});
}));
