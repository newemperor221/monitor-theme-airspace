import { useMemo, useState } from "react"
import { ArrowDown, ArrowUp } from "lucide-react"

import { CallsignBadge, CountryFlag, ExpiryTag, OsIcon, StatusPill } from "@/components/Badges"
import type { Node } from "@/lib/api"
import type { AirspaceConfig } from "@/lib/config"
import { baseOf, bytes, cycle, daysUntil, deployed, FOREVER, money, monthUsage, osName, percent, rate } from "@/lib/format"
import { latencyTone, useNodePing } from "@/lib/pingStore"

type SortKey = "default" | "cpu" | "mem" | "net" | "quota" | "expiry"

function MiniBar({ val, color }: { val: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, val))
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--surface-2)]">
      <div className="h-full rounded-[2px]" style={{ width: `${clamped}%`, backgroundColor: color }} />
      <div className="eicas-ticks pointer-events-none absolute inset-0" />
    </div>
  )
}

function RowPingCell({
  node,
  enabled,
  onOpenLatency,
}: {
  node: Node
  enabled: boolean
  onOpenLatency: () => void
}) {
  const summary = useNodePing(node.id, enabled && node.online && Boolean(node.metrics))
  const probes = summary?.probes ?? []
  if (!node.online || !node.metrics) return <span className="text-[var(--muted)]">—</span>
  if (summary?.status === "empty") return <span className="text-[var(--muted)]">—</span>
  if (probes.length === 0) return <span className="text-[var(--muted)] opacity-50">…</span>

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
      className="font-mono-tech tnum flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] hover:underline"
    >
      {probes.slice(0, 3).map((p) => {
        const tone = latencyTone(p.latency, p.loss)
        return (
          <span key={p.id} className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="text-[var(--muted)]">{p.name}</span>
            <span className="font-semibold" style={{ color: tone }}>
              {p.latency === null ? "超时" : `${Math.round(p.latency)}ms`}
            </span>
          </span>
        )
      })}
    </div>
  )
}

