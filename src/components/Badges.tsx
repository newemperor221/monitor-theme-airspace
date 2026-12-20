import type { CSSProperties } from "react"
import {
  siAlmalinux,
  siAlpinelinux,
  siArchlinux,
  siCentos,
  siDebian,
  siFedora,
  siLinux,
  siOpensuse,
  siOpenwrt,
  siRedhat,
  siRockylinux,
  siUbuntu,
  type SimpleIcon,
} from "simple-icons"

import type { Node } from "@/lib/api"
import { daysUntil, deployed, FOREVER, osName, sinceSeen, uptime } from "@/lib/format"
import { resolveGeo } from "@/lib/geo"

const FLAGS = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("/node_modules/country-flag-icons/3x2/*.svg", {
      query: "?url",
      import: "default",
      eager: true,
    }),
  ).map(([p, url]) => [p.match(/([\w-]+)\.svg$/)![1], url]),
)

const DISTROS: [string, SimpleIcon][] = [
  ["debian", siDebian],
  ["raspbian", siDebian],
  ["ubuntu", siUbuntu],
  ["alpine", siAlpinelinux],
  ["centos", siCentos],
  ["rocky", siRockylinux],
  ["almalinux", siAlmalinux],
  ["red hat", siRedhat],
  ["fedora", siFedora],
  ["arch", siArchlinux],
  ["opensuse", siOpensuse],
  ["openwrt", siOpenwrt],
]

export function CountryFlag({ code, className = "h-3 w-[18px]" }: { code: string; className?: string }) {
  if (!code) return null
  const upper = code.toUpperCase()
  const src = FLAGS[upper]
  if (!src) {
    return (
      <span className="font-mono-tech inline-flex shrink-0 items-center rounded border border-[var(--line)] px-1 text-[10px] text-[var(--muted)]">
        {upper}
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={upper}
      title={upper}
      className={`${className} shrink-0 rounded-[2px] object-cover ring-1 ring-black/15 dark:ring-white/15`}
    />
  )
}

export function CallsignBadge({ node }: { node: Pick<Node, "name" | "country"> }) {
  const { code } = resolveGeo(node)
  return (
    <span
      className="font-mono-tech inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[11px] font-bold tracking-wider"
      style={{ backgroundColor: "color-mix(in srgb, var(--cyan) 14%, transparent)", color: "var(--cyan)" }}
    >
      {code}
    </span>
  )
}

export function OsIcon({ os }: { os: string }) {
  if (!os) return null
  const lower = os.toLowerCase()
  const icon = DISTROS.find(([k]) => lower.includes(k))?.[1] ?? siLinux
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      style={{ "--brand": `#${icon.hex}` } as CSSProperties}
      className="size-3 shrink-0 fill-[var(--brand)] dark:fill-[color-mix(in_srgb,var(--brand)_65%,white)]"
    >
      <title>{osName(os)}</title>
      <path d={icon.path} />
    </svg>
  )
}

export function StatusPill({ node, compact = false }: { node: Node; compact?: boolean }) {
  const down = !node.online && deployed(node)
  const fresh = node.online && !node.metrics
  const downSec = sinceSeen(node)

  const color = down ? "var(--rose)" : fresh ? "var(--amber)" : node.online ? "var(--green)" : "var(--muted)"
  const label = down
    ? `${compact ? "OFF" : "SIGNAL LOST"} ${downSec >= 60 ? uptime(downSec) : ""}`
    : fresh
      ? compact
        ? "INIT"
        : "STANDBY"
      : node.online
        ? `${compact ? "" : "ONLINE · "}${node.metrics ? uptime(node.metrics.uptime) : ""}`
        : "未接入"

  return (
    <span
      className="font-mono-tech tnum inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-semibold"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
        color,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
      {label.trim()}
    </span>
  )
}

export function ExpiryTag({ node, verbose = false, pill = false }: { node: Node; verbose?: boolean; pill?: boolean }) {
  const days = node.expires_in !== undefined ? node.expires_in : daysUntil(node.expires_at)
  if (days === null) {
    return (
      <span className="font-mono-tech tnum text-[11px] text-[var(--muted)]" title="永不到期">
        {verbose ? `${FOREVER} 永不过期` : FOREVER}
      </span>
    )
  }
  const urgent = days <= 0
  const soon = days > 0 && days <= 7
  const color = urgent ? "var(--rose)" : soon ? "var(--amber)" : "var(--muted)"
  const text =
    days < 0
      ? verbose
        ? `已过期 ${-days} 天`
        : `-${-days}d`
      : days === 0
        ? "今日到期"
        : verbose
          ? `${days} 天后到期`
          : `${days}d`

  if (pill && (urgent || soon)) {
    return (
      <span
        className="font-mono-tech tnum inline-flex items-center rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
        style={{
          color,
          backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
        }}
      >
        {text}
      </span>
    )
  }

  return (
    <span className="font-mono-tech tnum text-[11px]" style={{ color }}>
      {text}
    </span>
  )
}
