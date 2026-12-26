import test from 'node:test';
import assert from 'node:assert/strict';
import {renderCatalog} from '../web/catalog.js';
import {text} from '../web/locale.js';

const node=(tag,content='',cls='')=>({tag,textContent:content??'',className:cls,children:[],value:'',isConnected:true,append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},setAttribute(k,v){this[k]=v}});
test('localized cap notices retain both raw request limits and filtered counts, including zero results',async()=>{
 for(const [shopCount,productCount,warning] of [[999,999,''],[1000,2,'shop list'],[2,1000,'product list'],[1000,1000,'Shop and product lists']]){
  const shops=Array.from({length:shopCount},(_,i)=>({id:'s'+i,name:'Дӯкон '+i,approved:true}));
  const products=Array.from({length:productCount},(_,i)=>({id:'p'+i,shop_id:'s'+(i%shopCount),title:'Нон '+i,description:'',category:'Хӯрок',active:true,stock:1,price:2}));
  let lang='tg';const bindings=new Map(),calls=[],target=node('main');
  function localize(el,key,values={},prop='textContent'){el[prop==='label'?'textContent':prop]=text(lang,key,values);bindings.set(el,{key,values,prop});return el}
  await renderCatalog(target,{node,db:async q=>{calls.push(q);return q.startsWith('bz_shops?')?shops:products},btn:(v,action)=>({...node('button',v),action}),money:v=>v+' TJS',onAdd(){},onCatalog(){},localize});
  const [,,filters]=target.children,[searchLabel,,status]=filters.children,[search]=searchLabel.children;
  lang='en';for(const [el,b] of bindings)localize(el,b.key,b.values,b.prop);
  assert(status.textContent.startsWith('Results: '+productCount+' of '+productCount));
  assert.equal(status.textContent.includes('may be incomplete'),Boolean(warning));
  if(warning)assert(status.textContent.includes(warning));
  search.value='absent fixture';search.oninput();
  assert(status.textContent.startsWith('Results: 0 of '+productCount));assert.equal(status.textContent.includes('may be incomplete'),Boolean(warning));
  lang='tg';for(const [el,b] of bindings)localize(el,b.key,b.values,b.prop);
  assert(status.textContent.startsWith('Натиҷаҳо: 0 аз '+productCount));assert.equal(status.textContent.includes('нопурра'),Boolean(warning));
  assert.equal(calls.length,2);assert(calls.every(q=>q.endsWith('limit=1000')));
 }
});
