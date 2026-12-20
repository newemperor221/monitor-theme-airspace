import assert from "node:assert/strict"
import { latencyTone, summarizePing } from "./pingStore.ts"

const summary = summarizePing({
  metrics: [],
  probes: { "1": "电信", "2": "联通", "3": "移动" },
  loss: { "3": 4.2 },
  ping: [
    { task_id: 1, ts: 100, latency: 56 },
    { task_id: 1, ts: 160, latency: 58 },
    { task_id: 1, ts: 220, latency: 62 },
    { task_id: 2, ts: 100, latency: 40 },
    { task_id: 2, ts: 160, latency: null },
    { task_id: 2, ts: 220, latency: null },
    { task_id: 2, ts: 280, latency: null },
    { task_id: 3, ts: 100, latency: 72 },
    { task_id: 3, ts: 160, latency: 78 },
  ],
})

assert.equal(summary.length, 3)
assert.equal(summary[0].name, "电信")
assert.equal(summary[0].latency, 58)
assert.equal(summary[0].loss, 0)
// Last 3 buckets of probe 2 were all null -> treated as timing out
assert.equal(summary[1].latency, null)
assert.equal(summary[2].loss, 4.2)

assert.equal(latencyTone(42, 0), "var(--green)")
assert.equal(latencyTone(120, 0), "var(--cyan)")
assert.equal(latencyTone(190, 0), "var(--amber)")
assert.equal(latencyTone(55, 12), "var(--rose)")
assert.equal(latencyTone(null, 0), "var(--rose)")

console.log("pingStore.test.ts passed")
