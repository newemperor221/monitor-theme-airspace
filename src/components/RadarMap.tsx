import { useEffect, useMemo, useState } from "react"
import { Radio } from "lucide-react"

import { CountryFlag } from "@/components/Badges"
import type { Node } from "@/lib/api"
import { deployed, percent, rate, sinceSeen, uptime } from "@/lib/format"
import { greatCirclePaths, HUB_ANCHORS, layoutBeacons, project, type PlacedBeacon } from "@/lib/geo"
import { MAP_HEIGHT, MAP_WIDTH, WORLD_BORDERS_PATH, WORLD_LAND_PATH } from "@/lib/worldMapData"

export type SectorKey = "global" | "asia" | "europe" | "americas"

const SECTORS: Record<SectorKey, { label: string; vb: [number, number, number, number] }> = {
  global: { label: "GLOBAL", vb: [12, 8, 976, 434] },
  asia: { label: "ASIA", vb: [605, 108, 345, 255] },
  europe: { label: "EUROPE", vb: [444, 34, 215, 165] },
  americas: { label: "AMERICAS", vb: [95, 38, 325, 285] },
}

const LAT_GRATICULES = [60, 30, 0, -30]
const LON_GRATICULES = [-120, -60, 0, 60, 120]

/** Suggests a radar sector when the operator selects a regional group tab. */
export function sectorForGroup(group: string | null): SectorKey {
  if (!group) return "global"
  const g = group.toLowerCase()
  if (/亚|asia|ap|东亚|东南亚|jp|hk|sg/.test(g)) return "asia"
  if (/欧|euro|eu|uk|de|nl|fr/.test(g)) return "europe"
  if (/美|amer|us|na|sa|ca/.test(g)) return "americas"
  return "global"
}

