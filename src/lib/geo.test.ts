import assert from "node:assert/strict"
import { layoutBeacons, resolveGeo } from "./geo.ts"

const lax = resolveGeo({ name: "洛杉矶 · CN2 GIA", country: "US" })
assert.equal(lax.code, "LAX")
assert.equal(lax.mapped, true)

const jfk = resolveGeo({ name: "New York VPS", country: "US" })
assert.equal(jfk.code, "JFK")
assert.ok(jfk.lon > lax.lon)

const fallback = resolveGeo({ name: "My Server", country: "SE" })
assert.equal(fallback.code, "ARN")
assert.equal(fallback.mapped, true)

const lan = resolveGeo({ name: "书房软路由", country: "" })
assert.equal(lan.code, "LAN")
assert.equal(lan.mapped, false)

const placed = layoutBeacons([
  { id: 1, name: "香港 · CMI", country: "HK" },
  { id: 2, name: "香港 · BGP", country: "HK" },
  { id: 3, name: "书房软路由", country: "" },
])
assert.equal(placed.length, 2)
assert.notEqual(`${placed[0].px},${placed[0].py}`, `${placed[1].px},${placed[1].py}`)

console.log("geo.test.ts passed")
