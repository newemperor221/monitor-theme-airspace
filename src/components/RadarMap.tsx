import { useMemo, useState } from "react"
import { Radio } from "lucide-react"

import { CountryFlag } from "@/components/Badges"
import type { Node } from "@/lib/api"
import { deployed, percent, rate, sinceSeen, uptime } from "@/lib/format"
import { HUB_ANCHORS, layoutBeacons, project, type PlacedBeacon } from "@/lib/geo"

const WORLD_PATHS = [
  // North America
  "M58,48 L112,32 L188,36 L246,56 L284,82 L310,118 L286,148 L254,162 L226,188 L202,208 L184,188 L164,154 L142,126 L104,108 L74,84 Z",
  // Greenland
  "M334,20 L398,16 L418,44 L388,66 L350,56 Z",
  // South America
  "M244,210 L290,216 L342,256 L328,306 L292,358 L268,388 L254,366 L248,306 L230,256 Z",
  // Europe
  "M460,86 L492,58 L544,42 L592,48 L608,72 L594,100 L566,110 L532,120 L494,124 L466,112 Z",
  // UK & Ireland
  "M466,76 L482,74 L484,94 L466,96 Z",
  // Africa
  "M460,142 L516,134 L574,146 L604,194 L618,244 L586,310 L552,354 L526,346 L508,290 L484,244 L450,202 Z",
  // Madagascar
  "M618,286 L628,282 L626,314 L614,312 Z",
  // Asia
  "M596,48 L688,38 L798,44 L890,64 L930,92 L896,134 L868,172 L836,204 L790,218 L752,194 L722,216 L694,184 L654,172 L610,160 L590,118 Z",
  // Japan
  "M876,114 L898,104 L904,132 L884,146 Z",
  // Taiwan
  "M836,162 L842,162 L840,174 L835,172 Z",
  // SE Asia islands
  "M790,230 L826,236 L846,254 L810,254 Z M848,214 L870,222 L866,242 L846,236 Z",
  // Australia
  "M818,286 L884,280 L924,312 L914,356 L868,366 L822,342 Z",
  // New Zealand
  "M946,346 L962,338 L958,366 L944,368 Z",
]

