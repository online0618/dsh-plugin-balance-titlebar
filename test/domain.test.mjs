import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_HOLIDAYS,
  PEAK_WINDOWS_MIN,
  PRICE_TABLE,
  beijingParts,
  beijingDateRange,
  beijingMidnightMs,
  isPeakAt,
  nextBoundary,
  normalizeHolidays,
  normalizeAccountBalance,
  normalizeApiKeyBalance,
  priceForModel,
  summarizeUsagePayload,
} from '../lib/domain.js'

function bjMs(year, month, day, hour = 0, minute = 0, second = 0, ms = 0) {
  return Date.UTC(year, month - 1, day, hour - 8, minute, second, ms)
}
function bjSec(...args) {
  return bjMs(...args) / 1000
}
function bucket(hour, usage, minute = 0) {
  return { time: bjSec(2026, 12, 15, hour, minute), usage }
}
function usage(hit = 0, miss = 0, out = 0, request = 0) {
  return {
    PROMPT_CACHE_HIT_TOKEN: hit,
    PROMPT_CACHE_MISS_TOKEN: miss,
    RESPONSE_TOKEN: out,
    REQUEST: request,
  }
}

test('Beijing wall-clock and date range do not depend on the host timezone', () => {
  const ms = bjMs(2026, 12, 15, 0, 0, 0)
  const parts = beijingParts(ms)
  assert.equal(parts.dateKey, '2026-12-15')
  assert.equal(parts.weekday, 2)
  assert.equal(parts.hour, 0)
  assert.equal(parts.minutes, 0)
  assert.equal(beijingMidnightMs(bjMs(2026, 12, 15, 23, 59, 59, 999)), ms)
  const range = beijingDateRange(bjMs(2026, 12, 15, 20, 30))
  assert.deepEqual(range, {
    dateKey: '2026-12-15',
    startSec: ms / 1000,
    endSec: ms / 1000 + 86_400,
    tzOffsetSec: 28_800,
  })
})

test('2026 holiday defaults and config override normalization', () => {
  assert.equal(DEFAULT_HOLIDAYS.length, 33)
  assert.ok(DEFAULT_HOLIDAYS.includes('2026-10-01'))
  assert.ok(DEFAULT_HOLIDAYS.includes('2026-02-23'))
  assert.deepEqual(normalizeHolidays(), [...DEFAULT_HOLIDAYS].sort())
  assert.deepEqual(normalizeHolidays(['2027-01-01', 'bad', '2027-01-01']), ['2027-01-01'])
  assert.deepEqual(normalizeHolidays({ '2027-01-01': 1, '2027-01-02': 0 }), ['2027-01-01'])
})

test('peak matrix: weekday windows and weekend/holiday/off-hours valley', () => {
  const cases = [
    [bjMs(2026, 12, 14, 8, 59, 59), false],
    [bjMs(2026, 12, 14, 9, 0), true],
    [bjMs(2026, 12, 14, 11, 59, 59), true],
    [bjMs(2026, 12, 14, 12, 0), false],
    [bjMs(2026, 12, 14, 13, 59, 59), false],
    [bjMs(2026, 12, 14, 14, 0), true],
    [bjMs(2026, 12, 14, 17, 59, 59), true],
    [bjMs(2026, 12, 14, 18, 0), false],
    [bjMs(2026, 12, 14, 21, 0), false],
    [bjMs(2026, 12, 19, 10, 0), false], // Saturday
    [bjMs(2026, 12, 20, 15, 0), false], // Sunday
    [bjMs(2026, 10, 1, 10, 0), false], // statutory holiday on a weekday
    [bjMs(2026, 10, 8, 10, 0), true],
  ]
  for (const [at, expected] of cases) assert.equal(isPeakAt(at), expected, new Date(at).toISOString())
  assert.equal(isPeakAt(bjMs(2026, 12, 14, 10, 0), []), true)
  assert.equal(isPeakAt(bjMs(2026, 12, 14, 10, 0), ['2026-12-14']), false)
})

