import { memo, useEffect, useRef, useState, type Ref } from "react"
import { AlertTriangle, Radio } from "lucide-react"

import { CallsignBadge, CountryFlag, ExpiryTag, OsIcon, StatusPill } from "@/components/Badges"
import type { Node } from "@/lib/api"
import type { AirspaceConfig } from "@/lib/config"
import {
  baseOf,
  bytes,
  deployed,
  FOREVER,
  money,
  monthUsage,
  osName,
  pair,
  percent,
  rate,
  shortCycle,
  sinceSeen,
  uptime,
} from "@/lib/format"
import { latencyTone, useNodePing, type ProbeSnapshot } from "@/lib/pingStore"

function EicasBar({ pctVal, color, alert = false }: { pctVal: number | null; color: string; alert?: boolean }) {
  const width = pctVal === null ? 0 : Math.max(0, Math.min(100, pctVal))
  return (
    <div className="relative h-[7px] w-full overflow-hidden rounded-[3px] bg-[var(--surface-2)]">
      <div
        className="h-full rounded-[2px] transition-[width] duration-300"
        style={{
          width: `${width}%`,
          backgroundColor: color,
          boxShadow: alert ? `0 0 8px ${color}` : undefined,
        }}
      />
      <div className="eicas-ticks pointer-events-none absolute inset-0" />
    </div>
  )
}

/**
 * Two-row avionics radio channel cells so even 4-5 character probe names
 * (e.g. 上海电信, 广州移动) and packet-loss percentages never clip or collide.
 */
