import test from 'node:test'
import assert from 'node:assert/strict'
import { updateRestartScript } from '../lib/index.js'

test('updateRestartScript pins package, port and restart fallbacks', () => {
  const script = updateRestartScript({
    packageName: '@deepseek-ai/dsh',
    updateVersion: '9.9.9',
    launcherName: 'deepseek',
    launchProfile: 'web',
    binDir: '/tmp/bin',
  }, 3080, '/tmp/update.log')
  assert.match(script, /npm install -g "@deepseek-ai\/dsh@9\.9\.9"/)
  assert.match(script, /target port: 3080/)
  assert.match(script, /restart via launcher deepseek/)
  assert.match(script, /--profile "web"/)
})
