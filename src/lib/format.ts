const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"]

const unitOf = (n: number, base = 1024) => Math.min(Math.floor(Math.log(n) / Math.log(base)), UNITS.length - 1)

export const baseOf = (node: { traffic_base?: number }) => (node.traffic_base === 1000 ? 1000 : 1024)

export function bytes(n: number, digits?: number, base = 1024): string {
  if (!n || n < 1) return "0 B"
  const i = unitOf(n, base)
  const v = n / base ** i
  return `${v.toFixed(i === 0 ? 0 : (digits ?? (v >= 100 ? 0 : v >= 10 ? 1 : 2)))} ${UNITS[i]}`
}

export function pair(used: number, total: number, base = 1024): string {
  if (used > 0 && total > 0 && unitOf(used, base) === unitOf(total, base)) {
    const i = unitOf(total, base)
    const f = (n: number) => (n / base ** i).toFixed(i === 0 ? 0 : 1)
    return `${f(used)} / ${f(total)} ${UNITS[i]}`
  }
  return `${bytes(used, undefined, base)} / ${bytes(total, undefined, base)}`
}

export function axisBytes(v: number): string {
  if (!v || v < 0) return "0 B"
  return bytes(v, v / 1024 ** unitOf(v) >= 100 ? 0 : 1).replace(".0 ", " ")
}

export function rate(n: number): string {
  return `${bytes(n, 1)}/s`
}

export function percent(used: number, total: number): number {
  return total > 0 ? (used / total) * 100 : 0
}

export function uptime(seconds: number): string {
  if (!seconds) return "—"
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return d > 0 ? `${d}天 ${h}时` : h > 0 ? `${h}时 ${m}分` : `${m}分`
}

export function daysUntil(date?: string | null): number | null {
  if (!date) return null
  const target = new Date(`${date}T00:00:00`).getTime()
  if (Number.isNaN(target)) return null
  return Math.ceil((target - Date.now()) / 86400000)
}

export const FOREVER = "∞"

const MONEY = new Map<string, Intl.NumberFormat>()

