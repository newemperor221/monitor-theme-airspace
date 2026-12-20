import { useMemo, useRef, useState } from "react"

import {
  axisBytes,
  despike,
  despikeWindow,
  RATE_FLOOR,
  rate,
  tickClock,
  timeTicks,
  withGaps,
} from "@/lib/format"
import type { HistoryPoint, PingPoint } from "@/lib/api"

export type ResourceSeriesSpec = {
  key: keyof HistoryPoint
  bandHighKey?: keyof HistoryPoint
  label: string
  color: string
  fill?: boolean
  dash?: string
  format: (v: number) => string
}

const W = 720
const H = 180
const PL = 62
const PR = 14
const PT = 12
const PB = 26
const PW = W - PL - PR
const PH = H - PT - PB

export function ResourceChart({
  title,
  subtitle,
  rows,
  hours,
  series,
  domain,
  yTicks,
  yFormatter,
  logScale = false,
}: {
  title: string
  subtitle?: string
  rows: HistoryPoint[]
  hours: number
  series: ResourceSeriesSpec[]
  domain: [number, number]
  yTicks: number[]
  yFormatter: (v: number) => string
  logScale?: boolean
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const gapped = useMemo(() => withGaps(rows), [rows])

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="font-mono-tech text-xs font-semibold uppercase tracking-wider">{title}</div>
        <div className="py-12 text-center text-xs text-[var(--muted)]">这段时间没有历史数据</div>
      </div>
    )
  }

  const t0 = rows[0].ts * 1000
  const t1 = Math.max(t0 + 1000, rows[rows.length - 1].ts * 1000)
  const xOf = (tsSec: number) => PL + ((tsSec * 1000 - t0) / (t1 - t0)) * PW

  const [dMin, dMax] = domain
  const floor = logScale ? Math.max(RATE_FLOOR, dMin) : dMin
  const logMin = logScale ? Math.log10(floor) : 0
  const logMax = logScale ? Math.log10(Math.max(floor * 10, dMax)) : 1

  const yOf = (val: number) => {
    if (logScale) {
      const lv = Math.log10(Math.max(floor, val))
      return PT + PH - ((lv - logMin) / Math.max(0.01, logMax - logMin)) * PH
    }
    const clamped = Math.max(dMin, Math.min(dMax, val))
    return PT + PH - ((clamped - dMin) / Math.max(1e-6, dMax - dMin)) * PH
  }

  const xTicks = timeTicks(t0, t1, 6)
  const fmtX = tickClock(xTicks, hours)

  // Split gapped rows into continuous segments
  const segments: HistoryPoint[][] = []
  let cur: HistoryPoint[] = []
  for (const item of gapped) {
    if (item === null) {
      if (cur.length) segments.push(cur)
      cur = []
    } else {
      cur.push(item)
    }
  }
  if (cur.length) segments.push(cur)

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const relX = ((e.clientX - rect.left) / rect.width) * W
    const clampedX = Math.max(PL, Math.min(W - PR, relX))
    const tsTarget = (t0 + ((clampedX - PL) / PW) * (t1 - t0)) / 1000
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < rows.length; i++) {
      const d = Math.abs(rows[i].ts - tsTarget)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    setHoverIdx(best)
  }

  const hovered = hoverIdx !== null ? rows[hoverIdx] : null
  const hx = hovered ? xOf(hovered.ts) : 0
  const tipRight = hx > W * 0.56

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-mono-tech text-xs font-semibold uppercase tracking-wider">{title}</h4>
        {subtitle && <span className="font-mono-tech tnum text-[11px] text-[var(--muted)]">{subtitle}</span>}
      </div>

      <div className="relative select-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-44 w-full overflow-visible"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal gridlines + Y labels */}
          {yTicks.map((v, i) => {
            const y = yOf(v)
            return (
              <g key={i}>
                <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <text x={PL - 8} y={y + 3.5} textAnchor="end" fill="var(--muted)" fontSize="11" className="font-mono-tech tnum">
                  {yFormatter(v)}
                </text>
              </g>
            )
          })}

          {/* X labels */}
          {xTicks.map((ms, i) => {
            const x = PL + ((ms - t0) / (t1 - t0)) * PW
            return (
              <text key={i} x={x} y={H - 5} textAnchor="middle" fill="var(--muted)" fontSize="11" className="font-mono-tech tnum">
                {fmtX(ms)}
              </text>
            )
          })}

          {/* Series paths */}
          {series.map((s) =>
            segments.map((seg, si) => {
              if (seg.length === 1) {
                const v = Number(seg[0][s.key] ?? 0)
                return <circle key={`${s.key}-${si}`} cx={xOf(seg[0].ts)} cy={yOf(v)} r="2.2" fill={s.color} />
              }
              const linePts = seg.map((p) => `${xOf(p.ts).toFixed(1)},${yOf(Number(p[s.key] ?? 0)).toFixed(1)}`).join(" ")
              const firstX = xOf(seg[0].ts).toFixed(1)
              const lastX = xOf(seg[seg.length - 1].ts).toFixed(1)
              const bandPts = s.bandHighKey
                ? [
                    ...seg.map((p) => `${xOf(p.ts).toFixed(1)},${yOf(Number(p[s.bandHighKey!] ?? p[s.key] ?? 0)).toFixed(1)}`),
                    ...[...seg].reverse().map((p) => `${xOf(p.ts).toFixed(1)},${yOf(Number(p[s.key] ?? 0)).toFixed(1)}`),
                  ].join(" ")
                : null

              return (
                <g key={`${s.key}-${si}`}>
                  {bandPts && (
                    <polygon
                      points={bandPts}
                      fill={s.color}
                      fillOpacity="0.16"
                      stroke={s.color}
                      strokeOpacity="0.35"
                      strokeWidth="0.7"
                      strokeDasharray="2 2"
                    />
                  )}
                  {s.fill && (
                    <polygon
                      points={`${firstX},${(PT + PH).toFixed(1)} ${linePts} ${lastX},${(PT + PH).toFixed(1)}`}
                      fill={s.color}
                      fillOpacity="0.13"
                    />
                  )}
                  <polyline
                    fill="none"
                    stroke={s.color}
                    strokeWidth="1.7"
                    strokeDasharray={s.dash}
                    points={linePts}
                  />
                </g>
              )
            }),
          )}

          {/* Crosshair & Active Dots */}
          {hovered && (
            <g className="pointer-events-none">
              <line x1={hx} y1={PT} x2={hx} y2={PT + PH} stroke="var(--cyan)" strokeOpacity="0.7" strokeDasharray="2 2" />
              {series.map((s) => (
                <circle
                  key={s.key}
                  cx={hx}
                  cy={yOf(Number(hovered[s.key] ?? 0))}
                  r="3.4"
                  fill={s.color}
                  stroke="var(--surface-solid)"
                  strokeWidth="1.5"
                />
              ))}
            </g>
          )}
        </svg>

        {/* Floating Crosshair Tooltip */}
        {hovered && (
          <div
            className="pointer-events-none absolute top-1 z-20 rounded-lg border border-[var(--line-hi)] bg-[var(--surface-solid)]/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur"
            style={tipRight ? { right: `${Math.max(8, ((W - hx) / W) * 100 + 2)}%` } : { left: `${Math.max(8, (hx / W) * 100 + 2)}%` }}
          >
            <div className="font-mono-tech tnum mb-1 text-[11px] text-[var(--muted)]">
              {new Date(hovered.ts * 1000).toLocaleString("zh-CN")}
            </div>
            <div className="space-y-0.5">
              {series.map((s) => {
                const mean = Number(hovered[s.key] ?? 0)
                const peakVal = s.bandHighKey && hovered[s.bandHighKey] !== undefined ? Number(hovered[s.bandHighKey]) : undefined
                return (
                  <div key={s.key} className="font-mono-tech tnum flex items-center gap-1.5 text-[11px]">
                    <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                    <span>
                      {s.label}：<b>{peakVal !== undefined ? `均值 ${s.format(mean)} · 峰值 ${s.format(peakVal)}` : s.format(mean)}</b>
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const PROBE_COLORS = ["var(--cyan)", "var(--green)", "var(--amber)", "var(--violet)", "var(--rose)"]

const LH = 270
const LPB = 28
const LPH = LH - PT - LPB

export function LatencyChart({
  ping,
  probes,
  lossMap,
  hours,
}: {
  ping: PingPoint[]
  probes: Record<string, string>
  lossMap?: Record<string, number>
  hours: number
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [smooth, setSmooth] = useState(false)
  const [hidden, setHidden] = useState<number[]>([])
  const [zoom, setZoom] = useState<[number, number] | null>(null)
  const [dragStart, setDragStart] = useState<number | null>(null)
  const [dragNow, setDragNow] = useState<number | null>(null)
  const [hoverTs, setHoverTs] = useState<number | null>(null)

  const probeSeries = useMemo(() => {
    const ids = [...new Set(ping.map((p) => p.task_id))]
    return ids.map((id, idx) => {
      const pts = ping.filter((p) => p.task_id === id).sort((a, b) => a.ts - b.ts)
      const win = despikeWindow(pts)
      const smLat = despike(pts.map((p) => p.latency), win)
      const smLo = despike(pts.map((p) => p.band?.[0] ?? p.latency), win)
      const smHi = despike(pts.map((p) => p.band?.[1] ?? p.latency), win)
      const merged = pts.map((p, i) => {
        const rawBand = p.band ?? (p.latency === null ? null : ([p.latency, p.latency] as [number, number]))
        const lo = smLo[i]
        const hi = smHi[i]
        const sLat = smLat[i]
        const smBand =
          lo === null || hi === null
            ? null
            : ([Math.min(lo, hi, sLat ?? lo), Math.max(lo, hi, sLat ?? hi)] as [number, number])
        return {
          ts: p.ts,
          raw: p.latency,
          smooth: sLat,
          rawBand,
          smoothBand: smBand,
          loss: p.loss ?? 0,
        }
      })
      const validLats = pts.map((p) => p.latency).filter((v): v is number => v !== null).sort((a, b) => a - b)
      const medLat = validLats.length ? validLats[validLats.length >> 1] : null
      const minLat = validLats.length ? validLats[0] : null
      const maxLat = validLats.length ? validLats[validLats.length - 1] : null
      return {
        id,
        name: probes[id] ?? `探测 ${id}`,
        color: PROBE_COLORS[idx % PROBE_COLORS.length],
        // Exact hub window loss, never averaged from buckets.
        loss: lossMap?.[id] ?? 0,
        medLat,
        minLat,
        maxLat,
        points: merged,
      }
    })
  }, [ping, probes, lossMap])

  const shown = useMemo(() => probeSeries.filter((s) => !hidden.includes(s.id)), [probeSeries, hidden])

  const allTimestamps = useMemo(() => {
    const set = new Set<number>()
    for (const s of shown) for (const p of s.points) set.add(p.ts)
    return [...set].sort((a, b) => a - b)
  }, [shown])

  if (probeSeries.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] py-14 text-center text-xs text-[var(--muted)]">
        这段时间没有网络延迟探测数据
      </div>
    )
  }

  const fullMin = allTimestamps[0] ?? 0
  const fullMax = allTimestamps[allTimestamps.length - 1] ?? fullMin + 60
  const viewMin = zoom ? Math.max(fullMin, zoom[0]) : fullMin
  const viewMax = zoom ? Math.min(fullMax, zoom[1]) : fullMax
  const t0 = viewMin * 1000
  const t1 = Math.max(t0 + 1000, viewMax * 1000)

  const xOf = (tsSec: number) => PL + ((tsSec * 1000 - t0) / (t1 - t0)) * PW

  // Fit Y axis only to visible points within the zoomed span
  const yVals: number[] = []
  for (const s of shown) {
    for (const p of s.points) {
      if (p.ts < viewMin || p.ts > viewMax) continue
      const v = smooth ? p.smooth : p.raw
      if (v !== null) yVals.push(v)
      if (shown.length === 1) {
        const b = smooth ? p.smoothBand : p.rawBand
        if (b) yVals.push(b[0], b[1])
      }
    }
  }
  const yMin = yVals.length ? Math.max(0, Math.floor(Math.min(...yVals) * 0.9)) : 0
  const yMax = yVals.length ? Math.ceil(Math.max(...yVals) * 1.1) + 2 : 100
  const yOf = (ms: number) => PT + LPH - ((ms - yMin) / Math.max(1, yMax - yMin)) * LPH
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMin + (yMax - yMin) * f))
  const xTicks = timeTicks(t0, t1, 6)
  const fmtX = tickClock(xTicks, hours)

  const pointerToTs = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return viewMin
    const relX = ((clientX - rect.left) / rect.width) * W
    const clamped = Math.max(PL, Math.min(W - PR, relX))
    return (t0 + ((clamped - PL) / PW) * (t1 - t0)) / 1000
  }

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const ts = pointerToTs(e.clientX)
    setDragStart(ts)
    setDragNow(ts)
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const ts = pointerToTs(e.clientX)
    if (dragStart !== null) {
      setDragNow(ts)
    }
    const visibleTs = allTimestamps.filter((t) => t >= viewMin && t <= viewMax)
    if (!visibleTs.length) return
    let best = visibleTs[0]
    let bestD = Infinity
    for (const t of visibleTs) {
      const d = Math.abs(t - ts)
      if (d < bestD) {
        bestD = d
        best = t
      }
    }
    setHoverTs(best)
  }

  const finishDrag = () => {
    if (dragStart !== null && dragNow !== null) {
      const a = Math.min(dragStart, dragNow)
      const b = Math.max(dragStart, dragNow)
      if (b - a > (viewMax - viewMin) * 0.04) {
        setZoom([a, b])
      }
    }
    setDragStart(null)
    setDragNow(null)
  }

  const hx = hoverTs !== null ? xOf(hoverTs) : 0
  const tipRight = hx > W * 0.56

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono-tech text-xs font-semibold uppercase tracking-wider">
          网络延迟遥测
          <span className="ml-2 font-normal text-[var(--muted)]">
            {shown.length === 1 ? "单线抖动带（Smokeping）" : "拖拽图表区域可缩放 · 单选线路展开抖动带"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          {zoom && (
            <button
              type="button"
              onClick={() => setZoom(null)}
              className="font-mono-tech cursor-pointer rounded border border-[var(--cyan)]/50 px-2 py-0.5 text-[11px] text-[var(--cyan)] hover:bg-[var(--cyan)]/10"
            >
              重置缩放
            </button>
          )}
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--muted)]">
            <input
              type="checkbox"
              checked={smooth}
              onChange={(e) => setSmooth(e.target.checked)}
              className="accent-[var(--cyan)]"
            />
            <span>削峰</span>
          </label>
        </div>
      </div>

      {/* Instant Carrier Median / Range / Loss Summary Ribbon */}
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {probeSeries.map((s) => {
          const active = !hidden.includes(s.id)
          return (
            <button
              key={`sum-${s.id}`}
              type="button"
              onClick={() => setHidden((prev) => (active ? [...prev, s.id] : prev.filter((id) => id !== s.id)))}
              className={`font-mono-tech tnum flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                active
                  ? "border-[var(--line-hi)] bg-[var(--surface-2)]/80"
                  : "border-[var(--line)]/60 bg-[var(--surface-2)]/30 opacity-55"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="truncate font-semibold">{s.name}</span>
              </div>
              <div className="flex items-baseline gap-2 shrink-0">
                <span className="text-sm font-bold">{s.medLat !== null ? `${Math.round(s.medLat)} ms` : "—"}</span>
                {s.minLat !== null && s.maxLat !== null && (
                  <span className="hidden text-[10.5px] text-[var(--muted)] xl:inline">
                    {Math.round(s.minLat)}–{Math.round(s.maxLat)}
                  </span>
                )}
                {s.loss > 0 && (
                  <span className="text-[11px] font-semibold text-[var(--amber)]">
                    丢 {s.loss < 1 ? "<1" : Math.round(s.loss)}%
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      {shown.length === 0 ? (
        <div className="py-12 text-center text-xs text-[var(--muted)]">没有选中任何探测线路</div>
      ) : (
        <div className="relative select-none">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${LH}`}
            className="block h-64 w-full cursor-crosshair overflow-visible sm:h-72"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDrag}
            onPointerLeave={() => {
              finishDrag()
              setHoverTs(null)
            }}
          >
            {yTicks.map((v, i) => {
              const y = yOf(v)
              return (
                <g key={i}>
                  <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <text x={PL - 8} y={y + 3.5} textAnchor="end" fill="var(--muted)" fontSize="11" className="font-mono-tech tnum">
                    {v} ms
                  </text>
                </g>
              )
            })}

            {xTicks.map((ms, i) => {
              const x = PL + ((ms - t0) / (t1 - t0)) * PW
              return (
                <text key={i} x={x} y={LH - 6} textAnchor="middle" fill="var(--muted)" fontSize="11" className="font-mono-tech tnum">
                  {fmtX(ms)}
                </text>
              )
            })}

            {/* Drag-to-zoom highlight box */}
            {dragStart !== null && dragNow !== null && Math.abs(dragNow - dragStart) > 0 && (
              <rect
                x={xOf(Math.min(dragStart, dragNow))}
                y={PT}
                width={Math.abs(xOf(dragNow) - xOf(dragStart))}
                height={LPH}
                fill="var(--cyan)"
                fillOpacity="0.14"
                stroke="var(--cyan)"
                strokeOpacity="0.6"
                strokeWidth="1"
              />
            )}

            {/* Probe traces */}
            {shown.map((s) => {
              const visPts = s.points.filter((p) => p.ts >= viewMin && p.ts <= viewMax)
              const valid = visPts.filter((p) => (smooth ? p.smooth : p.raw) !== null)
              const linePts = valid
                .map((p) => `${xOf(p.ts).toFixed(1)},${yOf((smooth ? p.smooth : p.raw)!).toFixed(1)}`)
                .join(" ")

              const bandPoly =
                shown.length === 1 && valid.length > 1
                  ? [
                      ...valid.map((p) => {
                        const b = smooth ? p.smoothBand : p.rawBand
                        return `${xOf(p.ts).toFixed(1)},${yOf(b ? b[1] : (smooth ? p.smooth : p.raw)!).toFixed(1)}`
                      }),
                      ...[...valid].reverse().map((p) => {
                        const b = smooth ? p.smoothBand : p.rawBand
                        return `${xOf(p.ts).toFixed(1)},${yOf(b ? b[0] : (smooth ? p.smooth : p.raw)!).toFixed(1)}`
                      }),
                    ].join(" ")
                  : null

              return (
                <g key={s.id}>
                  {bandPoly && <polygon points={bandPoly} fill={s.color} fillOpacity="0.18" />}
                  {valid.length > 1 ? (
                    <polyline fill="none" stroke={s.color} strokeWidth="1.75" points={linePts} />
                  ) : valid.length === 1 ? (
                    <circle cx={xOf(valid[0].ts)} cy={yOf((smooth ? valid[0].smooth : valid[0].raw)!)} r="2.5" fill={s.color} />
                  ) : null}
                </g>
              )
            })}

            {/* Hover crosshair */}
            {hoverTs !== null && (
              <g className="pointer-events-none">
                <line x1={hx} y1={PT} x2={hx} y2={PT + LPH} stroke="var(--cyan)" strokeOpacity="0.7" strokeDasharray="2 2" />
                {shown.map((s) => {
                  const pt = s.points.find((p) => p.ts === hoverTs)
                  const v = pt ? (smooth ? pt.smooth : pt.raw) : null
                  if (v === null) return null
                  return (
                    <circle
                      key={s.id}
                      cx={hx}
                      cy={yOf(v)}
                      r="3.4"
                      fill={s.color}
                      stroke="var(--surface-solid)"
                      strokeWidth="1.5"
                    />
                  )
                })}
              </g>
            )}
          </svg>

          {hoverTs !== null && (
            <div
              className="pointer-events-none absolute top-1 z-20 rounded-lg border border-[var(--line-hi)] bg-[var(--surface-solid)]/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur"
              style={tipRight ? { right: `${Math.max(8, ((W - hx) / W) * 100 + 2)}%` } : { left: `${Math.max(8, (hx / W) * 100 + 2)}%` }}
            >
              <div className="font-mono-tech tnum mb-1 text-[11px] text-[var(--muted)]">
                {new Date(hoverTs * 1000).toLocaleString("zh-CN")}
              </div>
              <div className="space-y-0.5">
                {shown.map((s) => {
                  const pt = s.points.find((p) => p.ts === hoverTs)
                  const v = pt ? (smooth ? pt.smooth : pt.raw) : null
                  return (
                    <div key={s.id} className="font-mono-tech tnum flex items-center gap-1.5 text-[11px]">
                      <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                      <span>
                        {s.name}：
                        {v === null ? (
                          <span className="text-[var(--rose)]">超时</span>
                        ) : (
                          <>
                            <b>{Math.round(v)} ms</b>
                            {pt && pt.loss > 0 ? <span className="text-[var(--amber)]"> · 丢 {pt.loss}%</span> : null}
                          </>
                        )}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Probe Selector Chips + Exact Hub Loss */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 border-t border-[var(--line)]/70 pt-3">
        {probeSeries.map((s) => {
          const active = !hidden.includes(s.id)
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={active}
              onClick={() => setHidden((prev) => (active ? [...prev, s.id] : prev.filter((id) => id !== s.id)))}
              className={`font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                active
                  ? "border-[var(--line-hi)] bg-[var(--surface-2)] font-medium text-[var(--fg)]"
                  : "border-transparent text-[var(--muted)] opacity-60 hover:opacity-90"
              }`}
            >
              <span className="inline-block h-0.5 w-3 rounded-full" style={{ backgroundColor: s.color, opacity: active ? 1 : 0.35 }} />
              <span>{s.name}</span>
              {s.loss > 0 && (
                <span className="tnum text-[11px] text-[var(--amber)]">
                  丢 {s.loss < 1 ? "<1" : Math.round(s.loss)}%
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const formatRateAxisTick = (v: number) => `${axisBytes(v)}/s`
export const formatRateTip = (v: number) => rate(v)
