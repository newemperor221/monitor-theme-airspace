import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { LayoutGrid, List, Moon, Search, Sun, Wrench, X } from "lucide-react"

import { NodeDetail } from "@/components/NodeDetail"
import { NodeStrip } from "@/components/NodeStrip"
import { NodeTable } from "@/components/NodeTable"
import { RadarMap } from "@/components/RadarMap"
import { SummaryRail } from "@/components/SummaryRail"
import { api, groupsOf, speedHistory, useNodes, type Me, type Node } from "@/lib/api"
import { DEFAULT_CONFIG, loadConfig, type AirspaceConfig } from "@/lib/config"

function useNodeRoute() {
  const read = () => {
    const match = location.pathname.match(/^\/node\/(\d+)/)
    const tab: "resources" | "latency" = location.hash === "#latency" ? "latency" : "resources"
    return { id: match ? Number(match[1]) : null, tab }
  }
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const sync = () => setRoute(read())
    addEventListener("popstate", sync)
    return () => removeEventListener("popstate", sync)
  }, [])
  const go = useCallback((next: number | null, tab: "resources" | "latency" = "resources") => {
    const path = next === null ? "/" : `/node/${next}${tab === "latency" ? "#latency" : ""}`
    if (`${location.pathname}${location.hash}` !== path) history.pushState({}, "", path)
    setRoute({ id: next, tab })
    scrollTo(0, 0)
  }, [])
  return [route.id, route.tab, go] as const
}

const DARK_MEDIA = matchMedia("(prefers-color-scheme: dark)")

/**
 * Only writes `localStorage.theme` when the visitor explicitly clicks the toggle,
 * so `/admin/` sharing the same origin is never pinned on page load.
 */
function useColorMode(defaultTheme: AirspaceConfig["default_theme"]) {
  const [saved, setSaved] = useState<string | null>(() => {
    try {
      return localStorage.getItem("theme")
    } catch {
      return null
    }
  })
  const systemDark = useSyncExternalStore(
    (notify) => {
      DARK_MEDIA.addEventListener("change", notify)
      return () => DARK_MEDIA.removeEventListener("change", notify)
    },
    () => DARK_MEDIA.matches,
  )

  const dark = saved ? saved === "dark" : defaultTheme === "system" ? systemDark : defaultTheme === "dark"

  useEffect(() => {
    const hold = document.createElement("style")
    hold.textContent = "*,*::before,*::after{transition:none!important}"
    document.head.appendChild(hold)
    document.documentElement.classList.toggle("dark", dark)
    void document.body.offsetWidth
    hold.remove()
  }, [dark])

  const toggle = () => {
    const next = dark ? "light" : "dark"
    try {
      localStorage.setItem("theme", next)
    } catch {
      // Storage disabled; choice lasts for this session.
    }
    setSaved(next)
  }

  return [dark, toggle] as const
}

function useUtcClock() {
  const [utc, setUtc] = useState(() => new Date().toISOString().slice(11, 19))
  useEffect(() => {
    const timer = setInterval(() => setUtc(new Date().toISOString().slice(11, 19)), 1000)
    return () => clearInterval(timer)
  }, [])
  return utc
}

const NOTO_CSS: Record<string, string> = {
  "noto-cn": "https://fonts.loli.net/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap",
  "noto-google": "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap",
}

