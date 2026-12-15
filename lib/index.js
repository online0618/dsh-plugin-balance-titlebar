/**
 * Host half of dsh-plugin-balance-titlebar.
 *
 * The Host is the only half that touches credentials:
 *   - balance: the official deepseekAccount service, with the API-key
 *     /user/balance endpoint as a signed-out fallback;
 *   - today's spend: official account-wide hourly token usage, priced locally
 *     from DeepSeek's published CNY table.
 *
 * The Client only receives sanitized numbers, timestamps, and issues.
 */
import {
  BEIJING_TZ_OFFSET_SECONDS,
  PEAK_WINDOWS_MIN,
  DEFAULT_HOLIDAYS,
  beijingDateRange,
  normalizeHolidays,
  normalizeAccountBalance,
  normalizeApiKeyBalance,
  summarizeUsagePayload,
} from './domain.js'

export const name = 'balance-titlebar'
export const inject = ['webServer', 'deepseekAccount']

const ROUTE = '/dsh-plugin-balance-titlebar/state.json'
const BALANCE_API_URL = 'https://api.deepseek.com/user/balance'
const USAGE_PATH = '/api/v0/usage/by_api_key/amount'
const DEFAULT_CACHE_MS = 10_000
const BALANCE_TIMEOUT_MS = 20_000
const USAGE_TIMEOUT_MS = 20_000

function jsonHeaders() {
  return {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    pragma: 'no-cache',
    'x-content-type-options': 'nosniff',
  }
}

function writeJson(res, status, value, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    ...jsonHeaders(),
    'content-length': String(body.length),
    ...extraHeaders,
  })
  res.end(body)
}

function issue(scope, code, message, stale = false) {
  return { scope, code, message, stale }
}

function balanceError(code, message) {
  return issue('balance', code, message)
}

function usageError(code, message) {
  return issue('usage', code, message)
}

function isTimeoutOrAbort(error) {
  return Boolean(error) && (error.name === 'TimeoutError' || error.name === 'AbortError')
}

/**
 * Read the official wallet first. If the DSH account is signed out or its
 * balance call fails, try the configured DEEPSEEK_API_KEY; the response keeps
 * only sanitized wallet numbers. Never logs credential values.
 */
async function readBalance(ctx, signal, clientMeta) {
  let accountIssue = null
  try {
    const outcome = await ctx.deepseekAccount.getBalance(clientMeta)
    if (outcome === null) {
      accountIssue = balanceError('SIGNED_OUT', '未登录 DeepSeek 账号')
    } else if (outcome && outcome.status === 'ready') {
      const normalized = normalizeAccountBalance(outcome)
      if (normalized) return { value: { ...normalized, at: Date.now() } }
      accountIssue = balanceError('BALANCE_SHAPE', '账号余额数据格式异常')
    } else {
      accountIssue = balanceError('BALANCE_UNAVAILABLE', '账号余额服务暂时不可用')
    }
  } catch (error) {
    accountIssue = isTimeoutOrAbort(error)
      ? balanceError('BALANCE_TIMEOUT', '账号余额服务响应超时')
      : balanceError('BALANCE_UNAVAILABLE', '账号余额服务暂时不可用')
  }

  let fallbackIssue = null
  try {
    const credentials = ctx.get('credentials')
    const credential = credentials ? await credentials.resolve('DEEPSEEK_API_KEY') : null
    if (!credential || !credential.value) {
      fallbackIssue = balanceError('NO_API_KEY', '未配置可用于余额查询的 API Key')
    } else {
      const response = await fetch(BALANCE_API_URL, {
        method: 'GET',
        headers: {
          authorization: 'Bearer ' + String(credential.value),
          accept: 'application/json',
        },
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(BALANCE_TIMEOUT_MS)]),
      })
      if (!response.ok) {
        fallbackIssue = balanceError(
          response.status === 401 ? 'API_KEY_REJECTED' : 'BALANCE_HTTP_ERROR',
          response.status === 401 ? 'API Key 被拒绝，无法查询余额' : '余额服务暂时不可用',
        )
      } else {
        let raw
        try {
          raw = await response.json()
        } catch {
          raw = null
        }
        const normalized = normalizeApiKeyBalance(raw)
        if (normalized) return { value: { ...normalized, at: Date.now() } }
        fallbackIssue = balanceError('BALANCE_SHAPE', '余额服务返回的数据格式异常')
      }
    }
  } catch (error) {
    fallbackIssue = isTimeoutOrAbort(error)
      ? balanceError('BALANCE_TIMEOUT', '余额服务响应超时')
      : balanceError('BALANCE_UNAVAILABLE', '余额服务暂时不可用')
  }

  // The account path is the primary one; report it only if the fallback also
  // had nothing to contribute. When signed out, NO_API_KEY is the more useful
  // message for a user with neither source.
  if (accountIssue && accountIssue.code === 'SIGNED_OUT' && fallbackIssue) {
    return { error: { ...fallbackIssue, code: fallbackIssue.code === 'NO_API_KEY' ? 'SIGNED_OUT' : fallbackIssue.code } }
  }
  return { error: accountIssue || fallbackIssue || balanceError('BALANCE_UNAVAILABLE', '余额服务暂时不可用') }
}

/**
 * Fetch today's account-wide usage. The Host-only platform session is used
 * only for this GET to the same platform origin and never crosses to the
 * Client. The endpoint returns token buckets for every API key; pricing is
 * computed locally from the published table.
 */
