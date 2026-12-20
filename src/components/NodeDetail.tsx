import { memo, useEffect, useMemo, useState } from "react"
import { ArrowLeft, RefreshCw } from "lucide-react"

import { CallsignBadge, CountryFlag, ExpiryTag, OsIcon, StatusPill } from "@/components/Badges"
import { formatRateAxisTick, formatRateTip, LatencyChart, ResourceChart } from "@/components/Charts"
import { api, type Node, type NodeHistoryData } from "@/lib/api"
import type { AirspaceConfig } from "@/lib/config"
import {
  axisBytes,
  axisTop,
  baseOf,
  bytes,
  cpuName,
  cycle,
  FOREVER,
  money,
  monthUsage,
  osName,
  quarters,
  rate,
  RATE_FLOOR,
  rateAxis,
  windows,
} from "@/lib/format"

function Fact({ label, value }: { label: string; value?: React.ReactNode }) {
  if (!value) return null
  return (
    <div className="min-w-0">
      <dt className="font-mono-tech text-[11px] uppercase tracking-wider text-[var(--muted)]">{label}</dt>
      <dd className="mt-0.5 truncate text-xs font-medium sm:text-sm">{value}</dd>
    </div>
  )
}

export function NodeDetail({
  node,
  initialTab = "resources",
  historyDays,
  config,
  onBack,
}: {
  node: Node
  initialTab?: "resources" | "latency"
  historyDays: number
  config: AirspaceConfig
  onBack: () => void
}) {
  const m = node.metrics
  const base = baseOf(node)
  const used = monthUsage(node)
  const remark = (config.show_remark ? node.public_remark : "") || node.remark || ""

  return (
    <div className="space-y-5">
      {/* Return Bar */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--muted)] transition-colors hover:border-[var(--cyan)] hover:text-[var(--cyan)]"
        >
          <ArrowLeft className="size-3.5" />
          <span>RETURN TO SCOPE · 返回节点总览</span>
        </button>
      </div>

      {/* Node Telemetry Dossier Card */}
      <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)]/70 pb-4">
          <div className="flex min-w-0 items-center gap-2">
            <CallsignBadge node={node} />
            <CountryFlag code={node.country} className="h-3.5 w-[21px]" />
            <h2 className="truncate text-base font-bold sm:text-lg" title={node.name}>
              {node.name}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill node={node} />
            {node.agent_version && (
              <span className="font-mono-tech rounded border border-[var(--line)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                AGENT {node.agent_version}
              </span>
            )}
          </div>
        </div>

        {/* Live Telemetry Quick Readout */}
        {m && (
          <div className="font-mono-tech tnum mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[var(--line)]/70 bg-[var(--surface-2)]/70 p-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[10.5px] text-[var(--muted)]">CPU / LOAD</div>
              <div className="mt-0.5 text-sm font-bold text-[var(--cyan)]">
                {m.cpu.toFixed(1)}%{" "}
                <span className="text-[11px] font-normal text-[var(--muted)]">
                  ({m.load.map((v) => v.toFixed(2)).join(" ")})
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[var(--muted)]">MEMORY / SWAP</div>
              <div className="mt-0.5 text-sm font-bold">
                {bytes(m.mem_used)}{" "}
                <span className="text-[11px] font-normal text-[var(--muted)]">/ {bytes(m.mem_total)}</span>
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[var(--muted)]">LIVE FLOW</div>
              <div className="mt-0.5 text-sm font-bold">
                <span className="text-[var(--green)]">▼ {rate(m.net_rx)}</span>{" "}
                <span className="text-[var(--cyan)]">▲ {rate(m.net_tx)}</span>
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-[var(--muted)]">CONNECTIONS</div>
              <div className="mt-0.5 text-sm font-bold">
                TCP {m.tcp} <span className="text-[11px] font-normal text-[var(--muted)]">· UDP {m.udp} · {m.procs}P</span>
              </div>
            </div>
          </div>
        )}

        {/* Hardware & Plan Specs */}
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Fact
            label="OS / KERNEL"
            value={
              <span className="inline-flex items-center gap-1.5">
                {node.os && <OsIcon os={node.os} />}
                <span className="truncate">{[osName(node.os), node.kernel].filter(Boolean).join(" · ")}</span>
              </span>
            }
          />
          <Fact
            label="PROCESSOR"
            value={node.cpu_name ? `${cpuName(node.cpu_name)} × ${node.cpu_cores}` : `${node.cpu_cores} 核`}
          />
          <Fact label="MEM / DISK" value={`${bytes(node.mem_total)} / ${bytes(node.disk_total)}`} />
          <Fact
            label="PLATFORM"
            value={[node.arch, node.virt !== "none" ? node.virt : "Bare Metal"].filter(Boolean).join(" · ")}
          />
          <Fact
            label="TODAY / MONTH TRAFFIC"
            value={
              <span className="font-mono-tech tnum">
                今日 ↓{bytes(node.day_rx, undefined, base)} ↑{bytes(node.day_tx, undefined, base)} · 月{" "}
                {bytes(used, undefined, base)}
                {node.traffic_limit > 0 ? ` / ${bytes(node.traffic_limit, undefined, base)}` : ` / ${FOREVER}`}
              </span>
            }
          />
          {config.show_billing && (
            <Fact
              label="BILLING / EXPIRY"
              value={
                <span className="font-mono-tech inline-flex items-center gap-2">
                  <span>
                    {node.price > 0 ? `${money(node.price, node.currency)} / ${cycle(node.billing_cycle)}` : "免费"}
                  </span>
                  <span className="text-[var(--muted)]">·</span>
                  <ExpiryTag node={node} verbose />
                </span>
              }
            />
          )}
        </dl>

        {remark && (
          <div
            className="font-mono-tech mt-4 whitespace-pre-wrap rounded-lg border px-3 py-2 text-xs"
            style={{
              borderColor: "color-mix(in srgb, var(--amber) 35%, transparent)",
              backgroundColor: "color-mix(in srgb, var(--amber) 10%, transparent)",
              color: "var(--amber)",
            }}
          >
            NOTAM // {remark}
          </div>
        )}
      </section>

      {/* Memoized History Scope: stays stable across 2-second WebSocket pushes */}
      <NodeHistory
        nodeId={node.id}
        initialTab={initialTab}
        historyDays={historyDays}
        memTotal={node.mem_total}
        diskTotal={node.disk_total}
      />
    </div>
  )
}

