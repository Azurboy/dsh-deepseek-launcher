import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureLauncher, normalizeSettings } from '../lib/index.js'

test('normalizeSettings validates and falls back to defaults', () => {
  const result = normalizeSettings({ launcherName: 'ds', checkIntervalMs: 3600000 })
  assert.deepEqual(result.errors, [])
  assert.equal(result.config.launcherName, 'ds')
  assert.equal(result.config.checkIntervalMs, 3600000)
  const bad = normalizeSettings({ launcherName: '../evil', checkIntervalMs: 1000 })
  assert.ok(bad.errors.length > 0)
  assert.equal(bad.config.launcherName, 'deepseek')
})

test('ensureLauncher honors a custom command name', async () => {
  const binDir = await mkdtemp(join(tmpdir(), 'dshdl-custom-'))
  try {
    const result = await ensureLauncher({ launcherName: 'ds', binDir, installLauncher: true })
    assert.equal(result.installed, true)
    const text = await readFile(join(binDir, 'ds'), 'utf8')
    assert.match(text, /# installed by dsh-deepseek-launcher/)
    assert.match(text, /--profile "web"/)
  } finally {
    await rm(binDir, { recursive: true, force: true })
  }
})
