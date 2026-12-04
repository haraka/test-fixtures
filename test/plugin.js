import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, it, beforeEach } from 'node:test'

import { DENY } from '@haraka/constants'

import Plugin from '../lib/plugin.js'

describe('plugin', () => {
  it('exports a Plugin function', () => {
    assert.equal(typeof Plugin, 'function')
  })

  it('creates a new Plugin from .js', () => {
    const newPlugin = new Plugin(path.join('test', 'fixtures', 'mock-plugin'))
    assert.ok(newPlugin)
  })

  it('creates a new Plugin from dir', () => {
    const newPlugin = new Plugin(path.join('test', 'fixtures', 'mock-plugin-dir'))
    assert.ok(newPlugin)
  })

  describe('register', () => {
    let plugin

    beforeEach(() => {
      plugin = new Plugin(path.join('test', 'fixtures', 'mock-plugin-dir'))
    })

    it('register exists', () => {
      assert.equal(typeof plugin.register, 'function')
    })

    it('register runs', () => {
      plugin.register()
      assert.ok(true) // register() didn't throw
    })

    it('can register plugin with inheritance', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'mock-plugin'))
      assert.equal(typeof pi.register, 'function')
      pi.register()
      assert.ok(Object.keys(pi.base))
    })

    it('plugin name remains the same after a plugin inherits', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'mock-plugin'))
      assert.equal(typeof pi.register, 'function')
      pi.register()
      assert.equal(pi.name, path.join('test', 'fixtures', 'mock-plugin'))
    })
  })

  describe('_get_plugin_path', () => {
    let plugin

    beforeEach(() => {
      plugin = new Plugin(path.join('test', 'fixtures', 'mock-plugin'))
    })

    it('returns a path for a .js plugin', () => {
      const result = plugin._get_plugin_path(path.join('test', 'fixtures', 'mock-plugin'))
      assert.ok(result)
      assert.ok(result.endsWith('.js'))
    })

    it('returns an absolute path', () => {
      const result = plugin._get_plugin_path(path.join('test', 'fixtures', 'mock-plugin'))
      assert.ok(path.isAbsolute(result))
    })

    it('returns a path ending in package.json for a dir plugin', () => {
      const result = plugin._get_plugin_path(path.join('test', 'fixtures', 'mock-plugin-dir'))
      assert.ok(result)
      assert.ok(result.endsWith('package.json'))
    })

    it('sets hasPackageJson true for a dir plugin', () => {
      plugin._get_plugin_path(path.join('test', 'fixtures', 'mock-plugin-dir'))
      assert.equal(plugin.hasPackageJson, true)
    })

    it('sets hasPackageJson false for a .js plugin', () => {
      plugin.hasPackageJson = true
      plugin._get_plugin_path(path.join('test', 'fixtures', 'mock-plugin'))
      assert.equal(plugin.hasPackageJson, false)
    })

    it('returns undefined for a non-existent plugin', () => {
      const result = plugin._get_plugin_path('nonexistent-plugin')
      assert.equal(result, undefined)
    })
  })

  describe('inherits', () => {
    it('compiles the parent plugin once', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'hook-plugin'))
      pi.inherits('parent-plugin')
      assert.equal(pi.base['parent-plugin'].compiled, 1)
    })
  })

  describe('_get_code of a package plugin', () => {
    it('quotes any path safely', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'mock-plugin-dir'))
      const dir = '/tmp/odd\\"); throw 1; x'
      const pkg = path.join(dir, 'package.json')
      const code = pi._get_code(pkg)
      assert.ok(code.includes(`require(${JSON.stringify(path.dirname(pkg))})`))
    })
  })

  describe('haraka_require', () => {
    it('returns the logger object, as legacy plugins expect', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'hook-plugin'))
      assert.equal(typeof pi.haraka_require('logger').loginfo, 'function')
      assert.equal(typeof pi.core_require('logger').add_log_methods, 'function')
    })

    it('returns the Plugin class', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'hook-plugin'))
      assert.equal(pi.haraka_require('plugin'), Plugin)
    })
  })

  describe('ES module plugins', () => {
    it('loads a single-file ES module plugin', async () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'esm-plugin'))
      pi.register()
      assert.equal(pi.registered, true)
      assert.deepEqual(pi.hooks.mail, ['mail_deny'])
      const result = await new Promise((resolve) => pi.mail_deny((rc, msg) => resolve({ rc, msg })))
      assert.deepEqual(result, { rc: DENY, msg: `${pi.name} says no` })
    })

    it('loads a hashbang-prefixed ES module plugin', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'hashbang-plugin'))
      pi.register()
      assert.equal(pi.registered, true)
    })

    it('gives a single-file ES module plugin the server global', () => {
      delete globalThis.server
      const pi = new Plugin(path.join('test', 'fixtures', 'esm-plugin'))
      assert.deepEqual(pi.server_notes(), {})
    })

    it('loads an ES module package plugin', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'esm-plugin-dir'))
      pi.register()
      assert.equal(pi.registered, true)
      assert.equal(typeof pi.hook_connect, 'function')
    })

    it('gives a legacy plugin script its __dirname', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'dirname-plugin'))
      assert.equal(pi.plugin_dir, path.resolve('test', 'fixtures'))
    })

    it('still runs a legacy plugin file in the vm sandbox', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'hook-plugin'))
      assert.ok(!pi._get_code(pi.plugin_path).includes('require("'))
    })
  })

  describe('_get_code', () => {
    it('loads package plugins via directory require shim', () => {
      const pi = new Plugin(path.join('test', 'fixtures', 'mock-plugin-dir'))
      const code = pi._get_code(pi.plugin_path)

      assert.equal(typeof code, 'string')
      assert.ok(code.includes('require("'))
      assert.ok(code.includes('mock-plugin-dir'))
    })
  })
})
