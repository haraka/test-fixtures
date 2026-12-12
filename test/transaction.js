import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'

import * as transaction from '../lib/transaction.js'

describe('transaction', () => {
  it('exports createTransaction', () => {
    assert.equal(typeof transaction.createTransaction, 'function')
  })

  it('creates a new transaction', () => {
    const newTrans = transaction.createTransaction()
    assert.ok(newTrans)
  })

  it('can set and get a header', () => {
    const newTrans = transaction.createTransaction()
    newTrans.add_header('X-Test-Header', 'Has a value')
    assert.equal(newTrans.header.get('X-Test-Header'), 'Has a value')
  })

  it('can call message_stream.add_line', () => {
    const newTrans = transaction.createTransaction()
    newTrans.message_stream.add_line('foo\r\n')
  })

  describe('message_stream', () => {
    const create = () => transaction.createTransaction('', { headers: { max_lines: 1000 } })

    const fill = (txn) => {
      for (const line of ['Subject: hi\r\n', '\r\n', 'body\r\n']) txn.add_data(line)
    }

    it('end_data calls back once the message is stored', async () => {
      const txn = create()
      fill(txn)
      await new Promise((resolve) => txn.end_data(resolve))
      assert.equal((await txn.message_stream.get_data()).toString(), 'Subject: hi\r\n\r\nbody\r\n')
    })

    it('end_data with no callback stores the message', async () => {
      const txn = create()
      fill(txn)
      txn.end_data()
      const chunks = []
      for await (const chunk of txn.message_stream) chunks.push(chunk)
      assert.equal(Buffer.concat(chunks).toString(), 'Subject: hi\r\n\r\nbody\r\n')
    })

    it('get_data(cb) throws, as in Haraka', () => {
      const txn = create()
      assert.throws(() => txn.message_stream.get_data(() => {}), TypeError)
    })
  })

  it('can add a multiple value header', () => {
    const newTrans = transaction.createTransaction()
    newTrans.add_header('X-Test-Header', 'Has a value')
    newTrans.add_header('X-Test-Header', 'and another')
    const testHdrVals = newTrans.header.get_all('X-Test-Header')
    assert.equal(testHdrVals[0], 'Has a value')
    assert.equal(testHdrVals[1], 'and another')
  })

  it('can add_data with parse_body = true', () => {
    const newTrans = transaction.createTransaction('', {
      headers: { max_lines: 1000 },
    })
    newTrans.parse_body = true
    newTrans.add_data(`From: test@example.com\r\n`)
    newTrans.add_data(`\r\n`)
    newTrans.add_data(`abcde\r\n`)
    newTrans.add_data(`zyxwvu\r\n`)
  })

  describe('Header', () => {
    let txn

    beforeEach(() => {
      txn = transaction.createTransaction()
    })

    it('add/get', () => {
      txn.header.add('From', 'Some Body <body@example.com>')
      assert.ok(txn)
      assert.equal(txn.header.get('From'), 'Some Body <body@example.com>')
    })

    it('get_decoded', () => {
      txn.header.add('From', 'Some Body <body@example.com>')
      assert.ok(txn)
      assert.equal(txn.header.get_decoded('From'), 'Some Body <body@example.com>')
    })
  })
})
