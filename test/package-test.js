import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { describe, it } from 'node:test'

const require = createRequire(import.meta.url)

describe('package entry', () => {
  it('import() exposes the helpers', async () => {
    const fixtures = await import('@haraka/test-fixtures')
    assert.equal(typeof fixtures.makePlugin, 'function')
    assert.equal(typeof fixtures.plugin, 'function')
    assert.equal(typeof fixtures.connection.createConnection, 'function')
  })

  it('require() returns the same module, as CJS plugin tests use it', async () => {
    const fixtures = require('@haraka/test-fixtures')
    const esm = await import('@haraka/test-fixtures')
    assert.equal(fixtures.makePlugin, esm.makePlugin)
    assert.equal(fixtures.stub.stub, esm.stub)
  })

  it('installs the constants as globals', async () => {
    await import('@haraka/test-fixtures')
    assert.equal(globalThis.DENY, 902)
  })

  it('rejects deep imports', async () => {
    await assert.rejects(import('@haraka/test-fixtures/lib/plugin.js'), {
      code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
    })
  })
})