test('next boundary handles every window edge and exact-boundary strictness', () => {
  const b = (hour, minute = 0, second = 0, ms = 0) => nextBoundary(bjMs(2026, 12, 15, hour, minute, second, ms))
  assert.deepEqual(b(8, 59), { at: bjMs(2026, 12, 15, 9), to: 'peak', dayOffset: 0 })
  assert.deepEqual(b(9, 0), { at: bjMs(2026, 12, 15, 12), to: 'valley', dayOffset: 0 })
  assert.deepEqual(b(11, 59, 59, 999), { at: bjMs(2026, 12, 15, 12), to: 'valley', dayOffset: 0 })
  assert.deepEqual(b(12, 0), { at: bjMs(2026, 12, 15, 14), to: 'peak', dayOffset: 0 })
  assert.deepEqual(b(13, 59, 59), { at: bjMs(2026, 12, 15, 14), to: 'peak', dayOffset: 0 })
  assert.deepEqual(b(14, 0), { at: bjMs(2026, 12, 15, 18), to: 'valley', dayOffset: 0 })
  assert.deepEqual(b(17, 59, 59), { at: bjMs(2026, 12, 15, 18), to: 'valley', dayOffset: 0 })
  assert.deepEqual(b(18, 0), { at: bjMs(2026, 12, 16, 9), to: 'peak', dayOffset: 1 })
})

test('next boundary skips weekends and statutory holidays', () => {
  const fridayClose = nextBoundary(bjMs(2026, 12, 18, 18))
  assert.deepEqual(fridayClose, { at: bjMs(2026, 12, 21, 9), to: 'peak', dayOffset: 3 })
  assert.deepEqual(nextBoundary(bjMs(2026, 12, 19, 12)), { at: bjMs(2026, 12, 21, 9), to: 'peak', dayOffset: 2 })
  // Oct 1–7 are holidays; Oct 8 is the next weekday boundary.
  assert.deepEqual(nextBoundary(bjMs(2026, 10, 1, 10)), { at: bjMs(2026, 10, 8, 9), to: 'peak', dayOffset: 7 })
  assert.deepEqual(nextBoundary(bjMs(2026, 9, 30, 18)), { at: bjMs(2026, 10, 8, 9), to: 'peak', dayOffset: 8 })
})

test('official CNY prices map flash, pro, legacy flash names, and reject unknown models', () => {
  assert.deepEqual(priceForModel('deepseek-flash'), PRICE_TABLE.flash)
  assert.deepEqual(priceForModel('DeepSeek-V4-Pro-0813'), PRICE_TABLE.pro)
  assert.deepEqual(priceForModel('deepseek-v4-flash-vision-exp'), PRICE_TABLE.flash)
  assert.deepEqual(priceForModel('deepseek-chat'), PRICE_TABLE.flash)
  assert.equal(priceForModel('some-new-model'), null)
  assert.equal(priceForModel(''), null)
  assert.deepEqual(PEAK_WINDOWS_MIN, [[540, 720], [840, 1080]])
})

test('summarizeUsagePayload folds all API key series by bucket-time tier', () => {
  const startSec = bjSec(2026, 12, 15, 0)
  const endSec = startSec + 86_400
  const raw = {
    code: 0,
    data: {
      biz_code: 0,
      biz_data: {
        series: [
          {
            api_key: { sensitive_id: 'do-not-return-this' },
            model: 'deepseek-flash',
            buckets: [
              bucket(10, usage(1_000_000, 1_000_000, 1_000_000, 2)),
              bucket(13, usage(1_000_000, 1_000_000, 1_000_000, 1)),
            ],
          },
          {
            api_key: { sensitive_id: 'nor-this' },
            model: 'deepseek-flash',
            buckets: [bucket(15, usage(2_000_000, 500_000, 100_000, 3))],
          },
        ],
      },
    },
  }
  const result = summarizeUsagePayload(raw, { startSec, endSec })
  assert.equal(result.ok, true)
  assert.equal(result.amount, 16.94)
  assert.equal(result.requests, 6)
  assert.equal(result.tokens, 8_600_000)
  assert.equal(result.cacheHitTokens, 4_000_000)
  assert.equal(result.cacheMissTokens, 2_500_000)
  assert.equal(result.outputTokens, 2_100_000)
  assert.equal(result.partial, false)
  assert.equal(result.bucketCount, 3)
  assert.equal(result.byModel.length, 1)
  assert.equal(result.byModel[0].model, 'deepseek-flash')
  assert.equal(result.byModel[0].amount, 16.94)
  assert.equal(JSON.stringify(result).includes('sensitive_id'), false)
})

