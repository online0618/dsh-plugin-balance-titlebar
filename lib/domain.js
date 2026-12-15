/**
 * Pure pricing, calendar, and response-normalization helpers for
 * dsh-plugin-balance-titlebar. No I/O in this module, so the math is testable
 * without starting DSH.
 */

export const DAY_MS = 86_400_000
export const BEIJING_OFFSET_MS = 8 * 3_600_000
export const BEIJING_TZ_OFFSET_SECONDS = 28_800

/** Peak windows in Beijing minutes-of-day. Everything else is valley. */
export const PEAK_WINDOWS_MIN = Object.freeze([
  Object.freeze([540, 720]), // 09:00–12:00
  Object.freeze([840, 1080]), // 14:00–18:00
])

/**
 * 2026 Chinese statutory holidays (Beijing calendar dates), from the State
 * Council office's 2026 holiday arrangement. Weekends and these dates are
 * valley all day. Keep in sync with DEFAULT_HOLIDAYS in lib/client.js; the
 * Host also sends this list (or a config override) to the Client in state.json.
 */
export const DEFAULT_HOLIDAYS = Object.freeze([
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
  '2026-10-05', '2026-10-06', '2026-10-07',
])

/**
 * CNY per million tokens: [valley/off-peak, peak].
 * Source: DeepSeek official Models & Pricing (read 2026-12-15):
 * https://api-docs.deepseek.com/zh-cn/quick_start/pricing/
 */
export const PRICE_TABLE = Object.freeze({
  flash: Object.freeze({
    hit: Object.freeze([0.02, 0.04]),
    miss: Object.freeze([1, 2]),
    out: Object.freeze([4, 8]),
  }),
  pro: Object.freeze({
    hit: Object.freeze([0.15, 0.3]),
    miss: Object.freeze([4.5, 9]),
    out: Object.freeze([13.5, 27]),
  }),
})

const FLASH_ALIASES = new Set([
  'deepseek-chat',
  'deepseek-reasoner',
  'deepseek-v3',
  'deepseek-v3.2',
])

const BOUNDARY_SPECS = Object.freeze([
  Object.freeze([540, 'peak']),
  Object.freeze([720, 'valley']),
  Object.freeze([840, 'peak']),
  Object.freeze([1080, 'valley']),
])

function pad2(value) {
  return value < 10 ? '0' + value : String(value)
}

