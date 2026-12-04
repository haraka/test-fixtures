import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import vm from 'node:vm'

import config from '@haraka/config'
import * as constants from '@haraka/constants'

import logger from './logger.js'

const require = createRequire(import.meta.url)

// Installed under a project's node_modules, plugins resolve from that project.
const NODE_MODULES = `${path.sep}node_modules${path.sep}`
const lib_dir = import.meta.dirname
const base_dir = lib_dir.includes(NODE_MODULES) ? lib_dir.slice(0, lib_dir.lastIndexOf(NODE_MODULES)) : lib_dir

const server = { notes: {} }

/** @typedef {Plugin & Record<string, any>} LoadedPlugin a Plugin with its module's exports */

class Plugin {
  constructor(name) {
    // strip the haraka-plugin- prefix for identity, as core Haraka does, so
    // results land under the short name; path resolution keeps the full name
    this.name = name.startsWith('haraka-plugin-') ? name.slice(14) : name
    this.base = {}
    this.timeout = 10
    this.plugin_path = this._get_plugin_path(name)
    this.config = this._get_config()
    this.hooks = {}
    this.last_err = ''

    // Set in server.js; initialized to empty object
    // to prevent it from blowing up any unit tests.
    this.server = { notes: {} }

    constants.import(global)

    logger.add_log_methods(this, this.name)

    this._compile()
  }

  register() {
    // Plugin lifecycle hook - can be overridden via inherits()
  }

  haraka_require(name) {
    return require(`./${name}`)
  }

  core_require(name) {
    return this.haraka_require(name)
  }

  _has_package_json(candidate_path) {
    if (/\/package\.json$/.test(candidate_path)) {
      this.hasPackageJson = true
      return
    }

    const enclosing_dir = path.dirname(candidate_path)
    if (fileExists(path.join(enclosing_dir, 'package.json'))) {
      this.hasPackageJson = true
      return true
    }
    return false
  }

  _get_plugin_path(name) {
    this.hasPackageJson = false
    if (!name) name = this.name
    const paths = []
    if (base_dir === lib_dir) {
      // for haraka-test-fixture tests
      paths.push(
        path.resolve(base_dir, '..', `${name}.js`),
        path.resolve(base_dir, '..', name, 'package.json'),
        path.resolve(base_dir, '..', 'test', 'fixtures', `${name}.js`),
        path.resolve(base_dir, '..', 'test', 'fixtures', name, 'package.json'),
      )
    } else if ('plugins' == path.basename(base_dir)) {
      // for 'inherits' in Haraka/tests/plugins/*.js
      paths.push(path.resolve(base_dir, `${name}.js`), path.resolve(base_dir, name, 'package.json'))
    } else {
      if (dirExists(path.join(base_dir, 'plugins'))) {
        // Haraka/plugins/*.js && Haraka/node_modules/*
        paths.push(
          path.resolve(base_dir, 'plugins', `${name}.js`),
          path.resolve(base_dir, 'plugins', name, 'package.json'),
          path.resolve(base_dir, 'node_modules', name, 'package.json'),
        )
      } else {
        // npm packaged plugins
        paths.push(
          // npm packaged plugin inheriting an npm packaged plugin
          path.resolve(base_dir, 'node_modules', name, 'package.json'),

          path.resolve(base_dir, `${name}.js`),
          path.resolve(base_dir, 'package.json'),
        )
      }
    }
    // console.log(paths);

    for (let i = 0; i < paths.length; i++) {
      try {
        fs.statSync(paths[i])
        this._has_package_json(paths[i])
        return paths[i]
      } catch (err) {
        switch (err.code) {
          case 'ENOENT':
            break
          default:
            console.error(`Error checking for plugin ${name} at ${paths[i]}: ${err.message}`)
        }
      }
    }
  }

  _get_config() {
    if (this.hasPackageJson) {
      // It's a package/folder plugin - look in plugin folder for defaults,
      // haraka/config folder for overrides
      return config.module_config(path.dirname(this.plugin_path), process.env.HARAKA || base_dir)
    }

    if (process.env.HARAKA) {
      // Plain .js file, installed mode - look in core folder for defaults,
      // install dir for overrides
      return config.module_config(base_dir, process.env.HARAKA)
    }

    if (process.env.HARAKA_TEST_DIR) {
      return config.module_config(process.env.HARAKA_TEST_DIR)
    }

    // Plain .js file, git mode - just look in this folder
    return config.module_config(base_dir)
  }

  register_hook(hook_name, method_name, priority) {
    priority = parseInt(priority)
    if (!priority) priority = 0
    if (priority > 100) priority = 100
    if (priority < -100) priority = -100

    this.hooks[hook_name] = this.hooks[hook_name] || []
    this.hooks[hook_name].push(method_name)

    this.loginfo(`registered hook ${hook_name} to ${this.name}.${method_name} priority ${priority}`)
  }

