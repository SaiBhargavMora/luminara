// Imports downloaded audio into the game.
//   node tools/audio-import.mjs <folder-with-downloads> [--all]
// Looks up each asset of tools/audio-catalog.json (starter assets unless --all) in the
// folder (recursively; .zip files are unpacked first), converts it to Ogg Vorbis with
// ffmpeg (music and ambience loudness-normalised), copies it to public/audio and writes
// public/audio/manifest.json. Anything not found keeps its procedural fallback.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const [srcDir, flag] = process.argv.slice(2)
if (!srcDir) { console.error('usage: node tools/audio-import.mjs <downloads folder> [--all]'); process.exit(1) }
const root = path.resolve(import.meta.dirname, '..')
const outRoot = path.join(root, 'public/audio')
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'tools/audio-catalog.json'), 'utf8'))

// Unpack archives into a scratch folder next to them.
const scratch = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR || '/tmp'), 'lum-audio-'))
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
for (const f of walk(srcDir)) {
  if (/\.zip$/i.test(f)) execFileSync('unzip', ['-o', '-q', f, '-d', path.join(scratch, path.basename(f, '.zip'))])
}
const files = [...walk(srcDir), ...walk(scratch)]

const globRe = (g) => new RegExp('^' + g.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^}]+)\}/g, (_, a) => '(' + a.split(',').join('|') + ')').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i')
const find = (g) => files.filter((f) => globRe(g).test(path.basename(f))).sort()

const manifestPath = path.join(outRoot, 'manifest.json')
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {}
manifest.music ??= {}; manifest.ambience ??= {}; manifest.oneshots ??= {}

function convert(input, rel, { kind, trim }) {
  const out = path.join(outRoot, rel)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const af = []
  if (kind === 'music') af.push('loudnorm=I=-20:TP=-2:LRA=11')
  if (kind === 'ambience') af.push('loudnorm=I=-24:TP=-3:LRA=8')
  if (kind === 'oneshots') af.push('silenceremove=start_periods=1:start_threshold=-50dB')
  const args = ['-v', 'error', '-y', '-i', input]
  if (trim) args.push('-t', String(trim))
  if (af.length) args.push('-af', af.join(','))
  args.push('-ac', '2', '-ar', '44100', '-c:a', 'libvorbis', '-q:a', kind === 'music' ? '5' : '4', out)
  execFileSync('ffmpeg', args)
  return rel
}

const add = (slot, rel) => {
  const [kind, a, b] = slot.split('.')
  if (kind === 'music') { manifest.music[a] ??= {}; manifest.music[a][b] ??= []; if (!manifest.music[a][b].includes(rel)) manifest.music[a][b].push(rel) }
  else { const key = slot.slice(kind.length + 1); manifest[kind][key] ??= []; if (!manifest[kind][key].includes(rel)) manifest[kind][key].push(rel) }
}

const report = { imported: [], missing: [] }
for (const a of catalog.assets) {
  if (!a.match || (!a.starter && flag !== '--all')) continue
  const targets = typeof a.match === 'string' ? { [a.slot]: a.match } : a.match
  for (const [slot, glob] of Object.entries(targets)) {
    if (!slot || slot === 'null') continue
    const hits = find(glob)
    if (!hits.length) { report.missing.push(`${a.id} (${glob})`); continue }
    const kind = slot.split('.')[0]
    const list = kind === 'oneshots' ? hits.slice(0, 8) : hits.slice(0, 1)
    list.forEach((h, i) => {
      const rel = `${kind === 'oneshots' ? 'sfx' : kind}/${slot.split('.').slice(1).join('-')}-${a.id}${list.length > 1 ? '-' + i : ''}.ogg`
      add(slot, convert(h, rel, { kind, trim: a.trim }))
    })
    report.imported.push(`${a.id} -> ${slot} (${list.length})`)
  }
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
fs.rmSync(scratch, { recursive: true, force: true })
console.log('Imported:\n  ' + report.imported.join('\n  '))
if (report.missing.length) console.log('Not found (procedural fallback stays):\n  ' + report.missing.join('\n  '))