async function readUsage(ctx, signal, holidays) {
  let session
  try {
    session = await ctx.deepseekAccount.getPlatformSession()
  } catch {
    return { error: usageError('USAGE_UNAVAILABLE', '无法读取 DeepSeek 账号会话') }
  }
  if (!session || !session.token || !session.origin) {
    return { error: usageError('SIGNED_OUT', '登录 DeepSeek 账号后可查看全账号今日消耗') }
  }

  const range = beijingDateRange(Date.now())
  let url
  try {
    url = new URL(USAGE_PATH, session.origin)
    url.searchParams.set('start', String(range.startSec))
    url.searchParams.set('end', String(range.endSec))
    url.searchParams.set('tz', String(BEIJING_TZ_OFFSET_SECONDS))
  } catch {
    return { error: usageError('USAGE_UNAVAILABLE', '今日消耗服务地址无效') }
  }

  let response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        ...(session.requestHeaders && typeof session.requestHeaders === 'object' ? session.requestHeaders : {}),
        'x-dsh-auth-token': session.token,
        accept: 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(USAGE_TIMEOUT_MS)]),
    })
  } catch (error) {
    return {
      error: isTimeoutOrAbort(error)
        ? usageError('USAGE_TIMEOUT', '今日消耗服务响应超时')
        : usageError('USAGE_UNAVAILABLE', '无法连接今日消耗服务'),
    }
  }

  if (response.status === 401) {
    return { error: usageError('SESSION_EXPIRED', 'DeepSeek 登录已失效，请在设置中重新登录') }
  }
  if (!response.ok) {
    return { error: usageError('USAGE_HTTP_ERROR', '今日消耗服务暂时不可用（HTTP ' + response.status + '）') }
  }

  let raw
  try {
    raw = await response.json()
  } catch {
    raw = null
  }
  const parsed = summarizeUsagePayload(raw, {
    startSec: range.startSec,
    endSec: range.endSec,
    holidays,
  })
  if (!parsed.ok) {
    if (parsed.code === 'SESSION_EXPIRED') {
      return { error: usageError('SESSION_EXPIRED', 'DeepSeek 登录已失效，请在设置中重新登录') }
    }
    return { error: usageError('USAGE_SHAPE', '今日消耗数据格式异常') }
  }

  return {
    value: {
      date: range.dateKey,
      ...parsed,
      estimated: true,
      source: 'platformUsageEstimate',
      at: Date.now(),
      windowStart: range.startSec,
      windowEnd: range.endSec,
    },
  }
}

/**
 * Cordis entry. `config.holidays` (optional array of YYYY-MM-DD) overrides the
 * built-in 2026 holiday table; `config.cacheMs` tunes the short Host cache.
 */
export function apply(ctx, config = {}) {
  const options = config && typeof config === 'object' ? config : {}
  const holidays = normalizeHolidays(options.holidays)
  const cacheMs = Number.isFinite(Number(options.cacheMs)) && Number(options.cacheMs) >= 0
    ? Number(options.cacheMs)
    : DEFAULT_CACHE_MS
  const calendar = {
    timezone: 'Asia/Shanghai',
    timezoneOffsetSeconds: BEIJING_TZ_OFFSET_SECONDS,
    peakWindows: PEAK_WINDOWS_MIN.map((pair) => [...pair]),
    holidays,
  }
  const controller = new AbortController()
  let cache = null
  let inflight = null
  const lastGood = { balance: null, usage: null }

  ctx.effect(() => () => {
    controller.abort()
    cache = null
    inflight = null
  })

  function accountClientMeta() {
    return {
      version: '0.3.0-rc.2',
      locale: 'zh-CN',
      timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
    }
  }

  async function buildSnapshot() {
    const todayKey = beijingDateRange(Date.now()).dateKey
    const [balanceResult, usageResult] = await Promise.all([
      readBalance(ctx, controller.signal, accountClientMeta()).catch(() => ({
        error: balanceError('BALANCE_UNAVAILABLE', '余额服务暂时不可用'),
      })),
      readUsage(ctx, controller.signal, holidays).catch(() => ({
        error: usageError('USAGE_UNAVAILABLE', '今日消耗服务暂时不可用'),
      })),
    ])

    const issues = []
    let balance = null
    if (balanceResult.value) {
      balance = balanceResult.value
      lastGood.balance = balance
    } else {
      const error = balanceResult.error || balanceError('BALANCE_UNAVAILABLE', '余额服务暂时不可用')
      if (lastGood.balance) {
        balance = lastGood.balance
        issues.push({ ...error, stale: true })
      } else {
        issues.push(error)
      }
    }

    let usage = null
    if (usageResult.value) {
      usage = usageResult.value
      lastGood.usage = usage
    } else {
      const error = usageResult.error || usageError('USAGE_UNAVAILABLE', '今日消耗服务暂时不可用')
      // Never carry yesterday's number into a new Beijing calendar day.
      if (lastGood.usage && lastGood.usage.date === todayKey) {
        usage = lastGood.usage
        issues.push({ ...error, stale: true })
      } else {
        issues.push(error)
      }
    }

    return {
      ok: true,
      fetchedAt: Date.now(),
      stale: issues.some((entry) => entry.stale === true),
      balance,
      usage,
      issues,
      calendar,
    }
  }

  async function getSnapshot(force) {
    const now = Date.now()
    if (!force && cache && now - cache.at < cacheMs) return cache.payload
    if (inflight) return inflight
    inflight = buildSnapshot()
      .then((payload) => {
        cache = { at: Date.now(), payload }
        return payload
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    handler: async (req, res) => {
      const method = String(req.method || 'GET').toUpperCase()
      if (method !== 'GET' && method !== 'POST') {
        writeJson(res, 405, { ok: false, error: 'method not allowed' }, { allow: 'GET, POST' })
        return
      }
      try {
        const payload = await getSnapshot(method === 'POST')
        writeJson(res, 200, payload)
      } catch {
        writeJson(res, 500, { ok: false, error: '标题栏余额服务暂时不可用' })
      }
    },
  }))
}

export default { name, inject, apply }