function useCjkFont(choice: AirspaceConfig["cjk_font"]) {
  useEffect(() => {
    const href = NOTO_CSS[choice]
    const id = "airspace-cjk-font"
    const existing = document.getElementById(id) as HTMLLinkElement | null
    if (!href) {
      existing?.remove()
      document.documentElement.classList.remove("font-noto-sc")
      return
    }
    if (existing) {
      if (existing.href !== href) existing.href = href
    } else {
      const link = document.createElement("link")
      link.id = id
      link.rel = "stylesheet"
      link.href = href
      document.head.appendChild(link)
    }
    document.documentElement.classList.add("font-noto-sc")
  }, [choice])
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null)
  const [meError, setMeError] = useState("")
  const [config, setConfig] = useState<AirspaceConfig | null>(null)
  const effectiveConfig = config ?? DEFAULT_CONFIG

  const [dark, toggleDark] = useColorMode(effectiveConfig.default_theme)
  useCjkFont(effectiveConfig.cjk_font)
  const utc = useUtcClock()
  const { nodes, error, closed, wsLive } = useNodes()
  const [openId, openTab, go] = useNodeRoute()

  const [group, setGroup] = useState<string | null>(null)
  const [viewOverride, setViewOverride] = useState<"strips" | "table" | null>(null)
  const [search, setSearch] = useState("")

  const view = viewOverride ?? effectiveConfig.default_view

  const loadMe = useCallback(() => {
    return api<Me>("/me")
      .then((next) => {
        setMe(next)
        setMeError("")
      })
      .catch((e: Error) => setMeError(e.message))
  }, [])

  useEffect(() => {
    void loadMe()
    void loadConfig().then(setConfig)
  }, [loadMe])

  useEffect(() => {
    if (closed) void loadMe()
  }, [closed, loadMe])

  useEffect(() => {
    if (me && !me.public_page && !me.authed) location.href = "/admin/"
  }, [me])

  const sorted = useMemo(
    () => [...(nodes ?? [])].sort((a, b) => a.sort - b.sort || a.id - b.id),
    [nodes],
  )
  const selected = sorted.find((n) => n.id === openId) ?? null

  useEffect(() => {
    document.title = [selected?.name, me?.site_name || "Monitor"].filter(Boolean).join(" · ")
  }, [selected?.name, me?.site_name])

  if (!me) {
    return (
      <div className="airspace-backdrop grid min-h-svh place-items-center p-6 text-sm text-[var(--muted)]">
        {meError ? (
          <div className="space-y-3 text-center">
            <p role="alert">加载失败：{meError}</p>
            <button
              type="button"
              onClick={loadMe}
              className="font-mono-tech cursor-pointer rounded-md border border-[var(--cyan)] px-4 py-1.5 text-xs text-[var(--cyan)]"
            >
              重试连接
            </button>
          </div>
        ) : (
          <span className="font-mono-tech tracking-wider">ESTABLISHING TELEMETRY LINK…</span>
        )}
      </div>
    )
  }

  if (!me.public_page && !me.authed) return null

  const onlineCount = sorted.filter((n) => n.online).length

  return (
    <div className="airspace-backdrop min-h-svh flex flex-col">
      {/* Glass-Cockpit Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--surface-solid)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button type="button" onClick={() => go(null)} className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left group">
            <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden="true">
              <circle cx="14" cy="14" r="12" fill="none" stroke="var(--cyan)" strokeWidth="1.2" strokeOpacity="0.45" />
              <circle cx="14" cy="14" r="6.5" fill="none" stroke="var(--cyan)" strokeWidth="1" strokeDasharray="2 2" strokeOpacity="0.75" />
              <line x1="14" y1="2" x2="14" y2="26" stroke="var(--cyan)" strokeWidth="0.8" strokeOpacity="0.3" />
              <line x1="2" y1="14" x2="26" y2="14" stroke="var(--cyan)" strokeWidth="0.8" strokeOpacity="0.3" />
              <circle cx="14" cy="14" r="2.2" fill={wsLive ? "var(--green)" : "var(--amber)"} />
            </svg>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-bold tracking-tight group-hover:text-[var(--cyan)] sm:text-base">
                  {me.site_name || "Monitor"}
                </span>
                <span
                  className="font-mono-tech hidden rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wider sm:inline-block"
                  style={{ backgroundColor: "color-mix(in srgb, var(--cyan) 14%, transparent)", color: "var(--cyan)" }}
                >
                  AIRSPACE
                </span>
              </div>
              <div className="font-mono-tech tnum text-[11px] text-[var(--muted)]">
                {utc} UTC · {nodes ? `${onlineCount}/${sorted.length} ACTIVE` : "SYNCING"}
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href="/admin/"
              className="font-mono-tech inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--muted)] transition-colors hover:border-[var(--cyan)] hover:text-[var(--fg)]"
            >
              <Wrench className="size-3.5" />
              <span className="hidden sm:inline">{me.authed ? "进入后台" : "登录"}</span>
            </a>
            <button
              type="button"
              onClick={toggleDark}
              title={dark ? "切换日间航电模式" : "切换座舱暗夜模式"}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1.5 text-[var(--muted)] transition-colors hover:border-[var(--cyan)] hover:text-[var(--fg)]"
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Operations Deck */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6">
        {error && (
          <div
            role="alert"
            className="font-mono-tech rounded-lg border px-3 py-2 text-xs"
            style={{
              borderColor: "color-mix(in srgb, var(--rose) 45%, transparent)",
              backgroundColor: "color-mix(in srgb, var(--rose) 10%, transparent)",
              color: "var(--rose)",
            }}
          >
            ALERT // {error}
          </div>
        )}

        {openId !== null ? (
          !nodes ? (
            <div className="h-96 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--surface)]" />
          ) : selected ? (
            <NodeDetail
              node={selected}
              initialTab={openTab}
              historyDays={me.history_days ?? 7}
              config={effectiveConfig}
              onBack={() => go(null)}
            />
          ) : (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] py-16 text-center text-sm text-[var(--muted)]">
              节点不存在或未公开。
              <button type="button" onClick={() => go(null)} className="ml-2 cursor-pointer text-[var(--cyan)] underline">
                返回列表
              </button>
            </div>
          )
        ) : !nodes || !config ? (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--surface)]" />
            ))}
          </div>
        ) : (
          <FleetView
            nodes={sorted}
            group={group}
            search={search}
            view={view}
            config={effectiveConfig}
            onGroup={setGroup}
            onSearch={setSearch}
            onView={setViewOverride}
            onOpen={go}
          />
        )}
      </main>
    </div>
  )
}