export function NodeTable({
  nodes,
  config,
  highlightedId = null,
  onHover,
  onOpen,
}: {
  nodes: Node[]
  config: AirspaceConfig
  highlightedId?: number | null
  onHover?: (id: number | null) => void
  onOpen: (id: number, tab?: "resources" | "latency") => void
}) {
  const [sortBy, setSortBy] = useState<SortKey>("default")
  const [desc, setDesc] = useState(true)

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      if (key === "default") return
      setDesc((d) => !d)
    } else {
      setSortBy(key)
      setDesc(key !== "expiry")
    }
  }

  const ordered = useMemo(() => {
    if (sortBy === "default") return nodes
    const dir = desc ? -1 : 1
    return [...nodes].sort((a, b) => {
      const val = (n: Node): number => {
        const m = n.metrics
        if (sortBy === "cpu") return m ? m.cpu : -1
        if (sortBy === "mem") return m ? percent(m.mem_used, m.mem_total) : -1
        if (sortBy === "net") return m ? m.net_rx + m.net_tx : -1
        if (sortBy === "quota") return n.traffic_limit > 0 ? percent(monthUsage(n), n.traffic_limit) : -1
        const d = n.expires_in !== undefined ? n.expires_in : daysUntil(n.expires_at)
        return d === null ? 999999 : d
      }
      return (val(a) - val(b)) * dir || a.sort - b.sort || a.id - b.id
    })
  }, [nodes, sortBy, desc])

  const HeadBtn = ({ k, label, align = "left" }: { k: SortKey; label: string; align?: "left" | "right" }) => {
    const active = sortBy === k
    return (
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className={`font-mono-tech inline-flex cursor-pointer items-center gap-1 text-[11px] uppercase tracking-wider transition-colors hover:text-[var(--cyan)] ${
          active ? "text-[var(--cyan)] font-semibold" : "text-[var(--muted)]"
        } ${align === "right" ? "ml-auto" : ""}`}
      >
        {label}
        {active && k !== "default" && (desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)]">
      <table className="w-full min-w-[780px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]/60">
            <th className="px-3.5 py-2.5">
              <HeadBtn k="default" label="航点 / 节点" />
            </th>
            <th className="px-2.5 py-2.5 font-mono-tech text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
              状态
            </th>
            <th className="w-28 px-2.5 py-2.5">
              <HeadBtn k="cpu" label="CPU" />
            </th>
            <th className="w-28 px-2.5 py-2.5">
              <HeadBtn k="mem" label="内存" />
            </th>
            <th className="w-24 px-2.5 py-2.5 font-mono-tech text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
              硬盘
            </th>
            <th className="w-36 px-2.5 py-2.5">
              <HeadBtn k="net" label="实时速率" />
            </th>
            {config.show_card_ping && (
              <th className="w-44 px-2.5 py-2.5 font-mono-tech text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
                三网延迟
              </th>
            )}
            <th className="w-32 px-2.5 py-2.5">
              <HeadBtn k="quota" label="月流量" />
            </th>
            {config.show_billing && (
              <th className="px-3.5 py-2.5 text-right">
                <HeadBtn k="expiry" label="续费 / 到期" align="right" />
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]/65">
          {ordered.map((n) => {
            const m = n.metrics
            const down = !n.online && deployed(n)
            const used = monthUsage(n)
            const quotaPct = n.traffic_limit > 0 ? percent(used, n.traffic_limit) : null
            const quotaColor = quotaPct !== null && quotaPct > 100 ? "var(--rose)" : quotaPct !== null && quotaPct > 85 ? "var(--amber)" : "var(--green)"

            return (
              <tr
                key={n.id}
                onClick={() => onOpen(n.id)}
                onMouseEnter={() => onHover?.(n.id)}
                onMouseLeave={() => onHover?.(null)}
                className={`cursor-pointer transition-colors ${
                  highlightedId === n.id ? "bg-[var(--cyan)]/12" : "hover:bg-[var(--cyan)]/6"
                } ${down ? "opacity-75" : ""}`}
              >
                <td className="max-w-[260px] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <CallsignBadge node={n} />
                    <CountryFlag code={n.country} />
                    <span className="truncate font-semibold" title={n.name}>
                      {n.name}
                    </span>
                  </div>
                  <div className="font-mono-tech mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--muted)]">
                    {n.os && <OsIcon os={n.os} />}
                    <span className="truncate">
                      {config.show_remark && n.public_remark ? (
                        <span className="text-[var(--amber)]">[{n.public_remark}] </span>
                      ) : null}
                      {n.os ? `${osName(n.os)} · ${n.cpu_cores}C` : "等待首次上报"}
                    </span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-2.5 py-2.5">
                  <StatusPill node={n} compact />
                </td>
                <td className="font-mono-tech tnum px-2.5 py-2.5">
                  {m ? (
                    <>
                      <div className="mb-1 flex justify-between">
                        <span>{m.cpu.toFixed(1)}%</span>
                        <span className="text-[11px] text-[var(--muted)]">{m.load[0].toFixed(2)}</span>
                      </div>
                      <MiniBar val={m.cpu} color={m.cpu >= 85 ? "var(--rose)" : "var(--cyan)"} />
                    </>
                  ) : (
                    <span className="text-[var(--muted)]">—</span>
                  )}
                </td>
                <td className="font-mono-tech tnum px-2.5 py-2.5">
                  {m ? (
                    <>
                      <div className="mb-1 flex justify-between">
                        <span>{percent(m.mem_used, m.mem_total).toFixed(0)}%</span>
                        <span className="text-[11px] text-[var(--muted)]">{bytes(m.mem_total, 0)}</span>
                      </div>
                      <MiniBar val={percent(m.mem_used, m.mem_total)} color="var(--violet)" />
                    </>
                  ) : (
                    <span className="text-[var(--muted)]">—</span>
                  )}
                </td>
                <td className="font-mono-tech tnum px-2.5 py-2.5">
                  {m ? (
                    <>
                      <div className="mb-1">
                        {percent(m.disk_used, m.disk_total).toFixed(0)}%
                        <span className="ml-1 text-[11px] text-[var(--muted)]">/{bytes(m.disk_total, 0)}</span>
                      </div>
                      <MiniBar val={percent(m.disk_used, m.disk_total)} color="var(--muted)" />
                    </>
                  ) : (
                    <span className="text-[var(--muted)]">—</span>
                  )}
                </td>
                <td className="font-mono-tech tnum whitespace-nowrap px-2.5 py-2.5">
                  {m ? (
                    <div className="space-y-0.5 text-[11px]">
                      <div className="text-[var(--green)]">▼ {rate(m.net_rx)}</div>
                      <div className="text-[var(--cyan)]">▲ {rate(m.net_tx)}</div>
                    </div>
                  ) : (
                    <span className="text-[var(--muted)]">—</span>
                  )}
                </td>
                {config.show_card_ping && (
                  <td className="px-2.5 py-2.5">
                    <RowPingCell node={n} enabled={config.show_card_ping} onOpenLatency={() => onOpen(n.id, "latency")} />
                  </td>
                )}
                <td className="font-mono-tech tnum px-2.5 py-2.5">
                  <div className="mb-1 flex justify-between gap-1 text-[11px]">
                    <span className="truncate">{bytes(used, undefined, baseOf(n))}</span>
                    <span style={{ color: quotaPct !== null && quotaPct > 85 ? quotaColor : "var(--muted)" }}>
                      {quotaPct !== null ? `${quotaPct.toFixed(0)}%` : FOREVER}
                    </span>
                  </div>
                  {quotaPct !== null ? (
                    <MiniBar val={quotaPct} color={quotaColor} />
                  ) : (
                    <div className="h-1 border-b border-dashed border-[var(--line)]" />
                  )}
                </td>
                {config.show_billing && (
                  <td className="font-mono-tech tnum whitespace-nowrap px-3.5 py-2.5 text-right">
                    <div className="text-[11px]">
                      {n.price > 0 ? `${money(n.price, n.currency)}/${cycle(n.billing_cycle)}` : "免费"}
                    </div>
                    <ExpiryTag node={n} />
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
