/**
 * Client half of dsh-plugin-balance-titlebar (hand-written DSH web module).
 *
 * Renders a quiet instrument-style capsule in the Windows title bar through the
 * root-level shell.overlay slot. All account data comes from our same-origin
 * Host route; this file never reads or handles credentials.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-balance-titlebar',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const STATE_URL = '/dsh-plugin-balance-titlebar/state.json'
    const REFRESH_MS = 60_000
    const DAY_MS = 86_400_000
    const BEIJING_OFFSET_MS = 8 * 3_600_000
    const PEAK_WINDOWS_MIN = [[540, 720], [840, 1080]]
    const BOUNDARY_SPECS = [[540, 'peak'], [720, 'valley'], [840, 'peak'], [1080, 'valley']]
    const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
    // Keep in sync with lib/domain.js. Once state.json arrives, the Host's
    // calendar (including an optional config override) takes precedence.
    const DEFAULT_HOLIDAYS = [
      '2026-01-01', '2026-01-02', '2026-01-03',
      '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
      '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
      '2026-04-04', '2026-04-05', '2026-04-06',
      '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
      '2026-06-19', '2026-06-20', '2026-06-21',
      '2026-09-25', '2026-09-26', '2026-09-27',
      '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
      '2026-10-05', '2026-10-06', '2026-10-07',
    ]

    const CSS = `
.dsbt-root{position:fixed;top:6px;right:146px;z-index:30;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none;font-family:inherit;font-size:12px;line-height:1.4;color:var(--dsw-alias-label-primary);-webkit-app-region:no-drag;user-select:none}
.dsbt-root>*{pointer-events:auto}
.dsbt-pill,.dsbt-card{-webkit-app-region:no-drag}
.dsbt-pill{appearance:none;box-sizing:border-box;display:inline-flex;align-items:center;height:28px;margin:0;padding:0 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;line-height:1;white-space:nowrap;cursor:pointer;box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-state-idle-primary) 16%,transparent);transition:border-color .16s ease,background-color .16s ease}
.dsbt-pill:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.dsbt-pill[aria-expanded=true]{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
.dsbt-pill:focus-visible,.dsbt-refresh:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsbt-item{display:inline-flex;align-items:baseline;gap:5px}
.dsbt-label{font-size:11px;font-weight:500;letter-spacing:.02em;color:var(--dsw-alias-label-secondary)}
.dsbt-value{font-size:12.5px;font-weight:650;letter-spacing:.005em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}
.dsbt-pill[data-stale=true] .dsbt-value{opacity:.72}
.dsbt-sep{flex:none;width:1px;height:12px;margin:0 9px;background:var(--dsw-alias-border-l2);opacity:.7}
.dsbt-period{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:650;line-height:1}
.dsbt-period.is-peak{color:var(--dsw-alias-state-warn-primary)}
.dsbt-period.is-valley{color:var(--dsw-alias-state-success-primary)}
.dsbt-dot{flex:none;width:7px;height:7px;border-radius:50%;background:currentColor;box-shadow:0 0 0 2px color-mix(in srgb,currentColor 16%,transparent)}
.dsbt-stale-badge{display:inline-flex;align-items:center;height:17px;margin-left:6px;padding:0 4px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 38%,transparent);border-radius:4px;color:var(--dsw-alias-state-warn-primary);font-size:10px;font-weight:600;line-height:1;letter-spacing:.01em;white-space:nowrap}
.dsbt-chevron{flex:none;display:block;width:8px;height:5px;margin-left:7px;color:var(--dsw-alias-label-secondary);transition:transform .16s ease}
.dsbt-chevron.is-open{transform:rotate(180deg)}
.dsbt-card{box-sizing:border-box;width:376px;max-width:calc(100vw - 160px);margin:0;padding:15px 16px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:0 14px 36px color-mix(in srgb,var(--dsw-alias-state-idle-primary) 22%,transparent);cursor:default;user-select:text}
.dsbt-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px}
.dsbt-brand{display:flex;align-items:center;gap:7px;min-width:0;font-size:13px;font-weight:650}
.dsbt-source{font-size:10px;font-weight:500;line-height:1.5;padding:0 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsbt-refresh{appearance:none;display:inline-flex;align-items:center;gap:4px;height:26px;margin:0;padding:0 7px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1;cursor:pointer;white-space:nowrap}
.dsbt-refresh:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1)}
.dsbt-refresh:disabled{opacity:.62;cursor:default}
.dsbt-refresh svg{display:block;width:13px;height:13px}
.dsbt-spin{animation:dsbt-rotate .8s linear infinite}
@keyframes dsbt-rotate{to{transform:rotate(360deg)}}
.dsbt-metrics{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0}
.dsbt-metric{min-width:0}
.dsbt-metric+.dsbt-metric{padding-left:15px;border-left:1px solid var(--dsw-alias-border-l1)}
.dsbt-kicker{margin-bottom:1px;font-size:11px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsbt-hero{margin:0;font-size:24px;line-height:1.28;font-weight:650;letter-spacing:-.025em;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--dsw-alias-label-primary)}
.dsbt-placeholder{opacity:.52}
.dsbt-sub{min-height:16px;margin-top:4px;font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.dsbt-mix{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:11px;padding-top:9px;border-top:1px solid var(--dsw-alias-border-l1);font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsbt-mix-item{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap}
.dsbt-mix-num{color:var(--dsw-alias-label-primary);font-weight:550}
.dsbt-note{margin-top:6px;font-size:10px;line-height:1.5;color:var(--dsw-alias-label-secondary);opacity:.88}
.dsbt-warning{margin-top:6px;font-size:10.5px;line-height:1.5;color:var(--dsw-alias-state-warn-primary)}
.dsbt-block{margin-top:12px;padding-top:11px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsbt-period-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.dsbt-period-state{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:650;line-height:1.3}
.dsbt-period-state.is-peak{color:var(--dsw-alias-state-warn-primary)}
.dsbt-period-state.is-valley{color:var(--dsw-alias-state-success-primary)}
.dsbt-next{font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;text-align:right}
.dsbt-scale{position:relative;height:6px;margin:13px 0 5px;border-radius:999px;background:var(--dsw-alias-border-l1)}
.dsbt-scale.is-valley-day{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 22%,var(--dsw-alias-border-l1))}
.dsbt-scale-track{position:absolute;inset:0;border-radius:inherit;overflow:hidden}
.dsbt-scale-peak{position:absolute;top:0;bottom:0;background:var(--dsw-alias-state-warn-primary);opacity:.74}
.dsbt-scale-now{position:absolute;top:-4px;width:2px;height:14px;border-radius:2px;background:var(--dsw-alias-label-primary);transform:translateX(-1px)}
.dsbt-scale-now:after{content:'';position:absolute;left:50%;top:-2px;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-primary);transform:translateX(-50%)}
.dsbt-axis{display:flex;justify-content:space-between;font-size:10px;line-height:1.3;color:var(--dsw-alias-label-secondary);opacity:.82;font-variant-numeric:tabular-nums}
.dsbt-rule{margin-top:8px;font-size:10.5px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.dsbt-issues{margin-top:9px;padding:7px 9px;border-left:2px solid var(--dsw-alias-state-warn-primary);border-radius:0 5px 5px 0;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.55}
.dsbt-issue+.dsbt-issue{margin-top:2px}
.dsbt-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);font-size:10px;line-height:1.5;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsbt-foot-note{opacity:.82;text-align:right}
@media (prefers-reduced-motion:reduce){.dsbt-pill{transition:none}.dsbt-spin{animation:none}}
`

    function pad2(value) {
      return value < 10 ? '0' + value : String(value)
    }

    function beijingParts(atMs) {
      const d = new Date(Number(atMs) + BEIJING_OFFSET_MS)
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

    function beijingMidnightMs(atMs) {
      return Math.floor((Number(atMs) + BEIJING_OFFSET_MS) / DAY_MS) * DAY_MS - BEIJING_OFFSET_MS
    }

    function asHolidaySet(value) {
      if (value instanceof Set) return value
      if (Array.isArray(value)) return new Set(value.map(String))
      return new Set(DEFAULT_HOLIDAYS)
    }

    function isPeakAt(atMs, holidays) {
      const hs = asHolidaySet(holidays)
      const parts = beijingParts(atMs)
      if (parts.weekday === 0 || parts.weekday === 6) return false
      if (hs.has(parts.dateKey)) return false
      for (const [from, to] of PEAK_WINDOWS_MIN) {
        if (parts.minutes >= from && parts.minutes < to) return true
      }
      return false
    }

    function nextBoundary(atMs, holidays) {
      const hs = asHolidaySet(holidays)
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

    function formatClockTime(parts) {
      return pad2(parts.hour) + ':' + pad2(parts.minute)
    }

    function formatNextSwitch(next) {
      if (!next) return '暂无切换'
      const parts = beijingParts(next.at)
      const day = next.dayOffset === 0 ? '今天' : next.dayOffset === 1 ? '明天' : WEEKDAY_NAMES[parts.weekday]
      return day + ' ' + formatClockTime(parts) + ' 转' + (next.to === 'peak' ? '峰期' : '谷期')
    }

    function formatCountdown(ms) {
      const totalSeconds = Math.max(0, Math.ceil(Number(ms) / 1000))
      if (totalSeconds >= 3600) {
        // Round up to the minute so the final partial minute is not dropped.
        const totalMinutes = Math.ceil(totalSeconds / 60)
        const hours = Math.floor(totalMinutes / 60)
        const minutes = totalMinutes % 60
        return hours + '小时' + (minutes > 0 ? minutes + '分钟' : '') + '后'
      }
      if (totalSeconds >= 60) return Math.ceil(totalSeconds / 60) + '分钟后'
      return totalSeconds + '秒后'
    }

    function periodSnapshot(atMs, holidays) {
      const hs = asHolidaySet(holidays)
      const parts = beijingParts(atMs)
      const peak = isPeakAt(atMs, hs)
      const weekend = parts.weekday === 0 || parts.weekday === 6
      const holiday = hs.has(parts.dateKey)
      const next = nextBoundary(atMs, hs)
      return {
        peak,
        label: peak ? '峰期' : '谷期',
        period: peak ? 'peak' : 'valley',
        next,
        nextText: formatNextSwitch(next),
        countdown: next ? formatCountdown(next.at - atMs) : '',
        valleyDay: weekend || holiday,
        weekend,
        holiday,
        minutes: parts.minutes,
        parts,
      }
    }

    function currencySymbol(currency) {
      return currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'JPY' ? '¥' : '¥'
    }

    function fmtMoney(value, currency = 'CNY') {
      if (value === null || value === undefined || value === '') return '--'
      const n = Number(value)
      if (!Number.isFinite(n)) return '--'
      const formatted = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      return currencySymbol(currency) + formatted
    }

    function fmtSpend(value, currency = 'CNY') {
      if (value === null || value === undefined || value === '') return '--'
      const n = Number(value)
      if (!Number.isFinite(n)) return '--'
      const v = Math.max(0, n)
      let body
      if (v === 0) body = '0.00'
      else if (v < 0.01) body = v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
      else if (v < 1) body = v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
      else body = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      return currencySymbol(currency) + body
    }

    function fmtCompact(value, digits = 2) {
      if (value === null || value === undefined || value === '') return '--'
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0) return '--'
      const trim = (s) => s.replace(/\.0+$|(\.\d*?)0+$/, '$1')
      if (n >= 1e9) return trim((n / 1e9).toFixed(digits)) + 'B'
      if (n >= 1e6) return trim((n / 1e6).toFixed(digits)) + 'M'
      if (n >= 1e3) return trim((n / 1e3).toFixed(digits)) + 'K'
      return String(Math.round(n))
    }

    function fmtCount(value) {
      if (value === null || value === undefined || value === '') return '--'
      const n = Number(value)
      if (!Number.isFinite(n)) return '--'
      return Math.round(n).toLocaleString('en-US')
    }

    function fmtUpdated(atMs, nowMs) {
      const d = new Date(Number(atMs))
      if (!Number.isFinite(d.getTime())) return '--'
      const now = new Date(Number(nowMs))
      const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
      const hhmmss = pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
      return sameDay ? hhmmss : pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + hhmmss
    }

    function RefreshIcon(props) {
      return h('svg', {
        viewBox: '0 0 20 20',
        width: 13,
        height: 13,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        className: props.spinning ? 'dsbt-spin' : undefined,
      },
      h('path', { d: 'M15.7 7.2A6.4 6.4 0 0 0 4.1 7.1' }),
      h('path', { d: 'M4.2 3.8v3.7h3.7' }),
      h('path', { d: 'M4.3 12.8a6.4 6.4 0 0 0 11.6-.1' }),
      h('path', { d: 'M15.8 16.2v-3.7h-3.7' }))
    }

    function ChevronIcon(props) {
      return h('svg', {
        viewBox: '0 0 10 6',
        width: 8,
        height: 5,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        className: 'dsbt-chevron' + (props.open ? ' is-open' : ''),
      }, h('path', { d: 'M1.3 1.3 5 5l3.7-3.7' }))
    }

    function PeriodScale(props) {
      const period = props.period
      const leftPct = Math.max(0, Math.min(100, (period.minutes / 1440) * 100))
      const bands = []
      if (!period.valleyDay) {
        PEAK_WINDOWS_MIN.forEach(([from, to], index) => {
          bands.push(h('span', {
            key: 'peak-band-' + index,
            className: 'dsbt-scale-peak',
            style: {
              left: ((from / 1440) * 100) + '%',
              width: (((to - from) / 1440) * 100) + '%',
            },
          }))
        })
      }
      return h(React.Fragment, null,
        h('div', {
          className: 'dsbt-scale' + (period.valleyDay ? ' is-valley-day' : ''),
          'aria-hidden': true,
        },
        h('div', { className: 'dsbt-scale-track' }, bands),
        h('span', { className: 'dsbt-scale-now', style: { left: leftPct + '%' } })),
        h('div', { className: 'dsbt-axis', 'aria-hidden': true },
          h('span', null, '00:00'),
          h('span', null, '12:00'),
          h('span', null, '24:00')))
    }

    function Issues(props) {
      if (!props.messages || props.messages.length === 0) return null
      return h('div', { className: 'dsbt-issues', role: 'status' },
        props.messages.map((message, index) => h('div', { key: 'issue-' + index, className: 'dsbt-issue' }, message)))
    }

    function BalanceCard(props) {
      const data = props.data
      const snap = props.snap
      const period = props.period
      const nowMs = props.nowMs
      const refreshing = props.refreshing
      const loading = Boolean(snap.loading && !data)
      const balance = data && data.balance ? data.balance : null
      const usage = data && data.usage ? data.usage : null
      const currency = balance && balance.currency ? balance.currency : 'CNY'
      const issues = []
      if (snap.error) issues.push('刷新失败，' + (data ? '当前显示上次数据：' : '') + snap.error)
      if (data && Array.isArray(data.issues)) {
        for (const entry of data.issues) {
          if (!entry || typeof entry !== 'object') continue
          const prefix = entry.scope === 'usage' ? '今日消耗：' : entry.scope === 'balance' ? '余额：' : ''
          issues.push(prefix + String(entry.message || '数据暂时不可用') + (entry.stale ? '（显示上次数据）' : ''))
        }
      }
      const successTimes = []
      if (balance && Number.isFinite(Number(balance.at))) successTimes.push(Number(balance.at))
      if (usage && Number.isFinite(Number(usage.at))) successTimes.push(Number(usage.at))
      const dataAt = successTimes.length > 0 ? Math.min(...successTimes) : (data ? data.fetchedAt : null)

      const balanceKicker = balance && balance.source === 'apiKey' ? '现余额 · API Key' : '现余额'
      const balanceHero = balance ? fmtMoney(balance.total, currency) : '--'
      let balanceSub
      if (balance) {
        const top = fmtMoney(balance.toppedUp, currency)
        const gift = fmtMoney(balance.granted, currency)
        balanceSub = '充值 ' + top + ' · 赠送 ' + gift + (balance.available === false ? ' · 不可用' : '')
      } else {
        balanceSub = loading ? '正在读取…' : '暂不可用'
      }

      const spendPrefix = usage ? (usage.partial ? '≥ ' : '≈ ') : ''
      const spendHero = usage ? spendPrefix + fmtSpend(usage.amount, 'CNY') : '--'
      const spendSub = usage
        ? fmtCount(usage.requests) + ' 次请求 · ' + fmtCompact(usage.tokens) + ' tokens'
        : (loading ? '正在读取…' : '暂不可用')

      const metrics = h('div', { className: 'dsbt-metrics' },
        h('div', { className: 'dsbt-metric' },
          h('div', { className: 'dsbt-kicker' }, balanceKicker),
          h('div', { className: 'dsbt-hero' + (balance ? '' : ' dsbt-placeholder') }, balanceHero),
          h('div', { className: 'dsbt-sub', title: balanceSub }, balanceSub)),
        h('div', { className: 'dsbt-metric' },
          h('div', { className: 'dsbt-kicker' }, '今日消耗'),
          h('div', { className: 'dsbt-hero' + (usage ? '' : ' dsbt-placeholder') }, spendHero),
          h('div', { className: 'dsbt-sub', title: spendSub }, spendSub)))

      const mix = usage
        ? h('div', { className: 'dsbt-mix', 'aria-label': '今日 token 构成' },
          h('span', { className: 'dsbt-mix-item' }, h('span', null, '缓存命中'), h('span', { className: 'dsbt-mix-num' }, fmtCompact(usage.cacheHitTokens))),
          h('span', { className: 'dsbt-mix-item' }, h('span', null, '缓存未命中'), h('span', { className: 'dsbt-mix-num' }, fmtCompact(usage.cacheMissTokens))),
          h('span', { className: 'dsbt-mix-item' }, h('span', null, '输出'), h('span', { className: 'dsbt-mix-num' }, fmtCompact(usage.outputTokens))))
        : null

      const note = usage
        ? h('div', { className: 'dsbt-note' }, '按 DeepSeek 官方全账号用量与人民币价目表估算，实际以平台账单为准。')
        : null
      const warning = usage && usage.partial && Array.isArray(usage.unknownModels) && usage.unknownModels.length > 0
        ? h('div', { className: 'dsbt-warning' }, '部分模型（' + usage.unknownModels.join('、') + '）未配置价格，金额仅为已定价模型小计。')
        : null

      let ruleExtra = ''
      if (period.holiday) ruleExtra = ' 今天为法定节假日，全天谷期。'
      else if (period.weekend) ruleExtra = ' 今天为周末，全天谷期。'
      const periodBlock = h('div', { className: 'dsbt-block' },
        h('div', { className: 'dsbt-period-head' },
          h('span', { className: 'dsbt-period-state is-' + period.period },
            h('span', { className: 'dsbt-dot', 'aria-hidden': true }),
            h('span', null, period.label)),
          h('span', { className: 'dsbt-next' }, period.next ? period.nextText + ' · ' + period.countdown : '暂无切换')),
        h(PeriodScale, { period }),
        h('div', { className: 'dsbt-rule' }, '工作日 09:00–12:00、14:00–18:00 为峰期；其余时段、周末及法定节假日全天为谷期。' + ruleExtra))

      const refreshDisabled = refreshing || loading || Boolean(snap.loading && !data)
      return h('div', {
        id: 'dsbt-detail-card',
        className: 'dsbt-card',
        role: 'dialog',
        'aria-label': 'DeepSeek 余额与今日消耗明细',
      },
      h('div', { className: 'dsbt-head' },
        h('div', { className: 'dsbt-brand' },
          h('span', null, 'DeepSeek 账户'),
          balance && balance.source === 'apiKey' ? h('span', { className: 'dsbt-source', title: '官方账号余额不可用，当前使用 API Key 查询余额' }, 'API Key 余额') : null),
        h('button', {
          type: 'button',
          className: 'dsbt-refresh',
          disabled: refreshDisabled,
          'aria-label': refreshing ? '正在刷新余额与今日消耗' : '刷新余额与今日消耗',
          title: '刷新余额与今日消耗',
          onClick: function (event) { event.stopPropagation(); props.onRefresh() },
        },
        h(RefreshIcon, { spinning: refreshing }),
        h('span', null, refreshing ? '刷新中' : '刷新'))),
      metrics,
      mix,
      note,
      warning,
      periodBlock,
      h(Issues, { messages: issues }),
      h('div', { className: 'dsbt-foot' },
        h('span', null, data ? (data.stale ? '上次成功 ' : '更新于 ') + fmtUpdated(dataAt, nowMs) : (loading ? '正在读取账户数据…' : '尚未取得数据')),
        h('span', { className: 'dsbt-foot-note' }, data && data.stale ? '部分数据已过期' : '余额与用量仅在本机处理')))
    }

    function BalanceTitlebar() {
      const [nowMs, setNowMs] = React.useState(function () { return Date.now() })
      const [snap, setSnap] = React.useState({ data: null, loading: true, error: null })
      const [open, setOpen] = React.useState(false)
      const [refreshing, setRefreshing] = React.useState(false)
      const rootRef = React.useRef(null)
      const pullRef = React.useRef(null)

      React.useEffect(function () {
        setNowMs(Date.now())
        const timer = setInterval(function () { setNowMs(Date.now()) }, 1000)
        return function () { clearInterval(timer) }
      }, [])

      React.useEffect(function () {
        let disposed = false
        let busy = false

        async function pull(force) {
          if (busy) return
          busy = true
          if (force && !disposed) setRefreshing(true)
          try {
            const response = await fetch(STATE_URL, {
              method: force ? 'POST' : 'GET',
              cache: 'no-store',
              headers: { accept: 'application/json' },
            })
            let payload = null
            try { payload = await response.json() } catch (error) { payload = null }
            if (disposed) return
            if (response.ok && payload && payload.ok === true) {
              setSnap({ data: payload, loading: false, error: null })
            } else {
              const detail = payload && typeof payload.error === 'string' ? payload.error : '标题栏余额服务暂时不可用'
              setSnap(function (previous) {
                return previous.data
                  ? { data: previous.data, loading: false, error: detail }
                  : { data: null, loading: false, error: detail }
              })
            }
          } catch (error) {
            if (disposed) return
            const detail = '无法读取标题栏数据，请点击刷新重试'
            setSnap(function (previous) {
              return previous.data
                ? { data: previous.data, loading: false, error: detail }
                : { data: null, loading: false, error: detail }
            })
          } finally {
            busy = false
            if (!disposed && force) setRefreshing(false)
          }
        }

        pullRef.current = pull
        pull(false)
        const timer = setInterval(function () {
          if (!busy && typeof document !== 'undefined' && document.visibilityState !== 'hidden') pull(false)
        }, REFRESH_MS)
        const onVisibility = function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !busy) {
            setNowMs(Date.now())
            pull(false)
          }
        }
        document.addEventListener('visibilitychange', onVisibility)
        return function () {
          disposed = true
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
          if (pullRef.current === pull) pullRef.current = null
        }
      }, [])

      React.useEffect(function () {
        if (!open) return undefined
        const onPointerDown = function (event) {
          const root = rootRef.current
          if (root && !root.contains(event.target)) setOpen(false)
        }
        const onKeyDown = function (event) {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return function () {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])

      const data = snap.data
      const calendar = data && data.calendar && typeof data.calendar === 'object' ? data.calendar : null
      const holidays = React.useMemo(function () {
        return calendar && Array.isArray(calendar.holidays) ? new Set(calendar.holidays) : new Set(DEFAULT_HOLIDAYS)
      }, [calendar])
      const period = periodSnapshot(nowMs, holidays)
      const balance = data && data.balance ? data.balance : null
      const usage = data && data.usage ? data.usage : null
      const stale = Boolean(snap.error || (data && data.stale))
      const balanceText = balance ? fmtMoney(balance.total, balance.currency) : '--'
      const usageText = usage ? (usage.partial ? '≥ ' : '≈ ') + fmtSpend(usage.amount, 'CNY') : '--'

      let periodNote = ''
      if (period.holiday) periodNote = '今天是法定节假日，全天谷期'
      else if (period.weekend) periodNote = '今天是周末，全天谷期'
      else periodNote = period.peak ? '当前是工作日高峰时段' : '当前是工作日空闲时段'
      const tooltipLines = [
        'DeepSeek 账户概览 · 点击查看明细',
        '当前' + period.label + '：' + periodNote,
        period.next ? '下次切换：' + period.nextText + '（' + period.countdown + '）' : '暂无下次切换',
        '工作日 09:00–12:00、14:00–18:00 为峰期；周末及法定节假日全天谷期。',
      ]
      if (stale || (data && Array.isArray(data.issues) && data.issues.length > 0)) {
        tooltipLines.push(stale ? '当前显示上次成功数据，可能已过期；请点击查看原因。' : '部分数据暂不可用，请点击查看详情。')
      }
      const tooltip = tooltipLines.join('\n')
      const aria = 'DeepSeek 账户：现余额 ' + balanceText + '，今日消耗 ' + usageText + '，当前' + period.label + '。点击查看明细。'

      function manualRefresh() {
        if (pullRef.current) pullRef.current(true)
      }

      const pill = h('button', {
        type: 'button',
        className: 'dsbt-pill',
        title: tooltip,
        'aria-label': aria,
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-controls': open ? 'dsbt-detail-card' : undefined,
        'data-stale': stale ? 'true' : 'false',
        onClick: function () { setOpen(function (value) { return !value }) },
      },
      h('span', { className: 'dsbt-item' },
        h('span', { className: 'dsbt-label' }, '余额'),
        h('span', { className: 'dsbt-value' }, balanceText)),
      h('span', { className: 'dsbt-sep', 'aria-hidden': true }),
      h('span', { className: 'dsbt-item' },
        h('span', { className: 'dsbt-label' }, '今日消耗'),
        h('span', { className: 'dsbt-value' }, usageText)),
      stale ? h('span', { className: 'dsbt-stale-badge', title: '部分数据刷新失败，当前显示上次成功数据' }, '部分过期') : null,
      h('span', { className: 'dsbt-sep', 'aria-hidden': true }),
      h('span', { className: 'dsbt-period is-' + period.period },
        h('span', { className: 'dsbt-dot', 'aria-hidden': true }),
        h('span', null, period.label)),
      h(ChevronIcon, { open }))

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'dsbt-root', ref: rootRef },
          pill,
          open ? h(BalanceCard, {
            data,
            snap,
            period,
            nowMs,
            refreshing,
            onRefresh: manualRefresh,
          }) : null))
    }

    /** The plugin is for the Windows in-frame caption row only. */
    function TitlebarGate() {
      if (typeof document === 'undefined') return null
      return document.documentElement.hasAttribute('data-windows-titlebar') ? h(BalanceTitlebar) : null
    }

    function apply(ctx) {
      ctx.slots.inject('shell.overlay', function () {
        return ctx.slots.register({
          name: 'shell.overlay',
          id: 'deepseek-balance-titlebar',
          order: 40,
          label: 'DeepSeek 余额与峰谷',
        }, TitlebarGate)
      })
    }

    return {
      inject: ['slots'],
      apply,
      __test: {
        beijingParts,
        beijingMidnightMs,
        isPeakAt,
        nextBoundary,
        periodSnapshot,
        formatNextSwitch,
        formatCountdown,
        fmtMoney,
        fmtSpend,
        fmtCompact,
        fmtCount,
        fmtUpdated,
        DEFAULT_HOLIDAYS,
      },
    }
  },
})
