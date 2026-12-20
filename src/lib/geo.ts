/**
 * City-aware and ISO-country geographic resolver for the Airspace radar map.
 * Matches city keywords in the node name (CN & EN) first so multiple VPS nodes
 * in the same country (e.g. LA / San Jose / Dallas / New York) fan out to their
 * real coordinates with authentic 3-letter IATA/avionics callsigns.
 */

export type GeoFix = {
  lon: number
  lat: number
  code: string
  /** True when the node has a valid map location (false for local LAN nodes with no country). */
  mapped: boolean
}

type CityRule = {
  match: RegExp
  lon: number
  lat: number
  code: string
}

const CITIES: CityRule[] = [
  // East Asia
  { match: /东京|tokyo|nrt|tyo/i, lon: 139.69, lat: 35.69, code: "NRT" },
  { match: /大阪|osaka|kix|osa/i, lon: 135.5, lat: 34.69, code: "KIX" },
  { match: /香港|hong\s*kong|hkg/i, lon: 114.17, lat: 22.32, code: "HKG" },
  { match: /台北|台湾|taipei|taiwan|tpe/i, lon: 121.56, lat: 25.03, code: "TPE" },
  { match: /首尔|韩国|seoul|icn|sel/i, lon: 126.98, lat: 37.57, code: "ICN" },
  { match: /新加坡|singapore|sin|sgp/i, lon: 103.82, lat: 1.35, code: "SIN" },
  { match: /上海|shanghai|sha|pvg/i, lon: 121.47, lat: 31.23, code: "SHA" },
  { match: /北京|beijing|pek|bjs/i, lon: 116.4, lat: 39.9, code: "PEK" },
  { match: /广州|深圳|guangzhou|shenzhen|can|szx/i, lon: 113.26, lat: 23.13, code: "CAN" },
  { match: /成都|重庆|chengdu|ctu/i, lon: 104.07, lat: 30.67, code: "CTU" },
  { match: /杭州|南京|hangzhou|hgh/i, lon: 120.15, lat: 30.27, code: "HGH" },
  // SE / South / West Asia
  { match: /吉隆坡|kuala\s*lumpur|kul/i, lon: 101.69, lat: 3.14, code: "KUL" },
  { match: /曼谷|bangkok|bkk/i, lon: 100.5, lat: 13.76, code: "BKK" },
  { match: /胡志明|河内|vietnam|sgn|han/i, lon: 106.66, lat: 10.78, code: "SGN" },
  { match: /雅加达|jakarta|cgk/i, lon: 106.85, lat: -6.21, code: "CGK" },
  { match: /马尼拉|manila|mnl/i, lon: 120.98, lat: 14.6, code: "MNL" },
  { match: /孟买|mumbai|bom/i, lon: 72.88, lat: 19.08, code: "BOM" },
  { match: /新德里|班加罗尔|delhi|bangalore|blr|del/i, lon: 77.21, lat: 28.61, code: "DEL" },
  { match: /迪拜|dubai|dxb/i, lon: 55.27, lat: 25.2, code: "DXB" },
  { match: /伊斯坦布尔|istanbul|ist/i, lon: 28.98, lat: 41.01, code: "IST" },
  // Americas
  { match: /洛杉矶|los\s*angeles|\blax\b|\bla\b/i, lon: -118.24, lat: 34.05, code: "LAX" },
  { match: /圣何塞|硅谷|旧金山|san\s*jose|silicon|san\s*francisco|sjc|sfo/i, lon: -121.89, lat: 37.34, code: "SJC" },
  { match: /西雅图|seattle|sea/i, lon: -122.33, lat: 47.61, code: "SEA" },
  { match: /达拉斯|dallas|dfw/i, lon: -96.8, lat: 32.78, code: "DFW" },
  { match: /芝加哥|chicago|ord/i, lon: -87.63, lat: 41.88, code: "ORD" },
  { match: /纽约|新泽西|new\s*york|newark|jfk|ewr|nyc/i, lon: -74.01, lat: 40.71, code: "JFK" },
  { match: /迈阿密|miami|mia/i, lon: -80.19, lat: 25.76, code: "MIA" },
  { match: /亚特兰大|atlanta|atl/i, lon: -84.39, lat: 33.75, code: "ATL" },
  { match: /弗吉尼亚|阿什本|华盛顿|ashburn|virginia|iad/i, lon: -77.49, lat: 39.04, code: "IAD" },
  { match: /凤凰城|phoenix|phx/i, lon: -112.07, lat: 33.45, code: "PHX" },
  { match: /丹佛|denver|den/i, lon: -104.99, lat: 39.74, code: "DEN" },
  { match: /多伦多|toronto|yyz/i, lon: -79.38, lat: 43.65, code: "YYZ" },
  { match: /温哥华|vancouver|yvr/i, lon: -123.12, lat: 49.28, code: "YVR" },
  { match: /蒙特利尔|montreal|yul/i, lon: -73.57, lat: 45.5, code: "YUL" },
  { match: /圣保罗|sao\s*paulo|gru/i, lon: -46.63, lat: -23.55, code: "GRU" },
  { match: /墨西哥|mexico|mex/i, lon: -99.13, lat: 19.43, code: "MEX" },
  // Europe
  { match: /法兰克福|frankfurt|fra/i, lon: 8.68, lat: 50.11, code: "FRA" },
  { match: /纽伦堡|慕尼黑|柏林|nuremberg|munich|berlin|muc|ber/i, lon: 11.58, lat: 48.14, code: "MUC" },
  { match: /阿姆斯特丹|amsterdam|ams/i, lon: 4.9, lat: 52.37, code: "AMS" },
  { match: /伦敦|london|lhr|lon/i, lon: -0.12, lat: 51.51, code: "LHR" },
  { match: /巴黎|paris|cdg/i, lon: 2.35, lat: 48.86, code: "CDG" },
  { match: /赫尔辛基|helsinki|hel/i, lon: 24.94, lat: 60.17, code: "HEL" },
  { match: /斯德哥尔摩|stockholm|arn/i, lon: 18.07, lat: 59.33, code: "ARN" },
  { match: /华沙|warsaw|waw/i, lon: 21.01, lat: 52.23, code: "WAW" },
  { match: /苏黎世|zurich|zrh/i, lon: 8.54, lat: 47.37, code: "ZRH" },
  { match: /维也纳|vienna|vie/i, lon: 16.37, lat: 48.21, code: "VIE" },
  { match: /米兰|罗马|milan|rome|mxp/i, lon: 9.19, lat: 45.46, code: "MXP" },
  { match: /马德里|madrid|mad/i, lon: -3.7, lat: 40.42, code: "MAD" },
  { match: /都柏林|dublin|dub/i, lon: -6.26, lat: 53.35, code: "DUB" },
  { match: /卢森堡|luxembourg|lux/i, lon: 6.13, lat: 49.61, code: "LUX" },
  { match: /布加勒斯特|bucharest|otp/i, lon: 26.1, lat: 44.43, code: "OTP" },
  { match: /莫斯科|moscow|svo|mow/i, lon: 37.62, lat: 55.76, code: "MOW" },
  { match: /圣彼得堡|petersburg|led/i, lon: 30.31, lat: 59.93, code: "LED" },
  // Oceania & Africa
  { match: /悉尼|sydney|syd/i, lon: 151.21, lat: -33.87, code: "SYD" },
  { match: /墨尔本|melbourne|mel/i, lon: 144.96, lat: -37.81, code: "MEL" },
  { match: /奥克兰|auckland|akl/i, lon: 174.76, lat: -36.85, code: "AKL" },
  { match: /约翰内斯堡|johannesburg|jnb/i, lon: 28.05, lat: -26.2, code: "JNB" },
]

