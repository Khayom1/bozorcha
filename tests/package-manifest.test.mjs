import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const manifest = JSON.parse(
  await readFile(new URL('../package.json', import.meta.url), 'utf8')
)

test('package manifest is valid and defines the application commands', () => {
  assert.equal(manifest.name, 'bozorcha-taj')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.scripts.dev, 'next dev')
  assert.equal(manifest.scripts.build, 'next build')
  assert.equal(manifest.scripts.start, 'next start')
  assert.equal(manifest.scripts.test, 'node --test')
  assert.ok(manifest.dependencies.next)
  assert.ok(manifest.dependencies['@supabase/supabase-js'])
})
