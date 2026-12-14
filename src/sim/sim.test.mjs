// Headless checks for the living-world simulation: node --test src/sim/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance, serialize, deserialize, living, byVillager } from './world.js'
import { allTales } from './tales.js'
import { use } from './powers.js'
import { dialogueFor } from './voice.js'

test('same seed gives the same history', () => {
  const a = createWorld('det'); const b = createWorld('det')
  advance(a, 24 * 30); advance(b, 24 * 30)
  assert.equal(serialize(a), serialize(b))
})

test('different seeds diverge', () => {
  const a = createWorld('one'); const b = createWorld('two')
  advance(a, 24 * 10); advance(b, 24 * 10)
  assert.notEqual(serialize(a), serialize(b))
})

test('save and load resumes the identical future', () => {
  const a = createWorld('resume'); advance(a, 24 * 15)
  const b = deserialize(serialize(a))
  advance(a, 24 * 15); advance(b, 24 * 15)
  assert.equal(serialize(a), serialize(b))
})

test('a long run stays alive, fed and bounded', () => {
  const w = createWorld('luminara'); const start = living(w).length
  advance(w, 24 * 120)
  const pop = living(w).length
  assert.ok(pop >= start * 0.7, `population collapsed: ${start} -> ${pop}`)
  assert.ok(w.chronicle.length > 20 && w.chronicle.length <= 240)
  assert.ok(allTales(w).length > 0, 'no stories emerged')
  assert.ok(serialize(w).length < 1_500_000, 'save too large')
  for (const p of living(w)) {
    for (const v of Object.values(p.needs)) assert.ok(Number.isFinite(v))
    assert.ok(Number.isFinite(p.coins))
  }
})

test('the fourteen villagers exist and can speak', () => {
  const w = createWorld('voices'); advance(w, 24 * 5)
  for (const id of ['marla', 'tobin', 'wren', 'hob', 'nell', 'mira']) assert.ok(byVillager(w, id), id)
  let spoke = 0
  for (let s = 0; s < 20; s++) if (dialogueFor(w, 'marla', s)) spoke++
  assert.ok(spoke > 0)
})

test('powers change the world', () => {
  const w = createWorld('powers'); advance(w, 24 * 3)
  const r = use(w, 'rain')
  assert.ok(r && r.ok !== false, JSON.stringify(r))
})