/** ISO 3166-1 alpha-2 fallback coordinates & default avionics code. */
const COUNTRIES: Record<string, [number, number, string]> = {
  CN: [116.4, 35.8, "CHN"],
  HK: [114.17, 22.32, "HKG"],
  TW: [121.56, 25.03, "TPE"],
  MO: [113.54, 22.2, "MFM"],
  JP: [139.69, 35.69, "TYO"],
  KR: [126.98, 37.57, "SEL"],
  SG: [103.82, 1.35, "SIN"],
  MY: [101.69, 3.14, "KUL"],
  TH: [100.5, 13.76, "BKK"],
  VN: [106.66, 10.78, "SGN"],
  ID: [106.85, -6.21, "CGK"],
  PH: [120.98, 14.6, "MNL"],
  IN: [77.21, 22.5, "IND"],
  AE: [55.27, 25.2, "DXB"],
  SA: [46.68, 24.71, "RUH"],
  IL: [34.78, 32.09, "TLV"],
  TR: [28.98, 41.01, "IST"],
  KZ: [71.45, 51.16, "NQZ"],
  US: [-98.5, 39.8, "USA"],
  CA: [-106.3, 56.1, "CAN"],
  MX: [-99.13, 19.43, "MEX"],
  BR: [-46.63, -23.55, "GRU"],
  AR: [-58.38, -34.6, "EZE"],
  CL: [-70.65, -33.45, "SCL"],
  CO: [-74.07, 4.71, "BOG"],
  GB: [-0.12, 51.51, "LON"],
  IE: [-6.26, 53.35, "DUB"],
  DE: [10.45, 51.16, "FRA"],
  NL: [4.9, 52.37, "AMS"],
  FR: [2.35, 48.86, "PAR"],
  CH: [8.54, 47.37, "ZRH"],
  AT: [16.37, 48.21, "VIE"],
  BE: [4.35, 50.85, "BRU"],
  LU: [6.13, 49.61, "LUX"],
  IT: [12.5, 42.8, "MIL"],
  ES: [-3.7, 40.42, "MAD"],
  PT: [-9.14, 38.72, "LIS"],
  PL: [21.01, 52.23, "WAW"],
  CZ: [14.44, 50.08, "PRG"],
  HU: [19.04, 47.5, "BUD"],
  RO: [26.1, 44.43, "OTP"],
  BG: [23.32, 42.7, "SOF"],
  GR: [23.73, 37.98, "ATH"],
  SE: [18.07, 59.33, "ARN"],
  NO: [10.75, 59.91, "OSL"],
  FI: [24.94, 60.17, "HEL"],
  DK: [12.57, 55.68, "CPH"],
  IS: [-21.94, 64.15, "KEF"],
  EE: [24.75, 59.44, "TLL"],
  LV: [24.11, 56.95, "RIX"],
  LT: [25.28, 54.69, "VNO"],
  UA: [30.52, 50.45, "IEV"],
  RU: [37.62, 55.76, "MOW"],
  MD: [28.86, 47.01, "KIV"],
  RS: [20.45, 44.82, "BEG"],
  AU: [151.21, -33.87, "SYD"],
  NZ: [174.76, -36.85, "AKL"],
  ZA: [28.05, -26.2, "JNB"],
  EG: [31.24, 30.04, "CAI"],
  NG: [3.38, 6.52, "LOS"],
  KE: [36.82, -1.29, "NBO"],
}

