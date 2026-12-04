import * as constants from '@haraka/constants'

/** @typedef {import('./lib/plugin.js').LoadedPlugin} LoadedPlugin */
/** @typedef {import('./lib/connection.js').Connection} Connection */
/** @typedef {import('./lib/transaction.js').Transaction} Transaction */
/** @typedef {import('./lib/hooks.js').HookResult} HookResult */
/** @typedef {import('./lib/stub.js').Stub} Stub */

// constants become globals on import, so test files can use OK, DENY, ...
// at module top level (e.g. in a `cases` table) before constructing a Plugin
constants.import(globalThis)

export { default as results, default as result_store } from '@haraka/results'

export * as assertions from './lib/assertions.js'
export * as connection from './lib/connection.js'
export * as dns from './lib/dns.js'
export * as helpers from './lib/helpers.js'
export * as hooks from './lib/hooks.js'
export * as line_socket from './lib/line_socket.js'
export { default as logger } from './lib/logger.js'
export { default as plugin } from './lib/plugin.js'
export * as transaction from './lib/transaction.js'

export { stub } from './lib/stub.js'

export { callHook, makePlugin, makeConnection, getResult } from './lib/helpers.js'
export {
  callConnect,
  callHelo,
  callEhlo,
  callMail,
  callRcpt,
  callRcptOk,
  callData,
  callDataPost,
  callQueue,
  callQueueOk,
  callDisconnect,
} from './lib/hooks.js'
export { assertCont, assertOk, assertDeny, assertResult } from './lib/assertions.js'
