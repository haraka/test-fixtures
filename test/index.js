import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, it } from 'node:test'

import * as fixtures from '../index.js'

describe('test-fixtures', () => {
  it('stub', () => {
    assert.equal('function', typeof fixtures.stub.stub)
  })

  it('logger', () => {
    assert.equal('function', typeof fixtures.logger.loginfo)
  })

  it('connection', () => {
    assert.equal('function', typeof fixtures.connection.createConnection)
  })

  it('transaction', () => {
    assert.equal('function', typeof fixtures.transaction.createTransaction)
  })

  it('line_socket', () => {
    assert.equal('function', typeof fixtures.line_socket.connect)
  })

  it('plugin', () => {
    const p = new fixtures.plugin(path.join('test', 'fixtures', 'mock-plugin'))
    assert.equal('function', typeof p._compile)
  })

  it('result_store', () => {
    const rs = new fixtures.result_store()
    // console.log(rs);
    assert.equal('function', typeof rs.add)
  })
})
