import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'

const repo = path.resolve(import.meta.dirname, '..')

const link_dirs = (from, to, skip) => {
  fs.mkdirSync(to, { recursive: true })
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === skip || !entry.isDirectory()) continue
    fs.symlinkSync(path.join(from, entry.name), path.join(to, entry.name), 'junction')
  }
}

// base_dir is the project root only when installed under its node_modules
describe('installed in a project', () => {
  let project
  let fixtures

  before(async () => {
    project = fs.mkdtempSync(path.join(os.tmpdir(), 'test-fixtures-'))
    const modules = path.join(project, 'node_modules')
    link_dirs(path.join(repo, 'node_modules'), modules, '@haraka')
    link_dirs(path.join(repo, 'node_modules', '@haraka'), path.join(modules, '@haraka'), 'test-fixtures')

    const pkg = path.join(modules, '@haraka', 'test-fixtures')
    for (const name of ['package.json', 'index.js', 'lib', 'config']) {
      fs.cpSync(path.join(repo, name), path.join(pkg, name), { recursive: true })
    }

    fs.writeFileSync(path.join(project, 'core.js'), "exports.name = 'core'\n")
    fs.mkdirSync(path.join(project, 'plugins'))
    fs.writeFileSync(
      path.join(project, 'plugins', 'core-user.js'),
      "const core = require('./core')\nexports.core_name = () => core.name\n",
    )

    fixtures = await import(pathToFileURL(path.join(pkg, 'index.js')).href)
  })

  after(() => fs.rmSync(project, { recursive: true, force: true }))

  it("loads a legacy plugin's ./ require from the project root", () => {
    const plugin = fixtures.makePlugin('core-user', { register: false })
    assert.equal(plugin.core_name(), 'core')
  })
})
