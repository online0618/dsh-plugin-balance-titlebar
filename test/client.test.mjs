import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DEFAULT_HOLIDAYS, nextBoundary as domainNextBoundary } from '../lib/domain.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let captured = null
globalThis.window = {
  __ModuleLoader__: {
    load(definition) { captured = definition },
  },
}
await import(pathToFileURL(path.join(root, 'lib/client.js')).href + '?test=' + Date.now())
assert.ok(captured, 'client module registers with the DSH module loader')
assert.equal(captured.id, 'dsh-plugin-balance-titlebar')
const client = captured.factory(() => ({}))
const t = client.__test

function bjMs(year, month, day, hour = 0, minute = 0, second = 0, ms = 0) {
  return Date.UTC(year, month - 1, day, hour - 8, minute, second, ms)
}

test('module shape and slot registration', () => {
  assert.equal(client.inject[0], 'slots')
  assert.equal(typeof client.apply, 'function')
  let injectedKey = null
  let registration = null
  const ctx = {
    slots: {
      inject(key, callback) { injectedKey = key; callback() },
      register(options, component) { registration = { options, component }; return { dispose() {} } },
    },
  }
  client.apply(ctx)
  assert.equal(injectedKey, 'shell.overlay')
  assert.equal(registration.options.name, 'shell.overlay')
  assert.equal(registration.options.id, 'deepseek-balance-titlebar')
  assert.equal(registration.options.order, 40)
  assert.equal(typeof registration.component, 'function')
})

test('client holiday fallback stays in sync with the Host default', () => {
  assert.deepEqual(t.DEFAULT_HOLIDAYS, [...DEFAULT_HOLIDAYS])
})

test('client peak clock matches Host across boundaries, weekend, and holiday', () => {
  const cases = [
    [bjMs(2026, 12, 14, 8, 59, 59), false],
    [bjMs(2026, 12, 14, 9, 0), true],
    [bjMs(2026, 12, 14, 11, 59, 59), true],
    [bjMs(2026, 12, 14, 12, 0), false],
    [bjMs(2026, 12, 14, 13, 59, 59), false],
    [bjMs(2026, 12, 14, 14, 0), true],
    [bjMs(2026, 12, 14, 17, 59, 59), true],
    [bjMs(2026, 12, 14, 18, 0), false],
    [bjMs(2026, 12, 19, 10, 0), false],
    [bjMs(2026, 10, 1, 10, 0), false],
    [bjMs(2026, 10, 8, 10, 0), true],
  ]
  for (const [at, expected] of cases) {
    assert.equal(t.isPeakAt(at), expected, new Date(at).toISOString())
    assert.deepEqual(t.nextBoundary(at), domainNextBoundary(at))
  }
})

test('client period copy shows current state, next switch, and countdown', () => {
  const morning = t.periodSnapshot(bjMs(2026, 12, 15, 10, 0))
  assert.equal(morning.peak, true)
  assert.equal(morning.label, '峰期')
  assert.equal(morning.nextText, '今天 12:00 转谷期')
  assert.equal(morning.countdown, '2小时后')
  assert.equal(morning.valleyDay, false)
  const noon = t.periodSnapshot(bjMs(2026, 12, 15, 12, 0))
  assert.equal(noon.peak, false)
  assert.equal(noon.label, '谷期')
  assert.equal(noon.nextText, '今天 14:00 转峰期')
  assert.equal(noon.countdown, '2小时后')
  const afterClose = t.periodSnapshot(bjMs(2026, 12, 15, 18, 30))
  assert.equal(afterClose.nextText, '明天 09:00 转峰期')
  assert.equal(afterClose.countdown, '14小时30分钟后')
  const friday = t.periodSnapshot(bjMs(2026, 12, 18, 18, 0))
  assert.equal(friday.nextText, '周一 09:00 转峰期')
  const saturday = t.periodSnapshot(bjMs(2026, 12, 19, 12, 0))
  assert.equal(saturday.label, '谷期')
  assert.equal(saturday.valleyDay, true)
  assert.equal(saturday.weekend, true)
  assert.equal(saturday.nextText, '周一 09:00 转峰期')
  const holiday = t.periodSnapshot(bjMs(2026, 10, 1, 10, 0))
  assert.equal(holiday.label, '谷期')
  assert.equal(holiday.holiday, true)
  assert.equal(holiday.valleyDay, true)
  assert.equal(holiday.nextText, '周四 09:00 转峰期')
})

test('countdown formatting has hours, minutes, seconds, and zero-safe floor', () => {
  assert.equal(t.formatCountdown(2 * 3_600_000), '2小时后')
  assert.equal(t.formatCountdown(3_600_000 + 1), '1小时1分钟后')
  assert.equal(t.formatCountdown(1_800_000), '30分钟后')
  assert.equal(t.formatCountdown(90_000), '2分钟后')
  assert.equal(t.formatCountdown(61_000), '2分钟后')
  assert.equal(t.formatCountdown(15_000), '15秒后')
  assert.equal(t.formatCountdown(-10), '0秒后')
})

test('money, spend, compact token, and count formatting', () => {
  assert.equal(t.fmtMoney(394.54554458, 'CNY'), '¥394.55')
  assert.equal(t.fmtMoney(1234.5, 'CNY'), '¥1,234.50')
  assert.equal(t.fmtMoney(12, 'USD'), '$12.00')
  assert.equal(t.fmtMoney(null, 'CNY'), '--')
  assert.equal(t.fmtMoney(Number.NaN, 'CNY'), '--')
  assert.equal(t.fmtSpend(24.23166468), '¥24.23')
  assert.equal(t.fmtSpend(0.1234), '¥0.123')
  assert.equal(t.fmtSpend(0.00934), '¥0.0093')
  assert.equal(t.fmtSpend(0), '¥0.00')
  assert.equal(t.fmtSpend(1234.5), '¥1,234.50')
  assert.equal(t.fmtSpend(null), '--')
  assert.equal(t.fmtCompact(267_369_686), '267.37M')
  assert.equal(t.fmtCompact(3_029_493), '3.03M')
  assert.equal(t.fmtCompact(981_473), '981.47K')
  assert.equal(t.fmtCompact(1234), '1.23K')
  assert.equal(t.fmtCompact(0), '0')
  assert.equal(t.fmtCompact(1_000_000_000), '1B')
  assert.equal(t.fmtCount(936), '936')
  assert.equal(t.fmtCount(1234), '1,234')
  assert.equal(t.fmtCount(null), '--')
})

test('client CSS uses only live theme tokens, no raw colors, and no misspelled font weight', () => {
  const source = fs.readFileSync(path.join(root, 'lib/client.js'), 'utf8')
  assert.equal(source.includes('fon-weight'), false)
  const cssStart = source.indexOf('const CSS = `')
  const cssEnd = source.indexOf('`\n\n    function pad2', cssStart)
  const css = source.slice(cssStart, cssEnd)
  assert.ok(css.length > 2000)
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css), false, 'CSS should not hard-code hex colors')
  assert.equal(/\brgba?\(/.test(css), false, 'CSS should not hard-code rgb colors')
  const allowed = new Set([
    '--dsw-alias-label-primary',
    '--dsw-alias-label-secondary',
    '--dsw-alias-border-l1',
    '--dsw-alias-border-l2',
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-state-idle-primary',
    '--dsw-alias-brand-primary',
    '--dsw-alias-state-warn-primary',
    '--dsw-alias-state-success-primary',
  ])
  const used = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1])
  assert.ok(used.length > 10)
  for (const name of used) assert.ok(allowed.has(name), 'unexpected theme token: ' + name)
})
