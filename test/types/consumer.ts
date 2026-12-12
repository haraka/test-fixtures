import { OK } from '@haraka/constants'
import * as fixtures from '@haraka/test-fixtures'
import type { Connection, HookResult, LoadedPlugin, Stub } from '@haraka/test-fixtures'
import {
  assertCont,
  assertDeny,
  assertOk,
  callHook,
  callMail,
  callRcpt,
  getResult,
  makeConnection,
  makePlugin,
  stub,
} from '@haraka/test-fixtures'

const plugin = makePlugin('test/fixtures/hook-plugin', { register: false })
plugin.register()
const name: string = plugin.name
const hookRcptEcho: unknown = plugin.hook_rcpt_echo
plugin.config.get('hook-plugin.ini')

const conn = makeConnection({ ip: '192.0.2.1', mailFrom: 'a@example.com', rcptTo: ['b@example.com'] })
conn.remote.ip = '192.0.2.2'
conn.notes.seen = true
const txnNotes: unknown = conn.transaction?.notes
conn.results.add(plugin, { pass: 'x' })
const pass: unknown[] = getResult(conn, plugin).pass

async function hooks() {
  const r = await callMail(plugin, conn, 'a@example.com')
  assertCont(r)
  assertOk(r.rc)
  assertDeny(r, /no/, 550)
  await callRcpt(plugin, conn, 'b@example.com', 'hook_rcpt_echo')
  await callHook(plugin, 'hook_rcpt_echo', conn, [])
}

const s = stub(true)
s()
const called: boolean = s.called
const calls: number = s.callCount
fixtures.stub.stub()

const legacy = new fixtures.plugin('test/fixtures/hook-plugin')
const legacyHook: unknown = legacy.hook_rcpt_echo
const conn2 = fixtures.connection.createConnection()
const txn = fixtures.transaction.createTransaction()
fixtures.logger.loglevel = fixtures.logger.levels.DEBUG

async function dns() {
  const server = await fixtures.dns.start({ 'example.com': { a: ['192.0.2.1'] } })
  const resolver = server.resolver()
  const restore = server.patch(resolver)
  restore()
  await server.close()
}

const typed: [LoadedPlugin, Connection, Stub] = [plugin, conn, s]
const hookResult: Promise<HookResult> = callMail(plugin, conn, 'a@example.com')

// @ts-expect-error callMail needs an address
callMail(plugin, conn)

// @ts-expect-error makeConnection takes an options object
makeConnection('192.0.2.1')

const quiet = makeConnection({ stubLogs: true })
quiet.loginfo('hello')
const logged: boolean | undefined = quiet.loginfo.called
txn.logdebug('txn')
const stored: Promise<void> = txn.end_data()
txn.set_banner('banner')
const started: Promise<void> = conn2.init_transaction()
conn2.reset_transaction()
conn2.respond(250, 'ok')
conn2.mail_respond(OK)
fixtures.logger.loginfo('logger')
const level: number = fixtures.logger.LOGDEBUG

async function okHooks() {
  await fixtures.callRcptOk(plugin, conn, 'b@example.com')
  await fixtures.callQueueOk(plugin, conn, '250 queued')
}

void [
  level,
  stored,
  started,
  legacyHook,
  name,
  pass,
  called,
  calls,
  legacy,
  conn2,
  txn,
  hooks,
  dns,
  typed,
  hookResult,
  hookRcptEcho,
  txnNotes,
  logged,
  okHooks,
]