  _get_code(pi_path) {
    if (this.hasPackageJson) return require_code(path.dirname(pi_path))

    let source
    try {
      source = fs.readFileSync(pi_path, 'utf8')
    } catch (err) {
      throw `Loading plugin ${this.name} failed: ${err}`
    }
    if (is_module(source, pi_path)) {
      this.isModule = true
      return require_code(pi_path)
    }
    // a hashbang is only valid as the first line, and "use strict" goes there
    return `"use strict";\n${source.replace(/^#!.*/, '')}`
  }

  inherits(parent_name) {
    const parent_plugin = load_and_compile(parent_name)

    // A core base plugin (e.g. 'auth/auth_base', 'queue/discard') is
    // not resolvable from a standalone plugin's test environment;
    // _get_plugin_path() then falls through to the current plugin's
    // own package.json, so `parent_plugin` is really *this* plugin.
    // Inheriting from ourselves and re-invoking register() recurses
    // until the stack overflows. Treat an unresolved core base plugin
    // as a no-op instead.
    if (parent_plugin.plugin_path === this.plugin_path) {
      this.logdebug(`inherits('${parent_name}') not resolvable in test fixtures; skipping`)
      return
    }

    for (const method in parent_plugin) {
      if (!this[method]) {
        this[method] = parent_plugin[method]
      }
    }
    if (parent_plugin.register) {
      parent_plugin.register.call(this)
    }
    this.base[parent_name] = parent_plugin
  }

  _make_custom_require() {
    return (module) => {
      // module plugins see the globals a package plugin does
      if (this.hasPackageJson || this.isModule) {
        const mod = require(module)
        constants.import(global)
        global.server = server
        return mod
      }

      if (module === './config') {
        return this.config
      }

      if (!/^\./.test(module)) {
        return require(module)
      }

      for (const ext of [`${module}.js`, module]) {
        if (fs.existsSync(path.join(base_dir, ext))) {
          return require(module)
        }
      }

      return require(path.join(path.dirname(this.plugin_path), module))
    }
  }

  _compile() {
    const pp = this.plugin_path
    if (!pp) throw 'could not find path to plugin'
    const code = this._get_code(pp)
    if (!code) return

    const sandbox = {
      require: this._make_custom_require(),
      __filename: pp,
      __dirname: path.dirname(pp),
      exports: this,
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      process,
      Buffer,
      Math,
      server,
      setImmediate,
    }
    if (this.hasPackageJson) {
      delete sandbox.__filename
    }
    constants.import(sandbox)
    runInSandbox(code, sandbox, this.plugin_path)
  }
}

function runInSandbox(code, sandbox, filename) {
  if (typeof vm.Script === 'function' && typeof vm.createContext === 'function') {
    const context = vm.createContext(sandbox)
    const script = new vm.Script(code, {
      filename,
      displayErrors: true,
    })
    return script.runInContext(context, { displayErrors: true })
  }

  // Backward-compat fallback for older runtimes.
  return vm.runInNewContext(code, sandbox, filename)
}

function dirExists(dir) {
  try {
    if (fs.statSync(dir).isDirectory()) return true
  } catch (ignore) {}
  return false
}

function fileExists(filePath) {
  try {
    if (fs.statSync(filePath).isFile()) return true
  } catch (ignore) {
    // console.error(ignore);
  }
  return false
}

// require(esm) loads an ES module plugin synchronously, as a package plugin is
function require_code(target) {
  if (/^win(32|64)/.test(process.platform)) {
    // escape the c:\path\back\slashes else they disappear
    target = target.replace(/\\/g, '\\\\')
  }
  // escape quotes to prevent string-literal breakouts from unusual paths
  target = target.replace(/"/g, '\\"')
  return `const _p = require("${target}"); for (const k in _p) { exports[k] = _p[k] }`
}

// import/export can't compile as a script, which is how Node detects ES module syntax too
function is_module(code, filename) {
  try {
    new vm.Script(code, { filename })
    return false
  } catch (err) {
    return err instanceof SyntaxError && /\b(import|export)\b/.test(err.message)
  }
}

function load_and_compile(name) {
  const plugin = new Plugin(name)
  if (!plugin.plugin_path) {
    throw `Loading plugin ${plugin.name} failed: No plugin with this name found`
  }
  plugin._compile()
  return plugin
}

// `new` yields the plugin with its module's exports
const LoadablePlugin = /** @type {(new (name: string) => LoadedPlugin) & typeof Plugin} */ (Plugin)

export { LoadablePlugin as default, LoadablePlugin as 'module.exports' }
