import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../lib/index.js'
import { beijingDateRange, summarizeUsagePayload } from '../lib/domain.js'

const realFetch = globalThis.fetch

function wallet(balance = '394.54554458') {
  return {
    status: 'ready',
    value: [{ currency: 'CNY', balance }],
    bonusWallets: [{ currency: 'CNY', balance: '0' }],
  }
}

function usageEnvelope({ unknown = false, requests = 1 } = {}) {
  const { startSec } = beijingDateRange(Date.now())
  const series = [{
    api_key: { sensitive_id: 'must-not-leak-api-key-id', name: 'fake' },
    model: 'deepseek-flash',
    buckets: [{
      time: startSec + 10 * 3600,
      usage: {
        PROMPT_CACHE_HIT_TOKEN: 1_000_000,
        PROMPT_CACHE_MISS_TOKEN: 1_000_000,
        RESPONSE_TOKEN: 1_000_000,
        REQUEST: requests,
      },
    }],
  }]
  if (unknown) {
    series.push({
      api_key: { sensitive_id: 'another-secret-id' },
      model: 'mystery-model',
      buckets: [{
        time: startSec + 10 * 3600,
        usage: { PROMPT_CACHE_HIT_TOKEN: 500, PROMPT_CACHE_MISS_TOKEN: 0, RESPONSE_TOKEN: 0, REQUEST: 1 },
      }],
    })
  }
  return { code: 0, data: { biz_code: 0, biz_data: { series } } }
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

function makeHarness(options = {}) {
  const routes = []
  const cleanups = []
  const calls = { balance: 0, session: 0, resolve: 0, fetch: [] }
  const ctx = {
    effect(fn) {
      const disposer = fn()
      if (typeof disposer === 'function') cleanups.push(disposer)
    },
    get(name) {
      if (name !== 'credentials') return undefined
      return {
        async resolve(ref) {
          calls.resolve++
          if (options.apiKey === null) return null
          return { value: options.apiKey || 'fake-api-key-value', ref }
        },
      }
    },
    webServer: {
      register(route) { routes.push(route); return () => {} },
    },
    deepseekAccount: {
      async getBalance(meta) {
        calls.balance++
        if (options.getBalance) return options.getBalance(meta)
        return wallet()
      },
      async getPlatformSession() {
        calls.session++
        if (options.getPlatformSession) return options.getPlatformSession()
        return {
          origin: 'https://platform.test',
          token: 'account-secret-token',
          requestHeaders: { 'x-test-deploy': 'ok' },
        }
      },
    },
  }
  apply(ctx, options.config || { cacheMs: 0 })
  assert.equal(routes.length, 1)
  const route = routes[0]
  return {
    route,
    calls,
    cleanups,
    dispose() { for (const fn of cleanups.splice(0)) fn() },
  }
}

function invoke(handler, method = 'GET') {
  return new Promise((resolve, reject) => {
    let status = 0
    let headers = {}
    const res = {
      writeHead(code, hdrs) { status = code; headers = hdrs || {} },
      end(body) {
        try { resolve({ status, headers, body: JSON.parse(Buffer.from(body).toString('utf8')) }) }
        catch (error) { reject(error) }
      },
    }
    Promise.resolve(handler({ method }, res)).catch(reject)
  })
}

test.afterEach(() => {
  globalThis.fetch = realFetch
})

test('Host reads official account balance and account-wide usage with secrets kept in Host', async () => {
  const harness = makeHarness({ config: { cacheMs: 0 } })
  const fetchCalls = []
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init })
    return jsonResponse(usageEnvelope())
  }
  try {
    assert.equal(harness.route.path, '/dsh-plugin-balance-titlebar/state.json')
    assert.equal(harness.route.kind, 'exact')
    const result = await invoke(harness.route.handler, 'GET')
    assert.equal(result.status, 200)
    assert.equal(result.headers['cache-control'], 'no-store')
    assert.equal(result.headers['x-content-type-options'], 'nosniff')
    assert.equal(result.headers['access-control-allow-origin'], undefined)
    const snapshot = result.body
    assert.equal(snapshot.ok, true)
    assert.equal(snapshot.stale, false)
    assert.deepEqual(snapshot.balance, {
      currency: 'CNY',
      total: 394.54554458,
      toppedUp: 394.54554458,
      granted: 0,
      source: 'account',
      available: true,
      at: snapshot.balance.at,
    })
    assert.equal(snapshot.balance.at > 0, true)
    assert.equal(snapshot.usage.amount, 10.04)
    assert.equal(snapshot.usage.requests, 1)
    assert.equal(snapshot.usage.tokens, 3_000_000)
    assert.equal(snapshot.usage.source, 'platformUsageEstimate')
    assert.equal(snapshot.usage.estimated, true)
    assert.equal(snapshot.usage.partial, false)
    assert.equal(snapshot.issues.length, 0)
    assert.equal(snapshot.calendar.timezone, 'Asia/Shanghai')
    assert.equal(snapshot.calendar.timezoneOffsetSeconds, 28800)
    assert.equal(snapshot.calendar.holidays.length, 33)
    assert.equal(harness.calls.resolve, 0, 'API key should not be touched when the account wallet works')
    assert.equal(harness.calls.balance, 1)
    assert.equal(harness.calls.session, 1)
    assert.equal(fetchCalls.length, 1)
    assert.equal(fetchCalls[0].init.method, 'GET')
    assert.equal(fetchCalls[0].init.headers['x-dsh-auth-token'], 'account-secret-token')
    assert.equal(fetchCalls[0].init.headers['x-test-deploy'], 'ok')
    const url = new URL(fetchCalls[0].url)
    assert.equal(url.origin, 'https://platform.test')
    assert.equal(url.pathname, '/api/v0/usage/by_api_key/amount')
    const range = beijingDateRange(Date.now())
    assert.equal(url.searchParams.get('start'), String(range.startSec))
    assert.equal(url.searchParams.get('end'), String(range.endSec))
    assert.equal(url.searchParams.get('tz'), '28800')
    const serialized = JSON.stringify(snapshot)
    assert.equal(serialized.includes('account-secret-token'), false)
    assert.equal(serialized.includes('fake-api-key-value'), false)
    assert.equal(serialized.includes('must-not-leak-api-key-id'), false)
    assert.equal(serialized.includes('another-secret-id'), false)
    assert.equal(serialized.includes('sensitive_id'), false)
  } finally {
    harness.dispose()
  }
})