export function RadarMap({
  nodes,
  group,
  hubCountry,
  rxRate,
  txRate,
  fillHeight = false,
  highlightedId = null,
  onHoverNode,
  onOpen,
}: {
  nodes: Node[]
  group: string | null
  hubCountry: "CN" | "US" | "DE" | "NONE"
  rxRate: number
  txRate: number
  fillHeight?: boolean
  highlightedId?: number | null
  onHoverNode?: (id: number | null) => void
  onOpen: (id: number) => void
}) {
  const [sector, setSector] = useState<SectorKey>(() => sectorForGroup(group))
  const [hoveredId, setHoveredId] = useState<number | null>(null)

  // Follow regional group tabs automatically while still letting the visitor override manually
  useEffect(() => {
    setSector(sectorForGroup(group))
  }, [group])

  const vb = SECTORS[sector].vb
  const s = vb[2] / SECTORS.global.vb[2]

  const beacons = useMemo(() => layoutBeacons(nodes, s), [nodes, s])
  const activeId = hoveredId ?? highlightedId
  const activeBeacon = useMemo(
    () => (activeId !== null ? beacons.find((b) => b.node.id === activeId) ?? null : null),
    [beacons, activeId],
  )

  const hubCoord = HUB_ANCHORS[hubCountry] ?? null
  const hubXY = hubCoord ? project(hubCoord[0], hubCoord[1]) : null
  const unmappedCount = nodes.length - beacons.length

  const onlineCount = nodes.filter((n) => n.online && n.metrics).length
  const downCount = nodes.filter((n) => !n.online && deployed(n)).length

  const arcs = useMemo(() => {
    if (!hubCoord) return []
    return beacons
      .filter((b) => b.node.online && Math.hypot(b.geo.lon - hubCoord[0], b.geo.lat - hubCoord[1]) > 8)
      .slice(0, 18)
      .map((b) => ({
        id: b.node.id,
        paths: greatCirclePaths(hubCoord[0], hubCoord[1], b.geo.lon, b.geo.lat, 26),
      }))
  }, [beacons, hubCoord])

  // Collision-free callsign tags: active/hovered always wins, then offline alerts,
  // then major geographically spread hubs so the global radar always feels alive & legible.
  const taggedIds = useMemo(() => {
    const shown = new Set<number>()
    const boxes: [number, number, number, number][] = []
    const priority = [...beacons].sort((a, b) => {
      const rank = (x: PlacedBeacon<Node>) => {
        if (activeId === x.node.id) return 1000
        if (!x.node.online && deployed(x.node)) return 500
        return 100 + (x.node.metrics ? x.node.metrics.cpu : 0)
      }
      return rank(b) - rank(a)
    })

    const maxTags = sector === "global" ? 11 : 28
    const pad = sector === "global" ? 14 * s : 5 * s

    for (const b of priority) {
      const isActive = activeId === b.node.id
      if (!isActive && shown.size >= maxTags) continue
      const bw = 54 * s
      const bh = 16 * s
      const x1 = b.px + b.dx
      const y1 = b.py + b.dy
      const x2 = x1 + bw
      const y2 = y1 + bh
      const collides =
        !isActive &&
        boxes.some(([bx1, by1, bx2, by2]) => x1 - pad < bx2 && x2 + pad > bx1 && y1 - pad < by2 && y2 + pad > by1)
      if (!collides) {
        shown.add(b.node.id)
        boxes.push([x1, y1, x2, y2])
      }
    }
    return shown
  }, [beacons, activeId, s, sector])

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 sm:p-4">
      {/* Scope Header + Regional Sector Zoom Switcher */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono-tech flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[var(--cyan)]">
          <Radio className="size-3.5 shrink-0" />
          <span>GLOBAL BEACON RADAR</span>
          <span className="hidden font-normal text-[var(--muted)] xl:inline">· NATURAL EARTH 50M</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-[var(--line)] bg-[var(--surface-2)] p-0.5">
            {(Object.keys(SECTORS) as SectorKey[]).map((key) => {
              const active = sector === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSector(key)}
                  className={`font-mono-tech cursor-pointer rounded px-1.5 py-0.5 text-[10px] transition-colors ${
                    active ? "bg-[var(--cyan)]/20 font-semibold text-[var(--cyan)]" : "text-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {SECTORS[key].label}
                </button>
              )
            })}
          </div>

          <div className="font-mono-tech tnum hidden items-center gap-2.5 text-[11px] text-[var(--muted)] sm:flex">
            <span>
              <span className="text-[var(--green)]">▼</span> {rate(rxRate)}
            </span>
            <span>
              <span className="text-[var(--cyan)]">▲</span> {rate(txRate)}
            </span>
          </div>
        </div>
      </div>

      {/* HD Natural Earth 50m SVG Radar Scope */}
      <div
        className={`relative overflow-hidden rounded-lg border border-[var(--line)]/75 bg-[var(--ocean-bg)] ${
          fillHeight ? "h-56 sm:h-64 lg:h-auto lg:min-h-0 lg:flex-1" : "h-56 sm:h-72 lg:h-[340px]"
        }`}
      >
        <svg
          viewBox={`${vb[0]} ${vb[1]} ${vb[2]} ${vb[3]}`}
          preserveAspectRatio="xMidYMid meet"
          shapeRendering="geometricPrecision"
          className="block h-full w-full select-none"
          role="img"
          aria-label="高清全球节点雷达分布图"
        >
          <defs>
            <linearGradient id="airspace-scan-hd" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="var(--cyan)" stopOpacity="0" />
              <stop offset="86%" stopColor="var(--cyan)" stopOpacity="0.08" />
              <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0.28" />
            </linearGradient>
            <filter id="coast-glow" x="-5%" y="-5%" width="110%" height="110%">
              <feDropShadow dx="0" dy="0" stdDeviation="1.3" floodColor="#38bdf8" floodOpacity="0.22" />
            </filter>
          </defs>

          {/* Precision Latitude / Longitude Graticule */}
          <g className="pointer-events-none">
            {LAT_GRATICULES.map((lat) => {
              const [, y] = project(0, lat)
              return (
                <g key={`lat-${lat}`}>
                  <line
                    x1="0"
                    y1={y}
                    x2={MAP_WIDTH}
                    y2={y}
                    stroke="var(--cyan)"
                    strokeOpacity={lat === 0 ? 0.18 : 0.09}
                    strokeDasharray={lat === 0 ? "6 4" : "2 5"}
                    strokeWidth="0.8"
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={vb[0] + 6 * s}
                    y={y - 3 * s}
                    fill="var(--muted)"
                    fillOpacity="0.65"
                    fontSize={8.5 * s}
                    className="font-mono-tech"
                  >
                    {lat === 0 ? "0° EQ" : lat > 0 ? `${lat}°N` : `${-lat}°S`}
                  </text>
                </g>
              )
            })}
            {LON_GRATICULES.map((lon) => {
              const [x] = project(lon, 0)
              return (
                <g key={`lon-${lon}`}>
                  <line
                    x1={x}
                    y1="0"
                    x2={x}
                    y2={MAP_HEIGHT}
                    stroke="var(--cyan)"
                    strokeOpacity="0.09"
                    strokeDasharray="2 5"
                    strokeWidth="0.8"
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={x + 3 * s}
                    y={vb[1] + vb[3] - 5 * s}
                    fill="var(--muted)"
                    fillOpacity="0.6"
                    fontSize={8 * s}
                    className="font-mono-tech"
                  >
                    {lon === 0 ? "0°" : lon > 0 ? `${lon}°E` : `${-lon}°W`}
                  </text>
                </g>
              )
            })}
          </g>

          {/* Subtle Drifting Radar Sweep */}
          <rect
            x="0"
            y="0"
            width={95 * s}
            height={MAP_HEIGHT}
            fill="url(#airspace-scan-hd)"
            className="radar-scan-line pointer-events-none"
          />

          {/* High-Definition Natural Earth 50m Landmass & Coastlines */}
          <path
            d={WORLD_LAND_PATH}
            fill="var(--land-fill)"
            fillRule="evenodd"
            stroke="var(--land-stroke)"
            strokeWidth="0.9"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            filter="url(#coast-glow)"
          />

          {/* High-Definition Natural Earth 50m Country Borders */}
          <path
            d={WORLD_BORDERS_PATH}
            fill="none"
            stroke="var(--border-stroke)"
            strokeWidth="0.6"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />

          {/* Radar Range Rings Around Configured Hub Anchor */}
          {hubXY && (
            <g className="pointer-events-none" opacity="0.6">
              {[42, 95, 160].map((r) => (
                <circle
                  key={r}
                  cx={hubXY[0]}
                  cy={hubXY[1]}
                  r={r}
                  fill="none"
                  stroke="var(--cyan)"
                  strokeOpacity="0.16"
                  strokeWidth="0.8"
                  strokeDasharray="3 5"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <circle
                cx={hubXY[0]}
                cy={hubXY[1]}
                r={5.5 * s}
                fill="none"
                stroke="var(--cyan)"
                strokeWidth="1"
                strokeDasharray="2 2"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx={hubXY[0]} cy={hubXY[1]} r={1.8 * s} fill="var(--cyan)" />
            </g>
          )}

          {/* True Spherical Great-Circle Flight Arcs */}
          {arcs.map((arc) => {
            const isActive = activeId === arc.id
            return (
              <g key={`arc-${arc.id}`} className="pointer-events-none">
                {arc.paths.map((d, idx) => (
                  <path
                    key={idx}
                    d={d}
                    fill="none"
                    stroke="var(--cyan)"
                    strokeOpacity={isActive ? 0.92 : 0.24}
                    strokeWidth={isActive ? 1.8 : 0.9}
                    strokeDasharray={isActive ? undefined : "3 4"}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            )
          })}

          {/* Live Interactive Node Beacons */}
          {beacons.map((b) => {
            const { node, geo, px, py, dx, dy } = b
            const down = !node.online && deployed(node)
            const fresh = node.online && !node.metrics
            const col = down ? "var(--rose)" : fresh ? "var(--amber)" : node.online ? "var(--green)" : "var(--muted)"
            const cpuText = node.metrics ? `${Math.round(node.metrics.cpu)}%` : down ? "OFF" : "INIT"
            const isActive = activeId === node.id
            const showTag = taggedIds.has(node.id)

            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() => onOpen(node.id)}
                onMouseEnter={() => {
                  setHoveredId(node.id)
                  onHoverNode?.(node.id)
                }}
                onMouseLeave={() => {
                  setHoveredId((cur) => (cur === node.id ? null : cur))
                  onHoverNode?.(null)
                }}
              >
                <title>{`${node.name} (${geo.code})`}</title>
                <circle cx={px} cy={py} r={10 * s} fill="transparent" />
                {/* Soft luminous aura for online/alert beacons */}
                {(node.online || down) && (
                  <circle cx={px} cy={py} r={(isActive ? 9 : 6.2) * s} fill={col} fillOpacity={isActive ? 0.24 : 0.14} />
                )}
                {(node.online || down) && (
                  <circle
                    cx={px}
                    cy={py}
                    r={(isActive ? 6.8 : 4.8) * s}
                    fill="none"
                    stroke={col}
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                    className="beacon-ring"
                  />
                )}
                {/* Avionics target-lock reticle when hovered or linked from card below */}
                {isActive && (
                  <g className="pointer-events-none" stroke="var(--cyan)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" fill="none">
                    <circle cx={px} cy={py} r={10.5 * s} strokeDasharray="3 3" strokeOpacity="0.9" />
                    <line x1={px - 14 * s} y1={py} x2={px - 8 * s} y2={py} />
                    <line x1={px + 8 * s} y1={py} x2={px + 14 * s} y2={py} />
                    <line x1={px} y1={py - 14 * s} x2={px} y2={py - 8 * s} />
                    <line x1={px} y1={py + 8 * s} x2={px} y2={py + 14 * s} />
                  </g>
                )}
                <circle
                  cx={px}
                  cy={py}
                  r={(isActive ? 4.6 : 3.4) * s}
                  fill={col}
                  stroke="var(--surface-solid)"
                  strokeWidth="1.3"
                  vectorEffect="non-scaling-stroke"
                />
                {showTag && (
                  <g className="pointer-events-none" opacity={isActive ? 1 : 0.9}>
                    <rect
                      x={px + dx}
                      y={py + dy}
                      width={52 * s}
                      height={15 * s}
                      rx={3 * s}
                      fill="var(--surface-solid)"
                      fillOpacity="0.93"
                      stroke={isActive ? "var(--cyan)" : col}
                      strokeOpacity={isActive ? 0.95 : 0.52}
                      strokeWidth={isActive ? 1.3 : 0.8}
                      vectorEffect="non-scaling-stroke"
                    />
                    <text
                      x={px + dx + 4 * s}
                      y={py + dy + 10.6 * s}
                      fill="var(--fg)"
                      fontSize={8.8 * s}
                      className="font-mono-tech tnum"
                    >
                      {geo.code} {cpuText}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
        </svg>

        {/* Floating Avionics HUD Tooltip on Beacon Hover OR Card Hover */}
        {activeBeacon && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 max-w-[290px] rounded-lg border border-[var(--cyan)]/60 bg-[var(--surface-solid)]/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
            <div className="flex items-center gap-1.5">
              <span className="font-mono-tech font-bold text-[var(--cyan)]">{activeBeacon.geo.code}</span>
              <CountryFlag code={activeBeacon.node.country} />
              <span className="truncate font-semibold">{activeBeacon.node.name}</span>
            </div>
            {activeBeacon.node.metrics ? (
              <div className="font-mono-tech tnum mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--muted)]">
                <span>CPU {activeBeacon.node.metrics.cpu.toFixed(1)}%</span>
                <span>RAM {percent(activeBeacon.node.metrics.mem_used, activeBeacon.node.metrics.mem_total).toFixed(0)}%</span>
                <span className="text-[var(--green)]">▼ {rate(activeBeacon.node.metrics.net_rx)}</span>
                <span className="text-[var(--cyan)]">▲ {rate(activeBeacon.node.metrics.net_tx)}</span>
              </div>
            ) : (
              <div className="font-mono-tech mt-1 text-[11px] text-[var(--rose)]">
                {!activeBeacon.node.online && deployed(activeBeacon.node)
                  ? `SIGNAL LOST · ${uptime(sinceSeen(activeBeacon.node))}`
                  : "STANDBY · 等待首次上报"}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Telemetry Legend */}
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
        <span className="opacity-75">WGS84 · GREAT-CIRCLE ARCS</span>
      </div>
    </div>
  )
}
