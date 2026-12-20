import fs from "node:fs"
import path from "node:path"
import { feature, mesh } from "topojson-client"

const PROJECT = path.resolve(import.meta.dirname, "..")
const WORLD_50M = JSON.parse(
  fs.readFileSync(path.join(PROJECT, "node_modules/world-atlas/countries-50m.json"), "utf8"),
)
const LAND_50M = JSON.parse(
  fs.readFileSync(path.join(PROJECT, "node_modules/world-atlas/land-50m.json"), "utf8"),
)

const W = 1000
const H = 450
const LAT_MAX = 78
const LAT_MIN = -56

function proj(lon, lat) {
  const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat))
  const x = ((lon + 180) / 360) * W
  const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * H
  return [x, y]
}

/** Ramer-Douglas-Peucker simplification in projected pixel space. */
function simplify(pts, tol) {
  if (pts.length <= 2) return pts
  const tolSq = tol * tol
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]

  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = pts[a]
    const [bx, by] = pts[b]
    const dx = bx - ax
    const dy = by - ay
    const lenSq = dx * dx + dy * dy
    let maxDistSq = 0
    let idx = -1

    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]
      let distSq
      if (lenSq === 0) {
        distSq = (px - ax) ** 2 + (py - ay) ** 2
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
        const projX = ax + t * dx
        const projY = ay + t * dy
        distSq = (px - projX) ** 2 + (py - projY) ** 2
      }
      if (distSq > maxDistSq) {
        maxDistSq = distSq
        idx = i
      }
    }
    if (maxDistSq > tolSq && idx !== -1) {
      keep[idx] = 1
      stack.push([a, idx], [idx, b])
    }
  }

  const out = []
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i])
  return out
}

const fmt = (n) => Math.round(n * 10) / 10

function ringArea(pts) {
  let a = 0
  for (let i = 0; i < pts.length - 1; i++) {
    a += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]
  }
  return Math.abs(a) / 2
}

function ringToPath(coords, tol, minArea) {
  // Drop Antarctica & southern ice shelves below -55.5 deg
  const avgLat = coords.reduce((s, c) => s + c[1], 0) / coords.length
  if (avgLat < -55.5) return ""

  // Split at antimeridian jumps (> 180 deg lon) just in case
  const pts = coords.map(([lon, lat]) => proj(lon, lat))
  const simp = simplify(pts, tol)
  if (simp.length < 4) return ""
  if (ringArea(simp) < minArea) return ""

  let d = `M${fmt(simp[0][0])},${fmt(simp[0][1])}`
  for (let i = 1; i < simp.length; i++) {
    // Skip antimeridian seam jumps
    if (Math.abs(simp[i][0] - simp[i - 1][0]) > W * 0.5) {
      d += `M${fmt(simp[i][0])},${fmt(simp[i][1])}`
    } else {
      d += `L${fmt(simp[i][0])},${fmt(simp[i][1])}`
    }
  }
  return d + "Z"
}

function lineToPath(coords, tol) {
  const out = []
  let seg = []
  const flush = () => {
    if (seg.length >= 2) {
      const simp = simplify(seg, tol)
      if (simp.length >= 2) {
        let d = `M${fmt(simp[0][0])},${fmt(simp[0][1])}`
        for (let i = 1; i < simp.length; i++) d += `L${fmt(simp[i][0])},${fmt(simp[i][1])}`
        out.push(d)
      }
    }
    seg = []
  }

  for (let i = 0; i < coords.length; i++) {
    const [lon, lat] = coords[i]
    if (lat < -55.5) {
      flush()
      continue
    }
    const p = proj(lon, lat)
    if (seg.length && Math.abs(p[0] - seg[seg.length - 1][0]) > W * 0.5) {
      flush()
    }
    seg.push(p)
  }
  flush()
  return out.join("")
}

// 1. High-definition Natural Earth 50m land polygons (coastlines + islands)
const landGeo = feature(LAND_50M, LAND_50M.objects.land)
const landParts = []
for (const geom of landGeo.type === "FeatureCollection" ? landGeo.features.map((f) => f.geometry) : [landGeo.geometry]) {
  const polys = geom.type === "MultiPolygon" ? geom.coordinates : [geom.coordinates]
  for (const poly of polys) {
    // outer ring + any interior lake/sea holes if large enough
    for (const [idx, ring] of poly.entries()) {
      const p = ringToPath(ring, 0.45, idx === 0 ? 1.2 : 8)
      if (p) landParts.push(p)
    }
  }
}

// 2. Internal country borders from Natural Earth 50m
const bordersGeo = mesh(WORLD_50M, WORLD_50M.objects.countries, (a, b) => a !== b)
const borderParts = []
for (const line of bordersGeo.coordinates) {
  const p = lineToPath(line, 0.55)
  if (p) borderParts.push(p)
}

const landPath = landParts.join("")
const bordersPath = borderParts.join("")

const outPath = path.join(PROJECT, "src/lib/worldMapData.ts")
const content = `// Auto-generated from Natural Earth 50m (world-atlas) via scripts/gen-world-map.mjs
// Projection: Equirectangular tuned to 34°N (1000 x 450, lon [-180..180], lat [-56..78])

export const MAP_WIDTH = ${W}
export const MAP_HEIGHT = ${H}
export const MAP_LAT_MAX = ${LAT_MAX}
export const MAP_LAT_MIN = ${LAT_MIN}

export const WORLD_LAND_PATH = ${JSON.stringify(landPath)}

export const WORLD_BORDERS_PATH = ${JSON.stringify(bordersPath)}
`

fs.writeFileSync(outPath, content, "utf8")
console.log("Generated src/lib/worldMapData.ts:", {
  landPolygons: landParts.length,
  landKB: (landPath.length / 1024).toFixed(1),
  borderSegments: borderParts.length,
  bordersKB: (bordersPath.length / 1024).toFixed(1),
  totalKB: (content.length / 1024).toFixed(1),
})
