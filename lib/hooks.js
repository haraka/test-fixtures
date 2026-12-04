import { Address } from '@haraka/email-address'

import { invoke } from './invoke.js'

/**
 * Typed per-hook helpers.
 *
 *   const { rc, msg } = await callMail(plugin, conn, 'user@host')
 *
 * Each helper:
 *   - takes natural args (string addresses, not [new Address('<x>'), {}])
 *   - resolves method name from plugin.hooks[hookName] when possible
 *   - returns Promise<{rc, msg}> via the dual-mode invoke() dispatcher,
 *     passing the expected 4.0 hook arity so the dispatcher can tell a
 *     genuine 4.0 async hook from a 3.x callback hook declared `async`
 *
 * For plugins that export the hook method under a non-default name
 * (e.g. aliases registers 'aliases' for 'rcpt' via
 * `this.register_hook('rcpt', 'aliases')`), the helper finds it via
 * plugin.hooks (populated by register_hook). Callers can also pass
 * an explicit method name as the last argument when they need to bypass
 * the registry — useful for plugins that expose multiple methods on
 * one hook (priority ordering, etc.).
 */

export const resolveMethod = (plugin, hookName, explicit) => {
  if (explicit) return explicit
  const registered = plugin.hooks?.[hookName]
  if (registered && registered.length) return registered[0]
  for (const name of [`hook_${hookName}`, hookName]) {
    if (typeof plugin[name] === 'function') return name
  }
  throw new Error(
    `no method on plugin '${plugin.name}' for hook '${hookName}' (looked at plugin.hooks, hook_${hookName}, ${hookName})`,
  )
}

export const toAddress = (v) => {
  if (v instanceof Address) return v
  if (typeof v === 'string') return new Address(v.startsWith('<') ? v : `<${v}>`)
  if (v && typeof v === 'object' && v.address) return new Address(`<${v.address}>`)
  return v
}

/** @typedef {import('./plugin.js').LoadedPlugin} LoadedPlugin */
/** @typedef {import('./connection.js').Connection} Connection */
/** @typedef {{ rc: any, msg: any }} HookResult */

/** @param {string} hookName */
const noArg =
  (hookName) =>
  /**
   * @param {LoadedPlugin} plugin
   * @param {Connection} conn
   * @param {string} [method] call this method instead of the hook's registered one
   * @returns {Promise<HookResult>}
   */
  (plugin, conn, method) =>
    invoke(plugin, resolveMethod(plugin, hookName, method), [conn], { asyncArity: 1 })

/** @param {string} hookName */
const stringArg =
  (hookName) =>
  /**
   * @param {LoadedPlugin} plugin
   * @param {Connection} conn
   * @param {string} arg
   * @param {string} [method] call this method instead of the hook's registered one
   * @returns {Promise<HookResult>}
   */
  (plugin, conn, arg, method) =>
    invoke(plugin, resolveMethod(plugin, hookName, method), [conn, arg], { asyncArity: 2 })

/** @param {string} hookName */
const addressArg =
  (hookName) =>
  /**
   * @param {LoadedPlugin} plugin
   * @param {Connection} conn
   * @param {string | Address} addr
   * @param {object | string} [params] ESMTP params, or the method name
   * @param {string} [method] call this method instead of the hook's registered one
   * @returns {Promise<HookResult>}
   */
  (plugin, conn, addr, params, method) => {
    // A bare string in the `params` slot means the caller is using the
    // 4-arg form to pass a method override (params is always an object).
    if (typeof params === 'string' && method === undefined) {
      method = params
      params = undefined
    }
    return invoke(plugin, resolveMethod(plugin, hookName, method), [conn, [toAddress(addr), params ?? {}]], {
      asyncArity: 2,
    })
  }

export const callConnect = noArg('connect')
export const callHelo = stringArg('helo')
export const callEhlo = stringArg('ehlo')
export const callMail = addressArg('mail')
export const callRcpt = addressArg('rcpt')
/**
 * @param {LoadedPlugin} plugin
 * @param {Connection} conn
 * @param {string | Address} rcpt
 * @param {string} [method] call this method instead of the hook's registered one
 * @returns {Promise<HookResult>}
 */
export const callRcptOk = (plugin, conn, rcpt, method) =>
  invoke(plugin, resolveMethod(plugin, 'rcpt_ok', method), [conn, toAddress(rcpt)], { asyncArity: 2 })
export const callData = noArg('data')
export const callDataPost = noArg('data_post')
export const callQueue = noArg('queue')
/**
 * @param {LoadedPlugin} plugin
 * @param {Connection} conn
 * @param {string} msg the queue's response
 * @param {string} [method] call this method instead of the hook's registered one
 * @returns {Promise<HookResult>}
 */
export const callQueueOk = (plugin, conn, msg, method) =>
  invoke(plugin, resolveMethod(plugin, 'queue_ok', method), [conn, msg], { asyncArity: 2 })
export const callDisconnect = noArg('disconnect')