export const HUB_ANCHORS: Record<string, [number, number] | null> = {
  CN: [116.4, 34.5],
  US: [-98.5, 39.8],
  DE: [8.68, 50.11],
  NONE: null,
}

export function resolveGeo(node: { name: string; country: string }): GeoFix {
  const cc = (node.country || "").trim().toUpperCase()
  for (const rule of CITIES) {
    if (rule.match.test(node.name)) {
      return { lon: rule.lon, lat: rule.lat, code: rule.code, mapped: true }
    }
  }
  const fallback = COUNTRIES[cc]
  if (fallback) {
    return { lon: fallback[0], lat: fallback[1], code: fallback[2], mapped: true }
  }
  if (cc) {
    return { lon: 0, lat: 20, code: cc.slice(0, 3), mapped: false }
  }
  return { lon: 0, lat: 0, code: "LAN", mapped: false }
}

/** Equirectangular projection into a 1000 x 400 SVG radar viewport. */
export function project(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * 1000
  const y = ((76 - lat) / 132) * 400
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
}

export type PlacedBeacon<T> = {
  node: T
  geo: GeoFix
  x: number
  y: number
  /** Slightly nudged dot coordinate if multiple nodes share the exact same city. */
  px: number
  py: number
  /** Label box offset from (px, py) to keep radar tags legible. */
  dx: number
  dy: number
}

/**
 * Places beacons on the 1000x400 radar canvas, gently fanning out stacked nodes
 * sharing identical coordinates (e.g. multiple HK or US-LA machines) in a small
 * deterministic spiral so every node remains individually clickable.
 */
export function layoutBeacons<T extends { id: number; name: string; country: string }>(nodes: T[]): PlacedBeacon<T>[] {
  const raw = nodes
    .map((node) => {
      const geo = resolveGeo(node)
      const [x, y] = project(geo.lon, geo.lat)
      return { node, geo, x, y }
    })
    .filter((b) => b.geo.mapped)

  // Group nodes within 4px of each other and fan out dots slightly
  const placed: PlacedBeacon<T>[] = []
  const clusters: { cx: number; cy: number; items: typeof raw }[] = []
  for (const item of raw) {
    const found = clusters.find((c) => Math.hypot(c.cx - item.x, c.cy - item.y) < 6)
    if (found) found.items.push(item)
    else clusters.push({ cx: item.x, cy: item.y, items: [item] })
  }

  for (const cluster of clusters) {
    const count = cluster.items.length
    cluster.items.forEach((item, idx) => {
      let px = item.x
      let py = item.y
      if (count > 1) {
        const angle = (idx / count) * Math.PI * 2 - Math.PI / 4
        const radius = count === 2 ? 7.5 : 10
        px = Math.max(24, Math.min(976, item.x + Math.cos(angle) * radius))
        py = Math.max(18, Math.min(382, item.y + Math.sin(angle) * radius))
      }
      // Choose non-overlapping label side based on quadrant
      const rightEdge = px > 900
      const dx = rightEdge ? -56 : 8
      const dy = -8
      placed.push({ ...item, px: Math.round(px * 10) / 10, py: Math.round(py * 10) / 10, dx, dy })
    })
  }

  return placed
}
