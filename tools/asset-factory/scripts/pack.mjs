// Asset Optimisation Engineer: wraps meshoptimizer's gltfpack (MIT, WebAssembly build from npm).
// usage: node scripts/pack.mjs in.glb out.glb [simplifyRatio]
// Keeps node names (LOD nodes), material names (shared library lookup), extras (metadata,
// collision, LOD distances) and custom vertex attributes (_SWAY for wind).
import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const cli = path.join(here, '..', 'node_modules', 'gltfpack', 'cli.js')
const [src, dst, simplify] = process.argv.slice(2)
const args = ['-i', src, '-o', dst, '-cc', '-kn', '-km', '-ke', '-kv', '-vp', '14', '-vtf']  // float UVs: texture transforms are dropped when the game swaps in library materials
if (simplify) args.push('-si', String(simplify))
const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })
if (r.status !== 0) {
  console.error(r.stdout + r.stderr)
  console.log(JSON.stringify({ ok: false, error: (r.stderr || r.stdout).slice(-400) }))
  process.exit(1)
}
const kb = (f) => Math.round(statSync(f).size / 102.4) / 10
console.log(JSON.stringify({ ok: true, out: path.resolve(dst), kb: kb(dst), raw_kb: kb(src), log: r.stdout.trim().slice(-300) }))