export function normalizeHolidays(input) {
  if (input === undefined || input === null) return [...DEFAULT_HOLIDAYS]
  let values
  if (input instanceof Set) values = [...input]
  else if (Array.isArray(input)) values = input
  else if (typeof input === 'object') values = Object.keys(input).filter((key) => Boolean(input[key]))
  else return [...DEFAULT_HOLIDAYS]
  return [...new Set(values.map(String).filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort()
}

export function roundAmount(value, digits = 6) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  const scale = 10 ** digits
  return Math.round((numeric + Number.EPSILON) * scale) / scale
}

export function roundWallet(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  return Math.round((numeric + Number.EPSILON) * 1e8) / 1e8
}

/** Convert an epoch-millisecond instant to Beijing wall-clock fields. */
export function beijingParts(atMs) {
  const ms = Number(atMs)
  const d = new Date(ms + BEIJING_OFFSET_MS)
  const year = d.getUTCFullYear()
  const month = d.getUTCMonth() + 1
  const day = d.getUTCDate()
  const hour = d.getUTCHours()
  const minute = d.getUTCMinutes()
  return {
    year,
    month,
    day,
    weekday: d.getUTCDay(),
    hour,
    minute,
    minutes: hour * 60 + minute,
    dateKey: year + '-' + pad2(month) + '-' + pad2(day),
  }
}

export function beijingMidnightMs(atMs) {
  return Math.floor((Number(atMs) + BEIJING_OFFSET_MS) / DAY_MS) * DAY_MS - BEIJING_OFFSET_MS
}

/** The Beijing natural-day window containing atMs, as epoch seconds for the usage API. */
export function beijingDateRange(atMs) {
  const startMs = beijingMidnightMs(atMs)
  const startSec = Math.floor(startMs / 1000)
  return {
    dateKey: beijingParts(atMs).dateKey,
    startSec,
    endSec: startSec + 86_400,
    tzOffsetSec: BEIJING_TZ_OFFSET_SECONDS,
  }
}

/** Whether atMs is a peak-priced moment under the official Beijing-time rules. */
export function isPeakAt(atMs, holidays = DEFAULT_HOLIDAYS) {
  const parts = beijingParts(atMs)
  if (parts.weekday === 0 || parts.weekday === 6) return false
  const hs = holidays instanceof Set ? holidays : new Set(holidays || DEFAULT_HOLIDAYS)
  if (hs.has(parts.dateKey)) return false
  for (const [from, to] of PEAK_WINDOWS_MIN) {
    if (parts.minutes >= from && parts.minutes < to) return true
  }
  return false
}

/**
 * Next peak/valley boundary strictly after atMs. Valley days (weekends and
 * holidays) are skipped because they have no boundary. Returns null only if a
 * whole year has no working day, which is not a real calendar.
 */
export function nextBoundary(atMs, holidays = DEFAULT_HOLIDAYS) {
  const hs = holidays instanceof Set ? holidays : new Set(holidays || DEFAULT_HOLIDAYS)
  const firstDay = beijingMidnightMs(atMs)
  for (let dayOffset = 0; dayOffset <= 370; dayOffset++) {
    const dayStart = firstDay + dayOffset * DAY_MS
    const day = beijingParts(dayStart)
    if (day.weekday === 0 || day.weekday === 6 || hs.has(day.dateKey)) continue
    for (const [minuteOfDay, to] of BOUNDARY_SPECS) {
      const at = dayStart + minuteOfDay * 60_000
      if (at > atMs) return { at, to, dayOffset }
    }
  }
  return null
}

/**
 * Pick the published price row for a usage model name. Unknown models return
 * null so the caller can report a partial estimate rather than silently invent
 * a price.
 */
export function priceForModel(model) {
  const name = String(model === undefined || model === null ? '' : model).trim().toLowerCase()
  if (name === '') return null
  if (/(^|[-_/])pro($|[-_/])/.test(name) || name.includes('deepseek-v4-pro')) return PRICE_TABLE.pro
  if (name.includes('flash') || FLASH_ALIASES.has(name)) return PRICE_TABLE.flash
  return null
}

function tokenCount(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0
}

/**
 * Fold the official /api/v0/usage/by_api_key/amount response into account-wide
 * counts and an estimated CNY cost. Accepts either the full envelope
 * `{code,data:{biz_code,biz_data}}` or a bare `biz_data` / `series` object for
 * tests. Only buckets inside [startSec, endSec) belong to today's window.
 */
export function summarizeUsagePayload(raw, options = {}) {
  const failure = (code) => ({ ok: false, code })
  if (!raw || typeof raw !== 'object') return failure('USAGE_SHAPE')
  if (raw.code !== undefined && raw.code !== 0) {
    return failure(Number(raw.code) === 40003 ? 'SESSION_EXPIRED' : 'USAGE_BUSINESS_ERROR')
  }
  const envelopeData = raw.data && typeof raw.data === 'object' ? raw.data : null
  if (envelopeData && envelopeData.biz_code !== undefined && Number(envelopeData.biz_code) !== 0) {
    return failure(Number(envelopeData.biz_code) === 40003 ? 'SESSION_EXPIRED' : 'USAGE_BUSINESS_ERROR')
  }
  const biz = envelopeData && envelopeData.biz_data !== undefined
    ? envelopeData.biz_data
    : (raw.biz_data !== undefined ? raw.biz_data : raw)
  if (!biz || typeof biz !== 'object' || !Array.isArray(biz.series)) return failure('USAGE_SHAPE')

  const { startSec, endSec, holidays = DEFAULT_HOLIDAYS } = options
  const byModel = new Map()
  let amount = 0
  let cacheHitTokens = 0
  let cacheMissTokens = 0
  let outputTokens = 0
  let requests = 0
  let bucketCount = 0
  let unknownTokens = 0

  for (const series of biz.series) {
    if (!series || typeof series !== 'object') continue
    const model = typeof series.model === 'string' && series.model !== '' ? series.model : 'unknown'
    const price = priceForModel(model)
    let row = byModel.get(model)
    if (!row) {
      row = {
        model,
        priced: Boolean(price),
        amount: 0,
        requests: 0,
        tokens: 0,
        cacheHitTokens: 0,
        cacheMissTokens: 0,
        outputTokens: 0,
      }
      byModel.set(model, row)
    }
    if (!Array.isArray(series.buckets)) continue
    for (const bucket of series.buckets) {
      if (!bucket || typeof bucket !== 'object') continue
      const time = Number(bucket.time)
      if (!Number.isFinite(time)) continue
      if (startSec !== undefined && time < Number(startSec)) continue
      if (endSec !== undefined && time >= Number(endSec)) continue
      const usage = bucket.usage && typeof bucket.usage === 'object' ? bucket.usage : {}
      const hit = tokenCount(usage.PROMPT_CACHE_HIT_TOKEN)
      const miss = tokenCount(usage.PROMPT_CACHE_MISS_TOKEN)
      const out = tokenCount(usage.RESPONSE_TOKEN)
      const req = tokenCount(usage.REQUEST)
      const tokens = hit + miss + out
      bucketCount++
      cacheHitTokens += hit
      cacheMissTokens += miss
      outputTokens += out
      requests += req
      row.requests += req
      row.tokens += tokens
      row.cacheHitTokens += hit
      row.cacheMissTokens += miss
      row.outputTokens += out
      if (price) {
        const tier = isPeakAt(time * 1000, holidays) ? 1 : 0
        const cost = (hit * price.hit[tier] + miss * price.miss[tier] + out * price.out[tier]) / 1_000_000
        amount += cost
        row.amount += cost
      } else {
        unknownTokens += tokens
      }
    }
  }

  const unknownModels = [...byModel.values()]
    .filter((row) => !row.priced && row.tokens > 0)
    .map((row) => row.model)
  const models = [...byModel.values()]
    .map((row) => ({
      ...row,
      amount: row.priced ? roundAmount(row.amount) : null,
    }))
    .sort((a, b) => b.tokens - a.tokens || a.model.localeCompare(b.model))

  return {
    ok: true,
    amount: roundAmount(amount),
    requests,
    tokens: cacheHitTokens + cacheMissTokens + outputTokens,
    cacheHitTokens,
    cacheMissTokens,
    outputTokens,
    byModel: models,
    partial: unknownTokens > 0,
    unknownModels,
    bucketCount,
    pricedModelCount: models.filter((row) => row.priced).length,
  }
}

function addWallet(byCurrency, wallet, field) {
  if (!wallet || typeof wallet !== 'object') return
  const currency = String(wallet.currency || '').toUpperCase()
  if (!currency) return
  let row = byCurrency.get(currency)
  if (!row) {
    row = { normal: 0, bonus: 0, apiGranted: 0, apiTotal: 0 }
    byCurrency.set(currency, row)
  }
  if (field === 'account-normal') row.normal += tokenCount(wallet.balance)
  else if (field === 'account-bonus') row.bonus += tokenCount(wallet.balance)
  else if (field === 'api') {
    row.apiTotal += tokenCount(wallet.total_balance)
    row.apiGranted += tokenCount(wallet.granted_balance)
    row.normal += tokenCount(wallet.topped_up_balance)
  }
}

function pickCurrency(byCurrency) {
  if (byCurrency.size === 0) return null
  if (byCurrency.has('CNY')) return 'CNY'
  if (byCurrency.has('USD')) return 'USD'
  return byCurrency.keys().next().value
}

/** Normalize the official deepseekAccount.getBalance outcome to a single wallet view. */
export function normalizeAccountBalance(outcome) {
  if (!outcome || outcome.status !== 'ready' || !Array.isArray(outcome.value)) return null
  const map = new Map()
  for (const wallet of outcome.value) addWallet(map, wallet, 'account-normal')
  for (const wallet of Array.isArray(outcome.bonusWallets) ? outcome.bonusWallets : []) {
    addWallet(map, wallet, 'account-bonus')
  }
  const currency = pickCurrency(map)
  if (currency === null) return null
  const row = map.get(currency)
  return {
    currency,
    total: roundWallet(row.normal + row.bonus),
    toppedUp: roundWallet(row.normal),
    granted: roundWallet(row.bonus),
    source: 'account',
    available: true,
  }
}

/** Normalize GET https://api.deepseek.com/user/balance (the API key fallback). */
export function normalizeApiKeyBalance(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.balance_infos)) return null
  const map = new Map()
  for (const wallet of data.balance_infos) addWallet(map, wallet, 'api')
  const currency = pickCurrency(map)
  if (currency === null) return null
  const row = map.get(currency)
  return {
    currency,
    total: roundWallet(row.apiTotal || row.normal + row.bonus),
    toppedUp: roundWallet(row.normal),
    granted: roundWallet(row.apiGranted || row.bonus),
    source: 'apiKey',
    available: Boolean(data.is_available),
  }
}
