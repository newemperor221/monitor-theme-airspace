import { Activity, ArrowDownUp, Gauge, Radar } from "lucide-react"

import { speedHistory, type Node } from "@/lib/api"
import { bytes, deployed, rate } from "@/lib/format"

function Spark({ series }: { series: { rx: number; tx: number }[] }) {
  if (series.length < 2) {
    return <div className="h-9 w-full rounded bg-[var(--surface-2)]/70" />
  }
  const top = Math.max(...series.flatMap((s) => [s.rx, s.tx]), 1024)
  const w = series.length - 1
  const pts = (key: "rx" | "tx") =>
    series.map((s, i) => `${((i / w) * 100).toFixed(1)},${(28 - (s[key] / top) * 25).toFixed(1)}`).join(" ")
  const rxPts = pts("rx")
  const txPts = pts("tx")

  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-9 w-full overflow-visible" aria-hidden="true">
      <polygon points={`0,30 ${rxPts} 100,30`} fill="var(--cyan)" fillOpacity="0.14" />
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
    </svg>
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
  const online = nodes.filter((n) => n.online)
  const down = nodes.filter((n) => !n.online && deployed(n)).length
  const pending = nodes.filter((n) => !n.online && !deployed(n)).length
  const busiest = online.reduce<Node | null>(
    (top, n) => (n.metrics && (!top || n.metrics.cpu > top.metrics!.cpu) ? n : top),
    null,
  )
  const sum = (pick: (n: Node) => number) => nodes.reduce((acc, n) => acc + pick(n), 0)
  const history = speedHistory.get(group) ?? []
  const now = history.at(-1) ?? { rx: 0, tx: 0 }

  return (
    <div className={stacked ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1" : "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
      {/* Active Fleet */}
      <div className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Radar className="size-3.5 text-[var(--cyan)]" />
            ACTIVE FLEET
          </span>
          <span className="font-semibold" style={{ color: down > 0 ? "var(--rose)" : "var(--green)" }}>
            {down > 0 ? `${down} ALERT` : "NOMINAL"}
          </span>
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <div className="font-mono-tech tnum text-2xl font-bold">
            {online.length}
            <span className="text-sm font-normal text-[var(--muted)]"> / {nodes.length}</span>
          </div>
          <div className="font-mono-tech text-[11px] text-[var(--muted)]">
            {down > 0 ? `${down} 离线` : "全数在轨"}
            {pending > 0 ? ` · ${pending} 未接入` : ""}
          </div>
        </div>
      </div>

      {/* Peak Node */}
      <div
        onClick={() => busiest && onOpen(busiest.id)}
        className={`flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 ${
          busiest ? "cursor-pointer transition-colors hover:border-[var(--cyan)]" : ""
        }`}
      >
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="size-3.5 text-[var(--amber)]" />
            PEAK LOAD
          </span>
          {busiest?.metrics && (
            <span className="tnum">L {busiest.metrics.load[0].toFixed(2)}</span>
          )}
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <div
            className="font-mono-tech tnum text-2xl font-bold"
            style={{ color: (busiest?.metrics?.cpu ?? 0) >= 85 ? "var(--rose)" : "var(--fg)" }}
          >
            {busiest?.metrics ? `${busiest.metrics.cpu.toFixed(1)}%` : "—"}
          </div>
          <div className="truncate text-xs text-[var(--muted)]" title={busiest?.name}>
            {busiest ? busiest.name : "无在线节点"}
          </div>
        </div>
      </div>

      {/* Throughput Vector */}
      <div className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
        <div className="font-mono-tech flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Gauge className="size-3.5 text-[var(--cyan)]" />
            THROUGHPUT
          </span>
          <span className="tnum font-semibold text-[var(--cyan)]">▼ {rate(now.rx)}</span>
        </div>
        <div className="my-1.5">
          <Spark series={history} />
        </div>
        <div className="font-mono-tech tnum flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span className="text-[var(--cyan)]">RX {rate(now.rx)}</span>
          <span className="text-[var(--green)]">TX {rate(now.tx)}</span>
        </div>
      </div>

      {/* Data Volume */}
      <div className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
        <div className="font-mono-tech flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
          <ArrowDownUp className="size-3.5 text-[var(--green)]" />
          DATA VOLUME
        </div>
        <div className="font-mono-tech tnum mt-2 space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--muted)]">今日</span>
            <span className="font-semibold">
              ↓ {bytes(sum((n) => n.day_rx))} · ↑ {bytes(sum((n) => n.day_tx))}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>累计</span>
            <span>
              ↓ {bytes(sum((n) => n.total_rx))} · ↑ {bytes(sum((n) => n.total_tx))}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
