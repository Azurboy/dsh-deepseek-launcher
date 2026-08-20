import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureLauncher } from '../lib/index.js'

test('ensureLauncher creates and updates a marked wrapper idempotently', async () => {
  const binDir = await mkdtemp(join(tmpdir(), 'dshdl-'))
  try {
    const config = { installLauncher: true, binDir }
    const first = await ensureLauncher(config)
    assert.equal(first.installed, true)
    const target = join(binDir, 'deepseek')
    const text = await readFile(target, 'utf8')
    assert.match(text, /# installed by dsh-deepseek-launcher/)
    assert.match(text, /npx --yes @deepseek-ai\/dsh --profile "web"/)
    const second = await ensureLauncher(config)
    assert.equal(second.reason, 'unchanged')
  } finally {
    await rm(binDir, { recursive: true, force: true })
  }
})

test('ensureLauncher never overwrites a foreign file', async () => {
  const binDir = await mkdtemp(join(tmpdir(), 'dshdl-'))
  try {
    const target = join(binDir, 'deepseek')
    await writeFile(target, '#!/bin/sh\necho mine\n')
    const result = await ensureLauncher({ installLauncher: true, binDir })
    assert.equal(result.installed, false)
    assert.match(result.reason, /not plugin-owned/)
    assert.equal(await readFile(target, 'utf8'), '#!/bin/sh\necho mine\n')
  } finally {
    await rm(binDir, { recursive: true, force: true })
  }
})
