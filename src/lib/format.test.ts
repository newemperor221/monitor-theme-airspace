import assert from "node:assert/strict"
import { axisTop, bytes, cycle, despike, money, pair, rateAxis, shortCycle, timeTicks, windows, withGaps } from "./format.ts"

assert.equal(bytes(0), "0 B")
assert.equal(bytes(0.5), "0 B")
assert.equal(bytes(1024), "1.00 KB")
assert.equal(bytes(1000, undefined, 1000), "1.00 KB")
assert.equal(pair(512 * 1024 ** 2, 1024 ** 3), "512 MB / 1.00 GB")
assert.equal(pair(2.5 * 1024 ** 3, 8 * 1024 ** 3), "2.5 / 8.0 GB")

assert.equal(cycle("monthly"), "月付")
assert.equal(cycle("once"), "一次性")
assert.equal(cycle("18m"), "18个月付")
assert.equal(cycle("60m"), "5年付")
assert.equal(shortCycle("monthly"), "月")
assert.equal(shortCycle("quarterly"), "季")
assert.equal(shortCycle("once"), "一次")
assert.equal(shortCycle("24m"), "2年")

assert.ok(money(29.9, "CNY").includes("29.9"))
assert.equal(money(10, "INVALID"), "INVALID 10.00")

assert.deepEqual(
  windows(30).map((w) => w.hours),
  [1, 6, 24, 168, 720],
)
assert.deepEqual(
  windows(7).map((w) => w.hours),
  [1, 6, 24, 168],
)

assert.equal(axisTop(0.4, 4, 100), 4)
assert.equal(axisTop(65, 4, 100), 80)
assert.equal(axisTop(99, 4, 100), 100)

const rAxis = rateAxis(1024, 50 * 1024 ** 2)
assert.ok(rAxis.domain[0] <= 1024)
assert.ok(rAxis.domain[1] >= 50 * 1024 ** 2)

const gapped = withGaps([{ ts: 60 }, { ts: 120 }, { ts: 180 }, { ts: 1200 }, { ts: 1260 }])
assert.equal(gapped.includes(null), true)

const cleaned = despike([40, 41, 40, 999, 42, 40, 41], 7)
assert.ok((cleaned[3] ?? 999) < 50)

const ticks = timeTicks(1_700_000_000_000, 1_700_021_600_000)
assert.ok(ticks.length >= 2)

console.log("format.test.ts passed")