export function RadarMap({
  nodes,
  hubCountry,
  rxRate,
  txRate,
  onOpen,
}: {
  nodes: Node[]
  hubCountry: "CN" | "US" | "DE" | "NONE"
  rxRate: number
  txRate: number
  onOpen: (id: number) => void
}) {
  const beacons = useMemo(() => layoutBeacons(nodes), [nodes])
  const [hovered, setHovered] = useState<PlacedBeacon<Node> | null>(null)
  const hubCoord = HUB_ANCHORS[hubCountry] ?? null
  const hubXY = hubCoord ? project(hubCoord[0], hubCoord[1]) : null
  const unmappedCount = nodes.length - beacons.length

  const onlineCount = nodes.filter((n) => n.online && n.metrics).length
  const downCount = nodes.filter((n) => !n.online && deployed(n)).length

  // Prevent permanent radar callout boxes from overlapping when 20+ nodes are active;
  // hovered beacon always wins, followed by offline alerts, then online beacons.
  const taggedIds = useMemo(() => {
    const shown = new Set<number>()
    const boxes: [number, number, number, number][] = []
    const priority = [...beacons].sort((a, b) => {
      const score = (x: PlacedBeacon<Node>) =>
        hovered?.node.id === x.node.id ? 3 : !x.node.online && deployed(x.node) ? 2 : 1
      return score(b) - score(a)
    })
    for (const b of priority) {
      const isHover = hovered?.node.id === b.node.id
      const isAlert = !b.node.online && deployed(b.node)
      if (beacons.length > 16 && !isHover && !isAlert) continue
      const x1 = b.px + b.dx
      const y1 = b.py + b.dy
      const x2 = x1 + 54
      const y2 = y1 + 16
      const collides = !isHover && boxes.some(([bx1, by1, bx2, by2]) => x1 < bx2 && x2 > bx1 && y1 < by2 && y2 > by1)
      if (!collides) {
        shown.add(b.node.id)
        boxes.push([x1, y1, x2, y2])
      }
    }
    return shown
  }, [beacons, hovered])

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 sm:p-4">
      {/* Scope Header */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono-tech flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[var(--cyan)]">
          <Radio className="size-3.5" />
          <span>GLOBAL BEACON RADAR</span>
          <span className="hidden text-[var(--muted)] font-normal sm:inline">· 点击航点查看遥测详情</span>
        </div>
        <div className="font-mono-tech tnum flex items-center gap-3 text-[11px] text-[var(--muted)]">
          <span>
            <span className="text-[var(--green)]">▼</span> {rate(rxRate)}
          </span>
          <span>
            <span className="text-[var(--cyan)]">▲</span> {rate(txRate)}
          </span>
        </div>
      </div>

      {/* SVG Radar Scope */}
      <div className="relative flex flex-1 flex-col overflow-hidden rounded-lg border border-[var(--line)]/70 bg-[var(--surface-2)]">
        <svg viewBox="38 10 936 382" className="block min-h-[210px] w-full flex-1 select-none sm:min-h-[260px]" role="img" aria-label="全球节点雷达分布图">
          <defs>
            <linearGradient id="airspace-scan" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="var(--cyan)" stopOpacity="0" />
              <stop offset="85%" stopColor="var(--cyan)" stopOpacity="0.09" />
              <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0.32" />
            </linearGradient>
          </defs>

          {/* Latitude / Longitude Graticules */}
          {[80, 160, 240, 320].map((y) => (
            <line key={y} x1="0" y1={y} x2="1000" y2={y} stroke="var(--cyan)" strokeOpacity="0.1" strokeDasharray="4 5" />
          ))}
          {[166, 333, 500, 666, 833].map((x) => (
            <line key={x} x1={x} y1="0" x2={x} y2="400" stroke="var(--cyan)" strokeOpacity="0.1" strokeDasharray="4 5" />
          ))}

          {/* Equator subtle marker */}
          <text x="8" y="226" fill="var(--muted)" fillOpacity="0.5" fontSize="9" className="font-mono-tech">
            0° EQ
          </text>

          {/* Subtle drifting radar sweep band */}
          <rect x="0" y="0" width="90" height="400" fill="url(#airspace-scan)" className="radar-scan-line pointer-events-none" />

          {/* World Landmass Silhouettes */}
          {WORLD_PATHS.map((d, i) => (
            <path key={i} d={d} fill="var(--land-fill)" stroke="var(--land-stroke)" strokeWidth="1" />
          ))}

          {/* Route Arcs from Hub Anchor to Online Overseas Beacons */}
          {hubXY &&
            beacons
              .filter((b) => b.node.online && Math.hypot(b.px - hubXY[0], b.py - hubXY[1]) > 30)
              .slice(0, 16)
              .map((b) => {
                const mx = (hubXY[0] + b.px) / 2
                const dist = Math.hypot(b.px - hubXY[0], b.py - hubXY[1])
                const my = Math.min(hubXY[1], b.py) - Math.min(64, dist * 0.16)
                const isHover = hovered?.node.id === b.node.id
                return (
                  <path
                    key={`arc-${b.node.id}`}
                    d={`M${hubXY[0]},${hubXY[1]} Q${mx},${my} ${b.px},${b.py}`}
                    fill="none"
                    stroke="var(--cyan)"
                    strokeOpacity={isHover ? 0.7 : 0.2}
                    strokeWidth={isHover ? 1.6 : 1}
                    strokeDasharray="3 4"
                  />
                )
              })}

          {/* Hub Anchor Crosshair */}
          {hubXY && (
            <g opacity="0.6" className="pointer-events-none">
              <circle cx={hubXY[0]} cy={hubXY[1]} r="6" fill="none" stroke="var(--cyan)" strokeWidth="1" strokeDasharray="2 2" />
              <circle cx={hubXY[0]} cy={hubXY[1]} r="1.8" fill="var(--cyan)" />
            </g>
          )}

          {/* Live Node Beacons */}
          {beacons.map((b) => {
            const { node, geo, px, py, dx, dy } = b
            const down = !node.online && deployed(node)
            const fresh = node.online && !node.metrics
            const col = down ? "var(--rose)" : fresh ? "var(--amber)" : node.online ? "var(--green)" : "var(--muted)"
            const cpuText = node.metrics ? `${Math.round(node.metrics.cpu)}%` : down ? "OFF" : "INIT"
            const isHover = hovered?.node.id === node.id
            const showTag = taggedIds.has(node.id)

            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() => onOpen(node.id)}
                onMouseEnter={() => setHovered(b)}
                onMouseLeave={() => setHovered((cur) => (cur?.node.id === node.id ? null : cur))}
              >
                <title>{`${node.name} (${geo.code})`}</title>
                <circle cx={px} cy={py} r="11" fill="transparent" />
                {(node.online || down) && (
                  <circle cx={px} cy={py} r={isHover ? 7 : 5} fill="none" stroke={col} strokeWidth="1.2" className="beacon-ring" />
                )}
                <circle cx={px} cy={py} r={isHover ? 4.8 : 3.6} fill={col} stroke="var(--surface-solid)" strokeWidth="1.3" />
                {showTag && (
                  <g className="pointer-events-none" opacity={isHover ? 1 : 0.9}>
                    <rect
                      x={px + dx}
                      y={py + dy}
                      width="52"
                      height="15"
                      rx="3"
                      fill="var(--surface-solid)"
                      fillOpacity="0.92"
                      stroke={col}
                      strokeOpacity={isHover ? 0.95 : 0.45}
                      strokeWidth={isHover ? 1.2 : 0.8}
                    />
                    <text x={px + dx + 4} y={py + dy + 10.8} fill="var(--fg)" fontSize="9.2" className="font-mono-tech tnum">
                      {geo.code} {cpuText}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
        </svg>

        {/* Floating Avionics HUD Tooltip on Beacon Hover */}
        {hovered && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 max-w-[270px] rounded-lg border border-[var(--line-hi)] bg-[var(--surface-solid)]/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
            <div className="flex items-center gap-1.5">
              <span className="font-mono-tech font-bold text-[var(--cyan)]">{hovered.geo.code}</span>
              <CountryFlag code={hovered.node.country} />
              <span className="truncate font-semibold">{hovered.node.name}</span>
            </div>
            {hovered.node.metrics ? (
              <div className="font-mono-tech tnum mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--muted)]">
                <span>CPU {hovered.node.metrics.cpu.toFixed(1)}%</span>
                <span>RAM {percent(hovered.node.metrics.mem_used, hovered.node.metrics.mem_total).toFixed(0)}%</span>
                <span className="text-[var(--green)]">▼ {rate(hovered.node.metrics.net_rx)}</span>
                <span className="text-[var(--cyan)]">▲ {rate(hovered.node.metrics.net_tx)}</span>
              </div>
            ) : (
              <div className="font-mono-tech mt-1 text-[11px] text-[var(--rose)]">
                {!hovered.node.online && deployed(hovered.node)
                  ? `SIGNAL LOST · ${uptime(sinceSeen(hovered.node))}`
                  : "STANDBY · 等待首次上报"}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Legend Bar */}
      <div className="font-mono-tech tnum mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[var(--green)]" />
            在线 {onlineCount}
          </span>
          {downCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[var(--rose)]">
              <span className="size-2 rounded-full bg-[var(--rose)]" />
              失联 {downCount}
            </span>
          )}
          <span>航点 {beacons.length}</span>
          {unmappedCount > 0 && <span>· 内网/未定位 {unmappedCount}</span>}
        </div>
        <span className="opacity-75">EQUIRECTANGULAR PROJECTION</span>
      </div>
    </div>
  )
}
