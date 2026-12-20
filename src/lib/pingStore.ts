import { useEffect, useSyncExternalStore } from "react"

import { api, type NodeHistoryData } from "./api.ts"

export type ProbeSnapshot = {
  id: number
  name: string
  /** Recent representative RTT in ms, or null when the route is currently timing out. */
  latency: number | null
  /** Hub-calculated loss percentage across the 1-hour window (0 when no loss). */
  loss: number
}

export type NodePingSummary = {
  probes: ProbeSnapshot[]
  fetchedAt: number
  status: "ok" | "empty" | "error"
}

const MAX_CONCURRENT = 2
const TTL_OK_MS = 60_000
const TTL_EMPTY_MS = 300_000
const TTL_ERROR_MS = 60_000

const cache = new Map<number, NodePingSummary>()
const listeners = new Map<number, Set<() => void>>()
const activeWatchers = new Map<number, number>()
const queue: number[] = []
const queuedOrRunning = new Set<number>()
let running = 0
let refreshTimer: ReturnType<typeof setInterval> | null = null

function notify(id: number) {
  listeners.get(id)?.forEach((fn) => fn())
}

/**
 * Summarizes a 1-hour `/metrics?series=ping` payload into one concise snapshot
 * per probe, keeping the hub's exact window `loss` and detecting recent outages.
 */
export function summarizePing(data: NodeHistoryData): ProbeSnapshot[] {
  const probeEntries = Object.entries(data.probes ?? {})
    .map(([k, name]) => [Number(k), name] as const)
    .filter(([id]) => Number.isFinite(id))
    .sort((a, b) => a[0] - b[0])

  const ids =
    probeEntries.length > 0
      ? probeEntries.map(([id]) => id)
      : [...new Set((data.ping ?? []).map((p) => p.task_id))].sort((a, b) => a - b)

  return ids.map((id) => {
    const pts = (data.ping ?? []).filter((p) => p.task_id === id).sort((a, b) => a.ts - b.ts)
    // Inspect the latest 3 buckets to reflect current reachability; fall back to
    // the median of the last 5 answered buckets to smooth single-sample jitter.
    const recent = pts.slice(-3)
    const recentAnswered = recent.map((p) => p.latency).filter((v): v is number => v !== null)
    let latency: number | null = null
    if (recentAnswered.length > 0) {
      const tail = pts
        .slice(-5)
        .map((p) => p.latency)
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b)
      latency = tail[tail.length >> 1]
    }
    return {
      id,
      name: data.probes?.[id] ?? `探测 ${id}`,
      latency,
      loss: data.loss?.[id] ?? 0,
    }
  })
}

export function latencyTone(ms: number | null, loss: number): string {
  if (ms === null || loss >= 10 || ms >= 260) return "var(--rose)"
  if (ms >= 160 || loss >= 2) return "var(--amber)"
  if (ms < 80) return "var(--green)"
  return "var(--cyan)"
}

function isStale(entry: NodePingSummary | undefined, now = Date.now()): boolean {
  if (!entry) return true
  const ttl = entry.status === "ok" ? TTL_OK_MS : entry.status === "empty" ? TTL_EMPTY_MS : TTL_ERROR_MS
  return now - entry.fetchedAt >= ttl
}

function enqueue(id: number) {
  if (queuedOrRunning.has(id)) return
  if (!isStale(cache.get(id))) return
  queuedOrRunning.add(id)
  queue.push(id)
  drain()
}

function drain() {
  if (typeof document !== "undefined" && document.hidden) return
  while (running < MAX_CONCURRENT && queue.length > 0) {
    const id = queue.shift()!
    // Skip nodes that scrolled away or unmounted before their turn
    if ((activeWatchers.get(id) ?? 0) <= 0) {
      queuedOrRunning.delete(id)
      continue
    }
    running++
    api<NodeHistoryData>(`/nodes/${id}/metrics?hours=1&points=60&series=ping`)
      .then((data) => {
        const probes = summarizePing(data)
        cache.set(id, {
          probes,
          fetchedAt: Date.now(),
          status: probes.length > 0 ? "ok" : "empty",
        })
      })
      .catch(() => {
        const prev = cache.get(id)
        cache.set(id, {
          probes: prev?.probes ?? [],
          fetchedAt: Date.now(),
          status: prev?.probes.length ? "ok" : "error",
        })
      })
      .finally(() => {
        running--
        queuedOrRunning.delete(id)
        notify(id)
        drain()
      })
  }
}

function ensureRefreshLoop() {
  if (refreshTimer || typeof window === "undefined") return
  refreshTimer = setInterval(() => {
    if (document.hidden) return
    for (const [id, count] of activeWatchers) {
      if (count > 0 && isStale(cache.get(id))) enqueue(id)
    }
  }, 15_000)
}

/**
 * Lazily fetches & caches 1-hour carrier ping snapshots for a visible online
 * node using a global 2-request concurrency cap so hubs are never overloaded.
 */
export function useNodePing(nodeId: number, enabled: boolean): NodePingSummary | null {
  const summary = useSyncExternalStore(
    (cb) => {
      let set = listeners.get(nodeId)
      if (!set) {
        set = new Set()
        listeners.set(nodeId, set)
      }
      set.add(cb)
      return () => {
        set!.delete(cb)
        if (set!.size === 0) listeners.delete(nodeId)
      }
    },
    () => cache.get(nodeId) ?? null,
  )

  useEffect(() => {
    if (!enabled) return
    activeWatchers.set(nodeId, (activeWatchers.get(nodeId) ?? 0) + 1)
    ensureRefreshLoop()
    enqueue(nodeId)
    return () => {
      const next = (activeWatchers.get(nodeId) ?? 1) - 1
      if (next <= 0) activeWatchers.delete(nodeId)
      else activeWatchers.set(nodeId, next)
    }
  }, [nodeId, enabled])

  return enabled ? summary : null
}
