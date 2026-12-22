import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../web/config.js';

test('the documented local and hosted project URLs work with a publishable key', async t => {
  const originalConfig = { ...config };
  const originalFetch = globalThis.fetch;
  t.after(() => {
    Object.assign(config, originalConfig);
    globalThis.fetch = originalFetch;
  });

  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({url, method: options.method, key: options.headers.apikey});
    return new Response('[]', {headers: {'Content-Type': 'application/json'}});
  };
  config.key = 'sb_publishable_fixture';
  const origins = ['http://localhost:54321', 'http://127.0.0.1:54321', 'https://bozorcha-example.invalid'];
  for (const [i, origin] of origins.entries()) {
    config.url = origin;
    const api = await import('../web/api.js?config-example=' + i);
    assert.equal(api.configured, true);
    assert.deepEqual(await api.db('bz_products?select=id'), []);
  }
  assert.deepEqual(calls, origins.map(origin => ({
    url: origin + '/rest/v1/bz_products?select=id',
    method: 'GET',
    key: 'sb_publishable_fixture'
  })));
});