function FleetView({
  nodes,
  group,
  search,
  view,
  config,
  onGroup,
  onSearch,
  onView,
  onOpen,
}: {
  nodes: Node[]
  group: string | null
  search: string
  view: "strips" | "table"
  config: AirspaceConfig
  onGroup: (g: string | null) => void
  onSearch: (q: string) => void
  onView: (v: "strips" | "table") => void
  onOpen: (id: number, tab?: "resources" | "latency") => void
}) {
  const groups = groupsOf(nodes)
  const ungrouped = nodes.filter((n) => !n.group).length
  const current = group === null || (group === "" ? ungrouped > 0 : groups.includes(group)) ? group : null
  const [highlightedId, setHighlightedId] = useState<number | null>(null)

  useEffect(() => {
    if (current !== group) onGroup(current)
  }, [current, group, onGroup])

  const groupNodes = current === null ? nodes : nodes.filter((n) => (n.group ?? "") === current)
  const q = search.trim().toLowerCase()
  const shown = q
    ? groupNodes.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          n.country.toLowerCase().includes(q) ||
          (n.group ?? "").toLowerCase().includes(q) ||
          (n.public_remark ?? "").toLowerCase().includes(q),
      )
    : groupNodes

  const tabs = [
    [null, "全部", nodes.length] as const,
    ...groups.map((g) => [g, g, nodes.filter((n) => n.group === g).length] as const),
    ...(ungrouped ? [["", "未分组", ungrouped] as const] : []),
  ]

  const speedNow = (speedHistory.get(current) ?? []).at(-1) ?? { rx: 0, tx: 0 }

  return (
    <div className="space-y-5">
      {/* Top Radar + Summary Deck */}
      {config.show_radar && config.show_summary ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:relative lg:col-span-8">
            <div className="lg:absolute lg:inset-0">
              <RadarMap
                nodes={shown}
                group={current}
                hubCountry={config.radar_hub_country}
                rxRate={speedNow.rx}
                txRate={speedNow.tx}
                fillHeight
                highlightedId={highlightedId}
                onHoverNode={setHighlightedId}
                onOpen={onOpen}
              />
            </div>
          </div>
          <div className="lg:col-span-4">
            <SummaryRail nodes={groupNodes} group={current} stacked onOpen={onOpen} />
          </div>
        </div>
      ) : config.show_radar ? (
        <RadarMap
          nodes={shown}
          group={current}
          hubCountry={config.radar_hub_country}
          rxRate={speedNow.rx}
          txRate={speedNow.tx}
          highlightedId={highlightedId}
          onHoverNode={setHighlightedId}
          onOpen={onOpen}
        />
      ) : config.show_summary ? (
        <SummaryRail nodes={groupNodes} group={current} stacked={false} onOpen={onOpen} />
      ) : null}

      {/* Sector Filter + Search + View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {groups.length > 0 ? (
          <div role="group" aria-label="分组" className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5">
            {tabs.map(([value, label, count]) => {
              const active = current === value
              return (
                <button
                  key={value === null ? "*" : `=${value}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onGroup(value)}
                  className={`font-mono-tech shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                    active
                      ? "border-[var(--cyan)] bg-[var(--cyan)]/15 font-semibold text-[var(--cyan)]"
                      : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {label} <span className="tnum opacity-75">{count}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          {/* Quick Filter */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="筛选节点 / 国家…"
              className="w-36 rounded-lg border border-[var(--line)] bg-[var(--surface)] py-1.5 pl-8 pr-7 text-xs outline-none transition-colors placeholder:text-[var(--muted)] focus:border-[var(--cyan)] sm:w-48"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearch("")}
                aria-label="清除筛选"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--muted)] hover:text-[var(--fg)]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Strips / Table Switcher */}
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => onView("strips")}
              title="应答机卡片视图"
              className={`cursor-pointer rounded-md p-1.5 transition-colors ${
                view === "strips" ? "bg-[var(--cyan)]/18 text-[var(--cyan)]" : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onView("table")}
              title="紧凑航迹表视图"
              className={`cursor-pointer rounded-md p-1.5 transition-colors ${
                view === "table" ? "bg-[var(--cyan)]/18 text-[var(--cyan)]" : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <List className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Node List */}
      {nodes.length === 0 ? (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] py-16 text-center text-sm text-[var(--muted)]">
          还没有节点
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] py-14 text-center text-xs text-[var(--muted)]">
          没有匹配 “{search}” 的节点
        </div>
      ) : view === "table" ? (
        <NodeTable nodes={shown} config={config} highlightedId={highlightedId} onHover={setHighlightedId} onOpen={onOpen} />
      ) : (
        <div
          key={current === null ? "*" : `=${current}`}
          className="grid items-stretch gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {shown.map((n) => (
            <NodeStrip
              key={n.id}
              node={n}
              config={config}
              highlighted={highlightedId === n.id}
              onHover={setHighlightedId}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </div>
  )
}