test('signed-out Host falls back to API-key balance but reports usage unavailable, never zero', async () => {
  const harness = makeHarness({
    config: { cacheMs: 0 },
    getBalance: async () => null,
    getPlatformSession: async () => null,
  })
  const fetchCalls = []
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init })
    return jsonResponse({
      is_available: true,
      balance_infos: [{ currency: 'CNY', total_balance: '394.54', granted_balance: '0.00', topped_up_balance: '394.54' }],
    })
  }
  try {
    const result = await invoke(harness.route.handler, 'GET')
    const snapshot = result.body
    assert.equal(snapshot.ok, true)
    assert.equal(snapshot.balance.source, 'apiKey')
    assert.equal(snapshot.balance.total, 394.54)
    assert.equal(snapshot.usage, null)
    assert.equal(snapshot.stale, false)
    assert.equal(snapshot.issues.length, 1)
    assert.equal(snapshot.issues[0].scope, 'usage')
    assert.equal(snapshot.issues[0].code, 'SIGNED_OUT')
    assert.equal(snapshot.issues[0].message, '登录 DeepSeek 账号后可查看全账号今日消耗')
    assert.equal(fetchCalls.length, 1)
    assert.equal(fetchCalls[0].url, 'https://api.deepseek.com/user/balance')
    assert.equal(fetchCalls[0].init.headers.authorization, 'Bearer fake-api-key-value')
    assert.equal(JSON.stringify(snapshot).includes('fake-api-key-value'), false)
    assert.equal(harness.calls.resolve, 1)
  } finally {
    harness.dispose()
  }
})

