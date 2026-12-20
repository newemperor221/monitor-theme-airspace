import { Activity, ArrowDownUp, Gauge, Radar } from "lucide-react"

import { speedHistory, type Node } from "@/lib/api"
import { bytes, deployed, rate } from "@/lib/format"

function Spark({ series }: { series: { rx: number; tx: number }[] }) {
  const top = Math.max(...series.flatMap((s) => [s.rx, s.tx]), 1024)
  const hasTrace = series.length >= 2
  const w = Math.max(series.length - 1, 1)
  const pts = (key: "rx" | "tx") =>
    series.map((s, i) => `${((i / w) * 100).toFixed(1)},${(27 - (s[key] / top) * 23).toFixed(1)}`).join(" ")
  const rxPts = hasTrace ? pts("rx") : ""
  const txPts = hasTrace ? pts("tx") : ""

  return (
    <div className="relative overflow-hidden rounded-md border border-[var(--line)]/65 bg-[var(--surface-2)]/80 px-1.5 py-1">
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="block h-8 w-full overflow-visible" aria-hidden="true">
        {/* Oscilloscope reference graticule */}
        <line x1="0" y1="7" x2="100" y2="7" stroke="var(--cyan)" strokeOpacity="0.12" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        <line x1="0" y1="15" x2="100" y2="15" stroke="var(--cyan)" strokeOpacity="0.18" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        <line x1="0" y1="23" x2="100" y2="23" stroke="var(--cyan)" strokeOpacity="0.12" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        {hasTrace ? (
          <>
            <polygon points={`0,29 ${rxPts} 100,29`} fill="var(--cyan)" fillOpacity="0.16" />
            <polyline
              fill="none"
              stroke="var(--green)"
              strokeWidth="1.25"
              strokeDasharray="2.5 2"
              vectorEffect="non-scaling-stroke"
              points={txPts}
            />
            <polyline
              fill="none"
              stroke="var(--cyan)"
              strokeWidth="1.65"
              vectorEffect="non-scaling-stroke"
              points={rxPts}
            />
          </>
        ) : (
          <line x1="0" y1="22" x2="100" y2="22" stroke="var(--cyan)" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
    </div>
  )
}

export function SummaryRail({
  nodes,
  group,
  stacked,
  onOpen,
}: {
  nodes: Node[]
  group: string | null
  stacked: boolean
  onOpen: (id: number) => void
}) {
  const total = nodes.length
  const onlineLive = nodes.filter((n) => n.online && n.metrics).length
  const standby = nodes.filter((n) => n.online && !n.metrics).length
  const down = nodes.filter((n) => !n.online && deployed(n)).length
  const pending = Math.max(0, total - onlineLive - standby - down)
  const onlineTotal = onlineLive + standby
  const healthPct = total > 0 ? Math.round((onlineTotal / total) * 100) : 100

  const busiest = nodes.reduce<Node | null>(
    (top, n) => (n.online && n.metrics && (!top || n.metrics.cpu > top.metrics!.cpu) ? n : top),
    null,
  )
  const peakCpu = busiest?.metrics?.cpu ?? 0
  const sum = (pick: (n: Node) => number) => nodes.reduce((acc, n) => acc + pick(n), 0)
  const dayRx = sum((n) => n.day_rx)
  const dayTx = sum((n) => n.day_tx)
  const totalRx = sum((n) => n.total_rx)
  const totalTx = sum((n) => n.total_tx)
  const rxShare = dayRx + dayTx > 0 ? (dayRx / (dayRx + dayTx)) * 100 : 50

  const history = speedHistory.get(group) ?? []
  const now = history.at(-1) ?? { rx: 0, tx: 0 }

  return (
    <div className={stacked ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1" : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
      {/* 1. Active Fleet PFD Instrument */}
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Radar className="size-3.5 text-[var(--cyan)]" />
            ACTIVE FLEET
          </span>
          <span className="font-semibold" style={{ color: down > 0 ? "var(--rose)" : "var(--green)" }}>
            {down > 0 ? `${down} ALERT` : "NOMINAL"}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div className="font-mono-tech tnum text-2xl font-bold leading-none">
            {onlineTotal}
            <span className="text-sm font-normal text-[var(--muted)]"> / {total}</span>
          </div>
          <div className="font-mono-tech tnum text-xs font-semibold" style={{ color: down > 0 ? "var(--amber)" : "var(--green)" }}>
            {healthPct}%
          </div>
        </div>

        {/* Multi-Segment EICAS Fleet Health Scale */}
        <div className="space-y-1">
          <div className="relative flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
            {total > 0 && (
              <>
                <div style={{ width: `${(onlineLive / total) * 100}%`, backgroundColor: "var(--green)" }} />
                {standby > 0 && <div style={{ width: `${(standby / total) * 100}%`, backgroundColor: "var(--amber)" }} />}
                {down > 0 && <div style={{ width: `${(down / total) * 100}%`, backgroundColor: "var(--rose)" }} />}
              </>
            )}
            <div className="eicas-ticks pointer-events-none absolute inset-0" />
          </div>
          <div className="font-mono-tech tnum flex items-center justify-between text-[10.5px] text-[var(--muted)]">
            <span>
              在线 {onlineLive}
              {standby > 0 ? ` · 待报 ${standby}` : ""}
            </span>
            <span>
              {down > 0 ? `失联 ${down}` : pending > 0 ? `未接入 ${pending}` : "全数在轨"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Peak Load Instrument */}
      <div
        onClick={() => busiest && onOpen(busiest.id)}
        className={`flex flex-col justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3 ${
          busiest ? "cursor-pointer transition-colors hover:border-[var(--cyan)]" : ""
        }`}
      >
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="size-3.5 text-[var(--amber)]" />
            PEAK LOAD
          </span>
          {busiest?.metrics && <span className="tnum">L {busiest.metrics.load[0].toFixed(2)}</span>}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div
            className="font-mono-tech tnum text-2xl font-bold leading-none"
            style={{ color: peakCpu >= 85 ? "var(--rose)" : peakCpu >= 60 ? "var(--amber)" : "var(--fg)" }}
          >
            {busiest?.metrics ? `${peakCpu.toFixed(1)}%` : "—"}
          </div>
          <div className="truncate text-xs text-[var(--muted)]" title={busiest?.name}>
            {busiest ? busiest.name : "无在线节点"}
          </div>
        </div>

        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{
              width: `${Math.min(100, peakCpu)}%`,
              backgroundColor: peakCpu >= 85 ? "var(--rose)" : peakCpu >= 60 ? "var(--amber)" : "var(--cyan)",
            }}
          />
          <div className="eicas-ticks pointer-events-none absolute inset-0" />
        </div>
      </div>

      {/* 3. Live Throughput Oscilloscope */}
      <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Gauge className="size-3.5 text-[var(--cyan)]" />
            THROUGHPUT
          </span>
          <span className="tnum font-semibold text-[var(--cyan)]">▼ {rate(now.rx)}</span>
        </div>
        <Spark series={history} />
        <div className="font-mono-tech tnum flex items-center justify-between text-[10.5px] text-[var(--muted)]">
          <span className="text-[var(--cyan)]">RX {rate(now.rx)}</span>
          <span className="text-[var(--green)]">TX {rate(now.tx)}</span>
        </div>
      </div>

      {/* 4. Data Volume Instrument */}
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ArrowDownUp className="size-3.5 text-[var(--green)]" />
            DATA VOLUME
          </span>
          <span className="tnum text-[10.5px]">Σ {bytes(totalRx + totalTx)}</span>
        </div>

        <div className="font-mono-tech tnum space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[var(--muted)]">今日</span>
            <span className="font-semibold">
              <span className="text-[var(--green)]">↓</span> {bytes(dayRx)}{" "}
              <span className="text-[var(--muted)]">·</span>{" "}
              <span className="text-[var(--cyan)]">↑</span> {bytes(dayTx)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>累计</span>
            <span>
              ↓ {bytes(totalRx)} · ↑ {bytes(totalTx)}
            </span>
          </div>
        </div>

        {/* Today RX/TX Ratio Micro-Bar */}
        <div className="flex h-1 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div style={{ width: `${rxShare}%`, backgroundColor: "var(--green)" }} />
          <div style={{ width: `${100 - rxShare}%`, backgroundColor: "var(--cyan)" }} />
        </div>
      </div>
    </div>
  )
}