export function money(amount: number, currency: string): string {
  try {
    let format = MONEY.get(currency)
    if (!format) {
      format = new Intl.NumberFormat("zh-CN", { style: "currency", currency, maximumFractionDigits: 2 })
      MONEY.set(currency, format)
    }
    return format.format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`.trim()
  }
}

const NAMED_CYCLES: Record<string, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
  biennial: 24,
  triennial: 36,
}
const CYCLE_WORDS: Record<number, string> = { 1: "月付", 3: "季付", 6: "半年付", 12: "年付" }

export function cycle(billing: string): string {
  if (billing === "once") return "一次性"
  const months = NAMED_CYCLES[billing] ?? Number(/^(\d+)m$/.exec(billing)?.[1])
  if (!months) return billing
  return CYCLE_WORDS[months] ?? (months % 12 ? `${months}个月付` : `${months / 12}年付`)
}

/** Short billing cycle label for compact card badges: 月, 季, 半年, 年, 2年, 一次. */
export function shortCycle(billing: string): string {
  if (billing === "once") return "一次"
  const months = NAMED_CYCLES[billing] ?? Number(/^(\d+)m$/.exec(billing)?.[1])
  if (!months) return billing
  if (months === 1) return "月"
  if (months === 3) return "季"
  if (months === 6) return "半年"
  if (months % 12 === 0) return months === 12 ? "年" : `${months / 12}年`
  return `${months}月`
}

export function monthUsage(node: { month_used?: number; month_rx: number; month_tx: number; traffic_mode: string }): number {
  if (typeof node.month_used === "number") return node.month_used
  switch (node.traffic_mode) {
    case "up":
      return node.month_tx
    case "down":
      return node.month_rx
    case "max":
      return Math.max(node.month_rx, node.month_tx)
    default:
      return node.month_rx + node.month_tx
  }
}

const HHMM = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit" })
const MDHHMM = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
const MMDD = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" })

export function clockFor(hours: number): (ms: number) => string {
  return hours <= 24 ? HHMM.format : MDHHMM.format
}

export function tickClock(ticks: number[], hours: number): (ms: number) => string {
  const midnight = (t: number) => new Date(t).getHours() === 0 && new Date(t).getMinutes() === 0
  return ticks.length > 0 && ticks.every(midnight) ? MMDD.format : clockFor(hours)
}

const WINDOWS = [1, 6, 24, 168, 720, 2160]

export function windows(days: number): { hours: number; label: string }[] {
  const whole = Math.max(1, Math.floor(days)) * 24
  return [...WINDOWS.filter((h) => h * 1.25 <= whole), whole].map((hours) => ({
    hours,
    label: hours < 24 ? `${hours}h` : hours === 8760 ? "1年" : `${hours / 24}d`,
  }))
}

export function osName(name: string): string {
  return name.replace("GNU/Linux ", "").replace(/\s*\([^)]*\)\s*$/, "")
}

export function cpuName(name: string): string {
  return name
    .replace(/\((R|TM|r|tm)\)/g, "")
    .replace(/\s+(CPU|Processor)\b/g, "")
    .replace(/\s+\d+-Core\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080, 20160].map((m) => m * 60_000)
const TICK_MONTHS = [1, 2, 3, 6, 12]

export function timeTicks(from: number, to: number, count = 6): number[] {
  if (to <= from) return [from]
  const step = TICK_STEPS.find((s) => (to - from) / s <= count)
  if (step === undefined) return monthTicks(from, to, count)
  const zone = new Date(from).getTimezoneOffset() * 60_000
  const ticks: number[] = []
  for (let t = Math.ceil((from - zone) / step) * step + zone; t <= to; t += step) {
    const tick = step < 86_400_000 ? t : new Date(t + 43_200_000).setHours(0, 0, 0, 0)
    if (tick <= to) ticks.push(tick)
  }
  return ticks
}

function monthTicks(from: number, to: number, count: number): number[] {
  const start = new Date(from)
  const every = TICK_MONTHS.find((k) => (to - from) / (k * 30 * 86_400_000) <= count) ?? 12
  let month = start.getFullYear() * 12 + start.getMonth()
  if (new Date(start.getFullYear(), start.getMonth(), 1).getTime() < from) month++
  const ticks: number[] = []
  for (month = Math.ceil(month / every) * every; ; month += every) {
    const t = new Date(Math.floor(month / 12), month % 12, 1).getTime()
    if (t > to) return ticks
    ticks.push(t)
  }
}

const LADDER = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10]

export function axisTop(max: number, floor: number, cap: number): number {
  const target = Math.min(cap, Math.max(max, floor)) / 4
  const scale = 10 ** Math.floor(Math.log10(target))
  return Math.min(cap, LADDER.find((m) => m * scale >= target)! * scale * 4)
}

export function quarters(top: number): number[] {
  return [0, 0.25, 0.5, 0.75, 1].map((f) => top * f)
}

export function withGaps<T extends { ts: number }>(rows: T[]): (T | null)[] {
  if (rows.length < 2) return rows
  const gaps = rows.slice(1).map((r, i) => r.ts - rows[i].ts).sort((a, b) => a - b)
  const usual = gaps[(gaps.length - 1) >> 1]
  const out: (T | null)[] = []
  for (let i = 0; i < rows.length; i++) {
    if (i > 0 && rows[i].ts - rows[i - 1].ts > 2.2 * usual) out.push(null)
    out.push(rows[i])
  }
  return out
}

const rung = (i: number) => 1024 ** Math.floor(i / 3) * 10 ** (i % 3)
const FLOOR = 3
export const RATE_FLOOR = rung(FLOOR)

export function rateAxis(low: number, high: number): { domain: [number, number]; ticks: number[] } {
  let bottom = FLOOR
  while (rung(bottom + 1) <= Math.min(low, high)) bottom++
  let top = bottom + 1
  while (rung(top) < high) top++
  const step = Math.ceil((top - bottom) / 5)
  const ticks: number[] = []
  for (let i = top; i >= bottom; i -= step) ticks.unshift(rung(i))
  return { domain: [rung(bottom), rung(top)], ticks }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}

export function despikeWindow(points: { ts: number }[]): number {
  let step = Infinity
  for (let i = 1; i < points.length; i++) step = Math.min(step, points[i].ts - points[i - 1].ts)
  if (!Number.isFinite(step) || step <= 0) return 5
  return Math.min(15, Math.max(3, Math.round(420 / step) | 1))
}

export function despike(values: (number | null)[], window = 7, sigmas = 3): (number | null)[] {
  const half = window >> 1
  return values.map((v, i) => {
    if (v === null) return v
    const near = values.slice(Math.max(0, i - half), i + half + 1).filter((n): n is number => n !== null)
    if (near.length < 3) return v
    const mid = median(near)
    const mad = Math.max(median(near.map((n) => Math.abs(n - mid))), 1)
    return Math.abs(v - mid) > sigmas * 1.4826 * mad ? mid : v
  })
}

export function deployed(node: { cpu_cores: number; mem_total: number; last_seen?: number }): boolean {
  return node.mem_total > 0 || (node.last_seen ?? 0) > 0
}

export function sinceSeen(node: { last_seen: number; last_seen_ago?: number | null }): number {
  if (node.last_seen_ago !== undefined) return node.last_seen_ago ?? 0
  return node.last_seen ? Math.max(0, Date.now() / 1000 - node.last_seen) : 0
}
