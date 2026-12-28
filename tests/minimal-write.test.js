import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {config} from '../web/config.js';

let instance=0;
async function fixture(method,status,payload,run){
  const calls=[];
  const server=createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    calls.push({method:req.method,path:req.url,prefer:req.headers.prefer,body:JSON.parse(body)});
    res.writeHead(status,{'Content-Type':'application/json'}).end(payload);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const previous={...config};
  try{
    config.url=`http://127.0.0.1:${server.address().port}`;
    config.key='sb_publishable_synthetic';
    const api=await import(`../web/api.js?minimal-write=${++instance}`);
    const path=method==='POST'?'bz_products':'bz_products?id=eq.synthetic';
    const body={title:'synthetic',stock:2};
    await run(()=>api.db(path,{method,body,prefer:'return=minimal'}));
    assert.deepEqual(calls,[{method,path:'/rest/v1/'+path,prefer:'return=minimal',body}]);
  }finally{
    Object.assign(config,previous);server.closeAllConnections();
    await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
  }
}
for(const [method,status] of [['POST',201],['PATCH',204],['PATCH',200]]){
  test(`${method} accepts empty ${status}`,()=>fixture(method,status,'',async call=>assert.equal(await call(),'')));
}
for(const method of ['POST','PATCH']){
  for(const [label,status,payload] of [
    ['error object',200,'{"error":"synthetic"}'],['JSON false',200,'false'],
    ['JSON null',200,'null'],['unexpected array',200,'[]'],
    ['asynchronous acceptance',202,''],['partial response',206,'']
  ]){
    test(`${method} rejects ${label}`,()=>fixture(method,status,payload,async call=>{
      await assert.rejects(call(),/Invalid minimal write confirmation/);
    }));
  }
  test(`${method} preserves server rejection`,()=>fixture(method,403,'{"message":"Denied by fixture"}',async call=>{
    await assert.rejects(call(),/Denied by fixture/);
  }));
}
