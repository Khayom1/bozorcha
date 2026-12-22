import test from 'node:test';import assert from 'node:assert/strict';import {transitions,groupCart,money} from '../web/core.js';
test('buyer can only cancel pending',()=>{assert.deepEqual(transitions('pending',false),['cancelled']);assert.deepEqual(transitions('confirmed',false),[]);});
test('seller transitions',()=>{assert.deepEqual(transitions('confirmed',true),['shipped','fulfilled','cancelled']);assert.deepEqual(transitions('fulfilled',true),[]);});
test('shipped orders expose only fulfillment to the seller',()=>{
  assert.deepEqual(transitions('shipped',true),['fulfilled']);
});
test('cart isolates sellers',()=>{const c=new Map([['a',{product:{id:'a',shop_id:'x'},quantity:2}],['b',{product:{id:'b',shop_id:'y'},quantity:1}]]);assert.equal(groupCart(c).size,2);assert.deepEqual(groupCart(c).get('x'),[{id:'a',quantity:2}]);});
test('currency',()=>assert.match(money(12),/TJS/));