function CardPingStrip({
  probes,
  onOpenLatency,
}: {
  probes: ProbeSnapshot[]
  onOpenLatency: () => void
}) {
  if (probes.length === 0) return null
  const cols = probes.length === 1 ? "grid-cols-1" : probes.length === 2 ? "grid-cols-2" : "grid-cols-3"
  return (
    <div
      role="button"
      tabIndex={0}
      title="点击直达网络延迟曲线"
      onClick={(e) => {
        e.stopPropagation()
        onOpenLatency()
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          e.stopPropagation()
          onOpenLatency()
        }
      }}
      className={`font-mono-tech tnum grid ${cols} gap-1.5`}
    >
      {probes.slice(0, 6).map((p) => {
        const tone = latencyTone(p.latency, p.loss)
        return (
          <div
            key={p.id}
            className="flex min-w-0 flex-col justify-between rounded-md border border-[var(--line)]/65 bg-[var(--surface-2)]/75 px-2 py-1.5 transition-colors hover:border-[var(--cyan)]/60"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--muted)]">
              <span className="flex min-w-0 items-center gap-1">
                <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: tone }} />
                <span className="truncate">{p.name}</span>
              </span>
              {p.loss >= 1 && (
                <span className="shrink-0 font-semibold" style={{ color: p.loss >= 10 ? "var(--rose)" : "var(--amber)" }}>
                  {Math.round(p.loss)}%
                </span>
              )}
            </div>
            <div className="mt-0.5 text-xs font-semibold leading-tight" style={{ color: tone }}>
              {p.latency === null ? "超时" : `${Math.round(p.latency)}ms`}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function NodeStrip({
  node,
  config,
  highlighted = false,
  onHover,
  onOpen,
}: {
  node: Node
  config: AirspaceConfig
  highlighted?: boolean
  onHover?: (id: number | null) => void
  onOpen: (id: number, tab?: "resources" | "latency") => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(true)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => setNear(entries[entries.length - 1].isIntersecting),
      { rootMargin: "50% 0px" },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const [shown, setShown] = useState(node)
  if (near && shown !== node) setShown(node)

  const pingEnabled = config.show_card_ping && node.online && Boolean(node.metrics) && near
  const pingSummary = useNodePing(node.id, pingEnabled)

  return (
    <LiveStrip
      ref={ref}
      node={shown}
      config={config}
      highlighted={highlighted}
      probes={pingSummary?.probes ?? null}
      onHover={onHover}
      onOpen={onOpen}
    />
  )
}

const LiveStrip = memo(function LiveStrip({
  node,
  config,
  highlighted,
  probes,
  onHover,
  onOpen,
  ref,
}: {
  node: Node
  config: AirspaceConfig
  highlighted: boolean
  probes: ProbeSnapshot[] | null
  onHover?: (id: number | null) => void
  onOpen: (id: number, tab?: "resources" | "latency") => void
  ref: Ref<HTMLDivElement>
}) {
  const m = node.metrics
  const isDeployed = deployed(node)
  const down = !node.online && isDeployed
  const fresh = node.online && !m
  const accentColor = down ? "var(--rose)" : fresh ? "var(--amber)" : node.online ? "var(--green)" : "var(--muted)"

  const used = monthUsage(node)
  const quotaPct = node.traffic_limit > 0 ? percent(used, node.traffic_limit) : null
  const quotaOver = quotaPct !== null && quotaPct > 100
  const quotaColor = quotaOver ? "var(--rose)" : quotaPct !== null && quotaPct > 85 ? "var(--amber)" : "var(--green)"
  const remarkText = (config.show_remark ? node.public_remark : "") || ""
  const priceTag = node.price > 0 ? `${money(node.price, node.currency)}/${shortCycle(node.billing_cycle)}` : "免费"

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(node.id)}
      onMouseEnter={() => onHover?.(node.id)}
      onMouseLeave={() => onHover?.(null)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(node.id))}
      style={{
        borderLeftColor: accentColor,
        borderLeftWidth: "3px",
      }}
      className={`group relative flex h-full min-w-0 cursor-pointer flex-col gap-3 rounded-xl border bg-[var(--surface)] p-3.5 transition-colors ${
        highlighted
          ? "border-[var(--cyan)] shadow-[0_0_0_1px_var(--cyan)]"
          : "border-[var(--line)] hover:border-[var(--cyan)]"
      }`}
    >
      {/* Subtle Avionics HUD Corner Reticle Ticks on Hover / Radar-Lock */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-1.5 top-1.5 size-2 border-r border-t border-[var(--cyan)] transition-opacity ${
          highlighted ? "opacity-90" : "opacity-0 group-hover:opacity-80"
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1.5 right-1.5 size-2 border-b border-r border-[var(--cyan)] transition-opacity ${
          highlighted ? "opacity-90" : "opacity-0 group-hover:opacity-80"
        }`}
      />

      {/* Top Identity Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <CallsignBadge node={node} />
            <CountryFlag code={node.country} />
            <h3 className="truncate text-sm font-semibold group-hover:text-[var(--cyan)]" title={node.name}>
              {node.name}
            </h3>
          </div>
          <div className="font-mono-tech mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-[var(--muted)]">
            {node.os && <OsIcon os={node.os} />}
            <span className="truncate">
              {node.os
                ? [osName(node.os), `${node.cpu_cores}C`, node.virt !== "none" ? node.virt : "", node.arch].filter(Boolean).join(" · ")
                : "等待 Agent 首次上报"}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusPill node={node} compact />
          {config.show_billing && (
            <div className="font-mono-tech tnum flex items-center gap-1.5 text-[10.5px] text-[var(--muted)]">
              <span>{priceTag}</span>
              <span className="opacity-40">·</span>
              <ExpiryTag node={node} pill />
            </div>
          )}
        </div>
      </div>

      {/* Middle Telemetry Section (stretches cleanly to equalize row height) */}
      {down ? (
        <div className="flex flex-1 flex-col justify-center">
          <div
            className="font-mono-tech flex flex-col items-center justify-center gap-1.5 rounded-lg border px-3 py-6 text-center text-xs"
            style={{
              borderColor: "color-mix(in srgb, var(--rose) 38%, transparent)",
              backgroundColor: "color-mix(in srgb, var(--rose) 9%, transparent)",
              color: "var(--rose)",
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold tracking-wide">
              <AlertTriangle className="size-3.5" />
              <span>TRANSPONDER SIGNAL LOST</span>
            </div>
            <div className="tnum text-[11px] opacity-85">
              失联 {uptime(sinceSeen(node))} · 月流量 {bytes(used, undefined, baseOf(node))}
            </div>
          </div>
        </div>
      ) : fresh ? (
        <div className="flex flex-1 flex-col justify-center">
          <div
            className="font-mono-tech flex flex-col items-center justify-center gap-1.5 rounded-lg border px-3 py-6 text-center text-xs"
            style={{
              borderColor: "color-mix(in srgb, var(--amber) 38%, transparent)",
              backgroundColor: "color-mix(in srgb, var(--amber) 9%, transparent)",
              color: "var(--amber)",
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <Radio className="size-3.5" />
              <span>AWAITING FIRST TELEMETRY</span>
            </div>
            <div className="text-[11px] opacity-85">节点已连接，等待首次指标快照</div>
          </div>
        </div>
      ) : !isDeployed ? (
        <div className="flex flex-1 items-center rounded-lg border border-dashed border-[var(--line)] px-3 py-4 text-xs text-[var(--muted)]">
          尚未接入。请在后台生成安装命令并在节点执行一次。
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3">
          <div className="font-mono-tech tnum grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11px]">
            {/* CPU */}
            <div className="min-w-0">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="text-[var(--muted)]">CPU {node.cpu_cores}C</span>
                <span className="font-semibold" style={{ color: m && m.cpu >= 85 ? "var(--rose)" : "var(--fg)" }}>
                  {m ? `${m.cpu.toFixed(1)}%` : "—"}
                </span>
              </div>
              <EicasBar pctVal={m ? m.cpu : null} color={m && m.cpu >= 85 ? "var(--rose)" : "var(--cyan)"} alert={Boolean(m && m.cpu >= 85)} />
              <div className="mt-1 truncate text-[10.5px] text-[var(--muted)]">
                LOAD {m ? m.load[0].toFixed(2) : "—"}
              </div>
            </div>

            {/* RAM */}
            <div className="min-w-0">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="text-[var(--muted)]">MEM</span>
                <span className="font-semibold">{m ? `${percent(m.mem_used, m.mem_total).toFixed(0)}%` : "—"}</span>
              </div>
              <EicasBar pctVal={m ? percent(m.mem_used, m.mem_total) : null} color="var(--violet)" />
              <div className="mt-1 truncate text-[10.5px] text-[var(--muted)]">
                {m ? pair(m.mem_used, m.mem_total) : bytes(node.mem_total)}
              </div>
            </div>

            {/* DISK */}
            <div className="min-w-0">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="text-[var(--muted)]">DISK</span>
                <span className="font-semibold">{m ? `${percent(m.disk_used, m.disk_total).toFixed(0)}%` : "—"}</span>
              </div>
              <EicasBar pctVal={m ? percent(m.disk_used, m.disk_total) : null} color="var(--muted)" />
              <div className="mt-1 truncate text-[10.5px] text-[var(--muted)]">
                {m ? pair(m.disk_used, m.disk_total) : bytes(node.disk_total)}
              </div>
            </div>

            {/* FUEL / TRAFFIC QUOTA */}
            <div className="min-w-0">
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="text-[var(--muted)]">FUEL</span>
                <span className="font-semibold" style={{ color: quotaPct !== null && quotaPct > 85 ? quotaColor : "var(--fg)" }}>
                  {quotaPct !== null ? `${quotaPct.toFixed(0)}%` : FOREVER}
                </span>
              </div>
              <EicasBar pctVal={quotaPct === null ? 0 : quotaPct} color={quotaColor} alert={quotaOver} />
              <div className="mt-1 truncate text-[10.5px] text-[var(--muted)]">
                {node.traffic_limit > 0
                  ? pair(used, node.traffic_limit, baseOf(node))
                  : `${bytes(used, undefined, baseOf(node))} / ${FOREVER}`}
              </div>
            </div>
          </div>

          {/* 3-Carrier Two-Row Avionics Channel Cells */}
          {probes && probes.length > 0 && (
            <CardPingStrip probes={probes} onOpenLatency={() => onOpen(node.id, "latency")} />
          )}

          {/* NOTAM Public Remark (above pinned speed footer) */}
          {remarkText && (
            <div
              className="font-mono-tech truncate rounded px-2 py-1 text-[11px]"
              style={{
                backgroundColor: "color-mix(in srgb, var(--amber) 12%, transparent)",
                color: "var(--amber)",
              }}
              title={remarkText}
            >
              NOTAM // {remarkText}
            </div>
          )}

          {/* Bottom Telemetry Vector Bar pinned flush to card floor */}
          <div className="font-mono-tech tnum mt-auto flex items-center justify-between gap-2 border-t border-[var(--line)]/70 pt-2 text-[11px]">
            <div className="flex items-center gap-3">
              <span className="text-[var(--green)]">▼ {m ? rate(m.net_rx) : "—"}</span>
              <span className="text-[var(--cyan)]">▲ {m ? rate(m.net_tx) : "—"}</span>
            </div>
            <span className="text-[10.5px] text-[var(--muted)]">
              Σ {bytes(node.total_rx + node.total_tx, undefined, baseOf(node))}
            </span>
          </div>
        </div>
      )}

      {/* Offline / fresh node remark & baseline footer so height stays balanced */}
      {(down || fresh) && remarkText && (
        <div
          className="font-mono-tech truncate rounded px-2 py-1 text-[11px]"
          style={{
            backgroundColor: "color-mix(in srgb, var(--amber) 12%, transparent)",
            color: "var(--amber)",
          }}
          title={remarkText}
        >
          NOTAM // {remarkText}
        </div>
      )}
    </div>
  )
})