test('usage failures keep last same-day value as stale, then a successful refresh clears the issue', async () => {
  const harness = makeHarness({ config: { cacheMs: 0 } })
  let mode = 'ok'
  globalThis.fetch = async () => {
    if (mode === 'down') throw new TypeError('network down')
    if (mode === 'second') return jsonResponse(usageEnvelope({ requests: 2 }))
    return jsonResponse(usageEnvelope({ requests: 1 }))
  }
  try {
    const first = await invoke(harness.route.handler, 'GET')
    assert.equal(first.body.stale, false)
    assert.equal(first.body.usage.requests, 1)
    const firstAt = first.body.usage.at

    mode = 'down'
    const stale = await invoke(harness.route.handler, 'POST')
    assert.equal(stale.status, 200)
    assert.equal(stale.body.stale, true)
    assert.deepEqual(stale.body.usage, first.body.usage)
    assert.equal(stale.body.balance.total, 394.54554458)
    assert.equal(stale.body.issues.length, 1)
    assert.equal(stale.body.issues[0].scope, 'usage')
    assert.equal(stale.body.issues[0].stale, true)
    assert.equal(stale.body.issues[0].code, 'USAGE_UNAVAILABLE')
    assert.equal(stale.body.issues[0].message, '无法连接今日消耗服务')
    assert.equal(stale.body.usage.at, firstAt)

    mode = 'second'
    const recovered = await invoke(harness.route.handler, 'POST')
    assert.equal(recovered.body.stale, false)
    assert.equal(recovered.body.usage.requests, 2)
    assert.equal(recovered.body.usage.amount, 10.04)
    const expected = summarizeUsagePayload(usageEnvelope({ requests: 2 }), {
      startSec: beijingDateRange(Date.now()).startSec,
      endSec: beijingDateRange(Date.now()).endSec,
      holidays: recovered.body.calendar.holidays,
    })
    assert.equal(recovered.body.usage.amount, expected.amount)
    assert.equal(recovered.body.usage.tokens, expected.tokens)
    assert.equal(recovered.body.issues.length, 0)
  } finally {
    harness.dispose()
  }
})

test('unknown model payload surfaces partial estimate without raw platform fields', async () => {
  const harness = makeHarness({ config: { cacheMs: 0 } })
  globalThis.fetch = async () => jsonResponse(usageEnvelope({ unknown: true }))
  try {
    const result = await invoke(harness.route.handler, 'GET')
    assert.equal(result.body.usage.partial, true)
    assert.deepEqual(result.body.usage.unknownModels, ['mystery-model'])
    assert.equal(result.body.usage.amount, 10.04)
    assert.equal(JSON.stringify(result.body).includes('api_key'), false)
    assert.equal(JSON.stringify(result.body).includes('must-not-leak'), false)
  } finally {
    harness.dispose()
  }
})

test('Host caches snapshots for the TTL, refreshes on POST, rejects other methods', async () => {
  const harness = makeHarness({ config: { cacheMs: 60_000 } })
  globalThis.fetch = async () => jsonResponse(usageEnvelope())
  try {
    const first = await invoke(harness.route.handler, 'GET')
    const second = await invoke(harness.route.handler, 'GET')
    assert.equal(first.body.fetchedAt, second.body.fetchedAt)
    assert.equal(harness.calls.balance, 1)
    assert.equal(harness.calls.session, 1)
    const forced = await invoke(harness.route.handler, 'POST')
    // The calls below prove the forced path bypassed cache. Do not compare
    // fetchedAt for inequality: a fast machine can complete both inside one ms.
    assert.ok(forced.body.fetchedAt >= first.body.fetchedAt)
    assert.ok(forced.body.usage.at >= first.body.usage.at)
    assert.equal(harness.calls.balance, 2)
    assert.equal(harness.calls.session, 2)
    const rejected = await invoke(harness.route.handler, 'DELETE')
    assert.equal(rejected.status, 405)
    assert.equal(rejected.headers.allow, 'GET, POST')
    assert.equal(rejected.body.error, 'method not allowed')
    assert.equal(harness.calls.balance, 2)
  } finally {
    harness.dispose()
  }
})

test('holiday config override is passed to the Host calendar and response', async () => {
  const harness = makeHarness({ config: { cacheMs: 60_000, holidays: ['2027-01-01'] } })
  globalThis.fetch = async () => jsonResponse(usageEnvelope())
  try {
    const result = await invoke(harness.route.handler, 'GET')
    assert.deepEqual(result.body.calendar.holidays, ['2027-01-01'])
  } finally {
    harness.dispose()
  }
})
