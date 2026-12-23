import test from 'node:test';import assert from 'node:assert/strict';import {transitions,groupCart,money} from '../web/core.js';
test('buyer can only cancel pending',()=>{assert.deepEqual(transitions('pending',false),['cancelled']);assert.deepEqual(transitions('confirmed',false),[]);});
test('seller transitions',()=>{assert.deepEqual(transitions('confirmed',true),['shipped','fulfilled','cancelled']);assert.deepEqual(transitions('fulfilled',true),[]);});
test('shipped orders expose only fulfillment to the seller',()=>{
  assert.deepEqual(transitions('shipped',true),['fulfilled']);
});
test('cart isolates sellers',()=>{const c=new Map([['a',{product:{id:'a',shop_id:'x'},quantity:2}],['b',{product:{id:'b',shop_id:'y'},quantity:1}]]);assert.equal(groupCart(c).size,2);assert.deepEqual(groupCart(c).get('x'),[{id:'a',quantity:2}]);});
test('currency',()=>assert.match(money(12),/TJS/));
test('cart quantity edits preserve the other seller group',()=>{
  const a={id:'a',shop_id:'x'}, b={id:'b',shop_id:'y'};
  const cart=new Map([['a',{product:a,quantity:2}],['b',{product:b,quantity:1}]]);
  cart.set('a',{product:a,quantity:3});
  assert.deepEqual([...groupCart(cart)],[
    ['x',[{id:'a',quantity:3}]], ['y',[{id:'b',quantity:1}]]
  ]);
  cart.set('b',{product:b,quantity:2});
  assert.deepEqual([...groupCart(cart)],[
    ['x',[{id:'a',quantity:3}]], ['y',[{id:'b',quantity:2}]]
  ]);
});
