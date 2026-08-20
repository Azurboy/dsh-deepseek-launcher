import test from 'node:test'
import assert from 'node:assert/strict'
import { compareVersions } from '../lib/index.js'

test('compareVersions orders numeric cores', () => {
  assert.equal(compareVersions('0.1.0', '0.1.0-rc.7'), 1)
  assert.equal(compareVersions('0.1.0-rc.7', '0.1.0'), -1)
  assert.equal(compareVersions('0.1.0-rc.7', '0.1.0-rc.8'), -1)
  assert.equal(compareVersions('v1.2.3', '1.2.3'), 0)
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1)
  assert.equal(compareVersions('1.2.3-alpha.1', '1.2.3-alpha.2'), -1)
  assert.equal(compareVersions('1.2.3-alpha.10', '1.2.3-alpha.9'), 1)
})