const NodeHistory = memo(function NodeHistory({
  nodeId,
  initialTab,
  historyDays,
  memTotal,
  diskTotal,
}: {
  nodeId: number
  initialTab: "resources" | "latency"
  historyDays: number
  memTotal: number
  diskTotal: number
}) {
  const ranges = useMemo(() => windows(historyDays), [historyDays])
  const [tab, setTab] = useState<"resources" | "latency">(initialTab)
  useEffect(() => {
    setTab(initialTab)
  }, [nodeId, initialTab])
  const [picked, setPicked] = useState({ resources: 6, latency: 6 })
  const hours = picked[tab]
  const [attempt, setAttempt] = useState(0)
  const query = `${nodeId}/${hours}/${tab}/${attempt}`

  const [answer, setAnswer] = useState<{ query: string; data: NodeHistoryData; failed: string } | null>(null)
  const data = answer?.query === query ? answer.data : null
  const failed = answer?.query === query ? answer.failed : ""

  useEffect(() => {
    let active = true
    const points = Math.round(globalThis.innerWidth * (globalThis.devicePixelRatio || 1))
    const series = tab === "latency" ? "ping" : "metrics"
    api<NodeHistoryData>(`/nodes/${nodeId}/metrics?hours=${hours}&points=${points}&series=${series}`)
      .then((next) => {
        if (active) setAnswer({ query, data: next, failed: "" })
      })
      .catch((e: Error) => {
        if (active) setAnswer({ query, data: { metrics: [], ping: [], probes: {} }, failed: e.message })
      })
    return () => {
      active = false
    }
  }, [query, nodeId, hours, tab])

  const metricRows = data?.metrics ?? []
  const cpuCeiling = useMemo(
    () => axisTop(metricRows.reduce((hi, p) => Math.max(hi, p.cpu), 0), 4, 100),
    [metricRows],
  )
  const netAxis = useMemo(() => {
    let lo = Infinity
    let hi = RATE_FLOOR
    for (const p of metricRows) {
      lo = Math.min(lo, Math.max(RATE_FLOOR, p.net_rx), Math.max(RATE_FLOOR, p.net_tx))
      hi = Math.max(hi, p.net_rx_max ?? p.net_rx, p.net_tx_max ?? p.net_tx)
    }
    return rateAxis(lo, hi)
  }, [metricRows])

  const peakNet = useMemo(() => {
    if (!metricRows.some((p) => p.net_rx_max !== undefined)) return null
    return {
      rx: metricRows.reduce((hi, p) => Math.max(hi, p.net_rx_max ?? 0), 0),
      tx: metricRows.reduce((hi, p) => Math.max(hi, p.net_tx_max ?? 0), 0),
    }
  }, [metricRows])

  const stats = useMemo(() => {
    if (!metricRows.length) return null
    const avg = (pick: (p: (typeof metricRows)[number]) => number) =>
      metricRows.reduce((s, p) => s + pick(p), 0) / metricRows.length
    const max = (pick: (p: (typeof metricRows)[number]) => number) =>
      metricRows.reduce((hi, p) => Math.max(hi, pick(p)), 0)
    return {
      cpuAvg: avg((p) => p.cpu),
      cpuMax: max((p) => p.cpu),
      memAvg: avg((p) => p.mem_used),
      memMax: max((p) => p.mem_used),
      diskLast: metricRows[metricRows.length - 1].disk_used,
    }
  }, [metricRows])

  return (
    <section className="space-y-4">
      {/* Scope Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-0.5">
          {(
            [
              ["resources", "资源遥测"],
              ["latency", "网络延迟"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`font-mono-tech cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === key ? "bg-[var(--cyan)] text-[#06101c] font-bold" : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {ranges.map((r) => {
            const active = hours === r.hours
            return (
              <button
                key={r.hours}
                type="button"
                onClick={() => setPicked((prev) => ({ ...prev, [tab]: r.hours }))}
                className={`font-mono-tech tnum cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  active
                    ? "border-[var(--cyan)] bg-[var(--cyan)]/15 font-semibold text-[var(--cyan)]"
                    : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]"
                }`}
              >
                {r.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Scope Output */}
      {!data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--surface)]" />
          ))}
        </div>
      ) : failed ? (
        <div
          className="rounded-xl border border-[var(--rose)]/40 bg-[var(--surface)] py-10 text-center text-xs text-[var(--rose)]"
          role="alert"
        >
          读取历史遥测失败：{failed}
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="ml-3 inline-flex cursor-pointer items-center gap-1 underline"
          >
            <RefreshCw className="size-3" /> 重试
          </button>
        </div>
      ) : tab === "latency" ? (
        <LatencyChart ping={data.ping} probes={data.probes} lossMap={data.loss} hours={hours} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ResourceChart
            title="CPU 利用率"
            subtitle={stats ? `均值 ${stats.cpuAvg.toFixed(1)}% · 峰值 ${stats.cpuMax.toFixed(1)}%` : undefined}
            rows={metricRows}
            hours={hours}
            domain={[0, cpuCeiling]}
            yTicks={quarters(cpuCeiling)}
            yFormatter={(v) => `${Math.round(v)}%`}
            series={[{ key: "cpu", label: "CPU", color: "var(--cyan)", fill: true, format: (v) => `${v.toFixed(1)}%` }]}
          />
          <ResourceChart
            title="内存占用"
            subtitle={
              stats
                ? `均值 ${bytes(stats.memAvg)} · 峰值 ${bytes(stats.memMax)} / ${bytes(memTotal)}`
                : `总量 ${bytes(memTotal)}`
            }
            rows={metricRows}
            hours={hours}
            domain={[0, Math.max(memTotal, 1)]}
            yTicks={quarters(Math.max(memTotal, 1))}
            yFormatter={axisBytes}
            series={[{ key: "mem_used", label: "内存", color: "var(--violet)", fill: true, format: (v) => bytes(v) }]}
          />
          <ResourceChart
            title="网络速率（对数坐标）"
            subtitle={peakNet ? `峰值 ↓ ${rate(peakNet.rx)} · ↑ ${rate(peakNet.tx)}` : undefined}
            rows={metricRows}
            hours={hours}
            domain={netAxis.domain}
            yTicks={netAxis.ticks}
            yFormatter={formatRateAxisTick}
            logScale
            series={[
              { key: "net_rx", bandHighKey: "net_rx_max", label: "下行", color: "var(--green)", format: formatRateTip },
              { key: "net_tx", bandHighKey: "net_tx_max", label: "上行", color: "var(--cyan)", dash: "4 2", format: formatRateTip },
            ]}
          />
          <ResourceChart
            title="硬盘占用"
            subtitle={stats ? `当前 ${bytes(stats.diskLast)} / ${bytes(diskTotal)}` : `总量 ${bytes(diskTotal)}`}
            rows={metricRows}
            hours={hours}
            domain={[0, Math.max(diskTotal, 1)]}
            yTicks={quarters(Math.max(diskTotal, 1))}
            yFormatter={axisBytes}
            series={[{ key: "disk_used", label: "硬盘", color: "var(--amber)", fill: true, format: (v) => bytes(v) }]}
          />
        </div>
      )}
    </section>
  )
})