test('pro and flash prices differ by model and peak is exactly double valley', () => {
  const startSec = bjSec(2026, 12, 15, 0)
  const endSec = startSec + 86_400
  function one(model, hour) {
    return summarizeUsagePayload({
      series: [{ model, buckets: [{ time: bjSec(2026, 12, 15, hour), usage: usage(1_000_000, 1_000_000, 1_000_000, 1) }] }],
    }, { startSec, endSec })
  }
  assert.equal(one('deepseek-flash', 10).amount, 10.04)
  assert.equal(one('deepseek-flash', 13).amount, 5.02)
  assert.equal(one('deepseek-v4-pro', 10).amount, 36.3)
  assert.equal(one('deepseek-v4-pro', 19).amount, 18.15)
})

test('unknown models are partial rather than fabricated, empty usage is zero', () => {
  const startSec = bjSec(2026, 12, 15, 0)
  const endSec = startSec + 86_400
  const unknown = summarizeUsagePayload({
    series: [{
      model: 'mystery-model',
      buckets: [{ time: bjSec(2026, 12, 15, 10), usage: usage(500, 200, 100, 4) }],
    }],
  }, { startSec, endSec })
  assert.equal(unknown.ok, true)
  assert.equal(unknown.amount, 0)
  assert.equal(unknown.partial, true)
  assert.deepEqual(unknown.unknownModels, ['mystery-model'])
  assert.equal(unknown.byModel[0].priced, false)
  assert.equal(unknown.byModel[0].amount, null)
  assert.equal(unknown.tokens, 800)
  const empty = summarizeUsagePayload({ series: [] }, { startSec, endSec })
  assert.equal(empty.ok, true)
  assert.equal(empty.amount, 0)
  assert.equal(empty.tokens, 0)
  assert.equal(empty.partial, false)
})

test('buckets outside the Beijing day are ignored and malformed envelopes fail closed', () => {
  const startSec = bjSec(2026, 12, 15, 0)
  const endSec = startSec + 86_400
  const raw = {
    series: [{
      model: 'deepseek-flash',
      buckets: [
        { time: startSec - 3600, usage: usage(9_000_000, 0, 0, 9) },
        { time: startSec, usage: usage(1_000_000, 0, 0, 1) },
        { time: endSec, usage: usage(9_000_000, 0, 0, 9) },
      ],
    }],
  }
  const result = summarizeUsagePayload(raw, { startSec, endSec })
  assert.equal(result.ok, true)
  assert.equal(result.tokens, 1_000_000)
  assert.equal(result.requests, 1)
  assert.equal(result.amount, 0.02)
  assert.equal(result.bucketCount, 1)
  assert.equal(summarizeUsagePayload({ code: 40003 }).code, 'SESSION_EXPIRED')
  assert.equal(summarizeUsagePayload({ data: { biz_code: 40003 } }).code, 'SESSION_EXPIRED')
  assert.equal(summarizeUsagePayload(null).code, 'USAGE_SHAPE')
  assert.equal(summarizeUsagePayload({ data: { biz_data: {} } }).code, 'USAGE_SHAPE')
})

test('wallet normalization sums same-currency wallets and prefers CNY', () => {
  const account = normalizeAccountBalance({
    status: 'ready',
    value: [
      { currency: 'USD', balance: '10.00' },
      { currency: 'CNY', balance: '394.54554458' },
      { currency: 'CNY', balance: '5.45445542' },
    ],
    bonusWallets: [{ currency: 'CNY', balance: '1.5' }, { currency: 'USD', balance: '2' }],
  })
  assert.deepEqual(account, {
    currency: 'CNY',
    total: 401.5,
    toppedUp: 400,
    granted: 1.5,
    source: 'account',
    available: true,
  })
  assert.equal(normalizeAccountBalance({ status: 'ready', value: [] }), null)
  assert.equal(normalizeAccountBalance({ status: 'failed', value: [] }), null)
  assert.equal(normalizeAccountBalance(null), null)
  assert.deepEqual(normalizeApiKeyBalance({
    is_available: true,
    balance_infos: [{ currency: 'CNY', total_balance: '394.54', granted_balance: '0.00', topped_up_balance: '394.54' }],
  }), {
    currency: 'CNY',
    total: 394.54,
    toppedUp: 394.54,
    granted: 0,
    source: 'apiKey',
    available: true,
  })
  assert.equal(normalizeApiKeyBalance({ is_available: true, balance_infos: [] }), null)
  assert.equal(normalizeApiKeyBalance(null), null)
})
