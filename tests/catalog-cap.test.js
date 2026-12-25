import test from 'node:test';
import assert from 'node:assert/strict';
import * as candidate from '../web/catalog.js';
function n(tag,text='',cls=''){return {tag,textContent:text??'',className:cls,children:[],value:'',isConnected:true,append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},setAttribute(k,v){this[k]=v}}}
async function render(mod,shopCount,productCount){
 const shops=Array.from({length:shopCount},(_,i)=>({id:'s'+i,name:'Мағоза '+i,approved:true}));
 const products=Array.from({length:productCount},(_,i)=>({id:'p'+i,shop_id:'s'+(i%shopCount),title:'Нон '+i,description:'',category:'Хӯрок',active:true,stock:1,price:2}));
 const calls=[],target=n('main'),actions=[];
 await mod.renderCatalog(target,{node:n,db:async q=>{calls.push(q);return q.startsWith('bz_shops?')?shops:products},btn:(text,action)=>({...n('button',text),action}),money:v=>v+' TJS',onAdd:p=>actions.push(p.id),onCatalog(){}});
 const [,,filters,grid]=target.children;const [searchLabel,categoryLabel,status]=filters.children;const [search]=searchLabel.children,[category]=categoryLabel.children;
 return {calls,grid,status,search,category,actions};
}
test('uncapped and cap-limited list status matches actual fetched counts without changing query or products',async()=>{
 for(const [shopCount,productCount,warning] of [[999,999,''],[1000,2,'мағозаҳо'],[2,1000,'маҳсулот'],[1000,1000,'мағозаҳо ва маҳсулот']]){
   const c=await render(candidate,shopCount,productCount);
   assert.deepEqual(c.calls,['bz_shops?select=id,name,approved&approved=eq.true&limit=1000','bz_products?select=id,shop_id,title,description,category,price,stock,active&active=eq.true&order=created_at.desc&limit=1000']);
   assert.equal(c.grid.children.length,productCount);
   const expected='Натиҷаҳо: '+productCount+' аз '+productCount;
   assert(c.status.textContent.startsWith(expected));
   if(warning)assert(c.status.textContent.includes('Рӯйхати '+warning+' метавонад нопурра бошад (ҳадди 1000 сабт).'));
   else assert.equal(c.status.textContent,expected);
   c.search.value='no synthetic match';c.search.oninput();
   assert(c.status.textContent.startsWith('Натиҷаҳо: 0 аз '+productCount));
   assert.equal(c.status.textContent.includes('нопурра'),Boolean(warning));
   c.search.value='Нон';c.search.oninput();
   assert.equal(c.grid.children.length,productCount);assert.equal(c.calls.length,2);
   c.grid.children[0].children.at(-1).action();assert.deepEqual(c.actions,['p0']);
 }
});
