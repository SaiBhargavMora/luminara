// The Chronicle: a window onto the living world. Stories that are unfolding,
// the written history, every resident's inner life, the village economy, the
// wider valley and the few powers the player holds. Toggle with J.
import { useEffect, useMemo, useState } from 'react'
import { getWorld, intervene, fastForward } from '../sim/live.js'
import { living, describeIntent, ageOf, calendar, when } from '../sim/world.js'
import { allTales, KINDS } from '../sim/tales.js'
import { FACETS, FEARS, DESIRES, BELIEFS, feeling } from '../sim/people.js'
import { ROLES } from '../sim/lexicon.js'
import { GOODS } from '../sim/economy.js'
import { POWERS } from '../sim/powers.js'
import { HABITATS } from '../sim/creatures.js'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'
import './chronicle.css'

const TABS = [['stories', 'Stories'], ['history', 'Chronicle'], ['people', 'People'], ['village', 'Village'], ['valley', 'Valley'], ['powers', 'Powers']]
const moodWord = (v) => (v > 25 ? 'elated' : v > 8 ? 'content' : v > -8 ? 'even' : v > -25 ? 'troubled' : 'despairing')
const place = (w, id) => w.buildings[id]?.name || (id ? id : '')

function Spark({ rows, keyName, color = '#E5C991', label, fmt = (v) => v }) {
  if (!rows.length) return null
  const vals = rows.map((r) => r[keyName] ?? 0), max = Math.max(...vals, 1), min = Math.min(...vals, 0)
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * 100},${30 - ((v - min) / (max - min || 1)) * 28}`).join(' ')
  return (
    <div className="spark">
      <div className="spark-head"><span>{label}</span><b>{fmt(vals[vals.length - 1])}</b></div>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none"><polyline points={pts} fill="none" stroke={color} strokeWidth="1.4" vectorEffect="non-scaling-stroke" /></svg>
    </div>
  )
}
const Meter = ({ label, value, tip }) => (
  <div className="meter" title={tip}><span>{label}</span><i><b style={{ width: Math.max(2, Math.min(100, value)) + '%' }} /></i></div>
)

export default function Chronicle() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('stories')
  const [sel, setSel] = useState(null) // { kind: 'tale'|'person', id }
  const [, setTick] = useState(0)
  useEffect(() => {
    const key = (e) => {
      if (e.code !== 'KeyJ' || e.repeat) return
      const phase = useWorldStore.getState().phase
      if (phase !== 'playing' && !open) return
      setOpen((o) => !o)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  useEffect(() => {
    runtime.player.frozen = open
    if (open) { if (document.pointerLockElement) document.exitPointerLock() }
    else { try { document.getElementById('luminara-canvas')?.requestPointerLock?.()?.catch?.(() => {}) } catch { /* ignore */ } }
    if (!open) return
    const t = setInterval(() => setTick((n) => n + 1), 1000)
    const esc = (e) => { if (e.code === 'Escape') { e.stopPropagation(); setOpen(false) } }
    window.addEventListener('keydown', esc, true)
    return () => { clearInterval(t); window.removeEventListener('keydown', esc, true) }
  }, [open])
  if (!open) return <div className="chronicle-hint">J · Chronicle</div>
  const w = getWorld()
  const c = calendar(w)
  const go = (t, s = null) => { setTab(t); setSel(s) }
  return (
    <div className="chronicle" onKeyDown={(e) => e.stopPropagation()}>
      <header>
        <div><h2>The Chronicle of {w.name}</h2><span className="muted">{c.season} {c.day}, year {c.year} · {living(w).length} people · {Math.floor(w.favour)} favour</span></div>
        <nav>{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}</nav>
        <button className="close" onClick={() => setOpen(false)}>✕</button>
      </header>
      <div className="body">
        {w.awayReport && <AwayReport w={w} />}
        {tab === 'stories' && (sel?.kind === 'tale' ? <TaleView w={w} id={sel.id} go={go} /> : <Stories w={w} go={go} />)}
        {tab === 'history' && <History w={w} go={go} />}
        {tab === 'people' && (sel?.kind === 'person' ? <PersonView w={w} id={sel.id} go={go} /> : <People w={w} go={go} />)}
        {tab === 'village' && <Village w={w} />}
        {tab === 'valley' && <Valley w={w} />}
        {tab === 'powers' && <Powers w={w} go={go} />}
      </div>
    </div>
  )
}

function AwayReport({ w }) {
  const r = w.awayReport
  const since = w.chronicle.filter((e) => e.id > r.from).sort((a, b) => b.weight - a.weight).slice(0, 4)
  return (
    <div className="away">
      <b>While you were away, {r.days} day{r.days > 1 ? 's' : ''} passed.</b>
      <ul>{since.map((e) => <li key={e.id}>{e.title}</li>)}</ul>
      <button onClick={() => { delete w.awayReport }}>Dismiss</button>
    </div>
  )
}

function Stories({ w, go }) {
  const tales = allTales(w)
  const openT = tales.filter((t) => t.status === 'Unfolding'), done = tales.filter((t) => t.status !== 'Unfolding')
  const card = (t) => (
    <button key={t.id} className="tale" style={{ '--k': KINDS[t.kind]?.[1] }} onClick={() => go('stories', { kind: 'tale', id: t.id })}>
      <span className="kicker">{KINDS[t.kind]?.[0]}<em>{t.status === 'Unfolding' ? 'since ' + when(t.opened) : 'resolved ' + when(t.updated)}</em></span>
      <strong>{t.title}</strong><small>{t.text}</small>
    </button>
  )
  return (
    <>
      <p className="intro">Nobody writes these stories. They grow out of what the people, creatures and land of {w.name} actually do.</p>
      <h3>Unfolding now</h3>
      <div className="grid">{openT.length ? openT.map(card) : <p className="muted">A quiet spell. Nothing remarkable is brewing yet.</p>}</div>
      {done.length > 0 && <><h3>Recently resolved</h3><div className="grid">{done.slice(0, 12).map(card)}</div></>}
    </>
  )
}
function TaleView({ w, id, go }) {
  const t = allTales(w).find((x) => x.id === id)
  if (!t) return <p>This story has passed out of memory.</p>
  return (
    <div className="tale-view" style={{ '--k': KINDS[t.kind]?.[1] }}>
      <button className="back" onClick={() => go('stories')}>← All stories</button>
      <span className="kicker">{KINDS[t.kind]?.[0]} · {t.status}</span>
      <h3 className="big">{t.title}</h3>
      <p className="lead">{t.text}</p>
      {t.context && <p className="context">{t.context}</p>}
      {t.consequences?.length > 0 && <><h4>Consequences</h4><ul>{t.consequences.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      {t.people.length > 0 && <><h4>People</h4><div className="chips">{t.people.map((pid) => w.people[pid] ? <button key={pid} onClick={() => go('people', { kind: 'person', id: pid })}>{w.people[pid].name}<small>{describeIntent(w, w.people[pid])}</small></button> : null)}</div></>}
      {t.place && <p className="muted">Where: {place(w, t.place)}</p>}
      <h4>How it unfolded</h4>
      <ol className="log">{t.log.slice().reverse().map((e, i) => <li key={i}><time>{when(e.day)}</time>{e.text}</li>)}</ol>
    </div>
  )
}

function History({ w, go }) {
  const [filter, setFilter] = useState('all')
  const types = useMemo(() => ['all', ...new Set(w.chronicle.map((e) => e.type))], [w.chronicle.length])
  const rows = w.chronicle.filter((e) => filter === 'all' || e.type === filter).slice(0, 120)
  return (
    <>
      <div className="seg">{types.map((t) => <button key={t} className={filter === t ? 'on' : ''} onClick={() => setFilter(t)}>{t}</button>)}</div>
      {w.annals.length > 0 && <><h3>Annals</h3>{w.annals.slice(0, 5).map((a) => <p key={a.year} className="annal"><b>Year {a.year}.</b> {a.population} people, {a.births} births, {a.deaths} deaths. Council: {a.leader}. {a.highlights.slice(0, 3).join('; ')}.</p>)}</>}
      <h3>Entries</h3>
      <ol className="log">{rows.map((e) => <li key={e.id} className={'w' + Math.min(3, Math.round(e.weight))}><time>{when(e.day)} · {e.type}</time><b>{e.title}.</b> {e.text}{e.people?.length ? <span className="who">{e.people.map((pid) => w.people[pid] ? <a key={pid} onClick={() => go('people', { kind: 'person', id: pid })}>{w.people[pid].name}</a> : null)}</span> : null}</li>)}</ol>
    </>
  )
}

function People({ w, go }) {
  const [q, setQ] = useState('')
  const rows = living(w).filter((p) => !q || (p.name + p.role).toLowerCase().includes(q.toLowerCase())).sort((a, b) => (b.villagerId ? 1 : 0) - (a.villagerId ? 1 : 0) || b.renown - a.renown)
  return (
    <>
      <input className="search" placeholder="Search people or trades" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="people">{rows.map((p) => (
        <button key={p.id} onClick={() => go('people', { kind: 'person', id: p.id })}>
          <strong>{p.name}{p.villagerId ? ' ✦' : ''}</strong><small>{p.role} · {ageOf(w, p)} · {moodWord(p.mood)}{p.ill ? ' · ill' : ''}</small><em>{describeIntent(w, p)}</em>
        </button>))}
      </div>
      {w.dead.length > 0 && <><h3>Remembered</h3><p className="muted">{w.dead.slice(0, 20).map((d) => d.name + ' (' + d.role.toLowerCase() + ', ' + d.age + ')').join(' · ')}</p></>}
    </>
  )
}
function PersonView({ w, id, go }) {
  const p = w.people[id]
  if (!p) return <p>They are no longer in the valley. <button onClick={() => go('people')}>Back</button></p>
  const ties = Object.entries(p.bonds).map(([oid, v]) => [w.people[oid], v]).filter(([o]) => o).sort((a, b) => Math.abs(b[1][0]) + b[1][3] + b[1][4] - (Math.abs(a[1][0]) + a[1][3] + a[1][4])).slice(0, 10)
  const words = (v) => [v[0] > 70 ? 'adores' : v[0] > 40 ? 'fond of' : v[0] > 12 ? 'likes' : v[0] < -30 ? 'dislikes' : 'knows', v[1] > 50 && 'trusts', v[1] < -15 && 'distrusts', v[2] > 40 && 'admires', v[3] > 40 ? 'resents' : v[3] > 18 && 'irritated by', v[4] > 25 && 'jealous of'].filter(Boolean).join(', ')
  const kin = [...p.parents.map((x) => ['Parent', x]), ...p.children.map((x) => ['Child', x]), p.partner && ['Partner', p.partner]].filter(Boolean)
  return (
    <div className="person">
      <button className="back" onClick={() => go('people')}>← Everyone</button>
      <h3 className="big">{p.name}</h3>
      <p className="muted">{p.role} · {ageOf(w, p)} years · {p.trait} · lives at {place(w, p.home)} · {Math.round(p.coins)} coins · renown {Math.round(p.renown)}</p>
      <p className="lead">{describeIntent(w, p)}. Feeling {moodWord(p.mood)}, health {Math.round(p.health)}/100{p.ill ? ', ill with ' + p.ill.name : ''}.</p>
      <div className="cols">
        <div>
          <h4>Personality</h4>{FACETS.map(([k, name, hi, lo]) => <Meter key={k} label={name} value={p[k]} tip={(p[k] >= 50 ? hi : lo) + ' (' + p[k] + ')'} />)}
          <h4>Needs</h4>{Object.entries(p.needs).map(([k, v]) => <Meter key={k} label={k} value={v} tip={Math.round(v) + '/100'} />)}
          <h4>Heart and mind</h4>
          <p><b>Wants</b> {DESIRES[p.desire]}<br /><b>Fears</b> {FEARS[p.fear]}<br />{p.beliefs.map((b) => <span key={b}><b>Believes</b> {BELIEFS[b][0]}<br /></span>)}<b>{ROLES[p.role]?.[2] || 'Craft'}</b> {Math.round(p.skill)}/100 · <b>Pastime</b> {p.hobby[0]}</p>
          {kin.length > 0 && <><h4>Family</h4><div className="chips">{kin.map(([rel, kid]) => w.people[kid] && <button key={rel + kid} onClick={() => go('people', { kind: 'person', id: kid })}>{w.people[kid].name}<small>{rel}</small></button>)}</div></>}
        </div>
        <div>
          <h4>Feelings</h4><div className="chips">{ties.map(([o, v]) => <button key={o.id} onClick={() => go('people', { kind: 'person', id: o.id })}>{o.name}<small>{words(v)}</small></button>)}</div>
          <h4>Memories</h4><ol className="log">{p.mem.map((m, i) => <li key={i}><time>{when(m.day)}</time>{m.text}</li>)}</ol>
          {p.life.length > 0 && <><h4>Life story</h4><ol className="log">{p.life.map((m, i) => <li key={i}><time>{when(m.day)}</time>{m.text}</li>)}</ol></>}
        </div>
      </div>
    </div>
  )
}

function Village({ w }) {
  const e = w.economy, h = e.history
  const leader = w.people[w.council.leader]
  const builds = Object.values(w.buildings).filter((b) => b.kind !== 'site')
  return (
    <>
      <div className="stats-row">
        <div><b>{Math.round(e.treasury)}</b>treasury</div><div><b>{Math.round(e.taxRate * 100)}%</b>tax</div><div><b>{e.index}</b>price index</div>
        <div><b>{e.gini}</b>inequality</div><div><b>{w.housingDemand}</b>homes wanted</div><div><b>{leader ? leader.name.split(' ')[0] : '—'}</b>council</div>
      </div>
      <div className="charts">
        <Spark rows={h} keyName="pop" label="Population" color="#A7BD8A" />
        <Spark rows={h} keyName="t" label="Treasury" />
        <Spark rows={h} keyName="i" label="Price index" color="#D5B6C8" />
        <Spark rows={h} keyName="bp" label="Bread price" color="#E5C991" />
        <Spark rows={h} keyName="gr" label="Grain in store" color="#c9a36a" />
        <Spark rows={h} keyName="gini" label="Inequality (Gini)" color="#9B85BB" />
        <Spark rows={h} keyName="hungry" label="Went hungry" color="#ee9d84" />
      </div>
      <h3>Market</h3>
      <table className="market"><thead><tr><th>Good</th><th>Stock</th><th>Price</th><th>Made</th><th>Used</th></tr></thead>
        <tbody>{Object.entries(e.goods).map(([k, v]) => <tr key={k} className={e.shortDays[k] >= 3 ? 'short' : ''}><td>{GOODS[k].label}</td><td>{Math.round(v.stock)}</td><td>{v.price}</td><td>{Math.round(v.made)}</td><td>{Math.round(v.used)}</td></tr>)}</tbody></table>
      {e.black && <p className="warn">Someone is selling {GOODS[e.black.good].label.toLowerCase()} off the books.</p>}
      {w.council.fellingBan && <p className="warn">Felling in the Whispering Woods is banned since {when(w.council.fellingBan)}.</p>}
      <h3>Buildings</h3>
      <div className="people">{builds.map((b) => (
        <div key={b.id} className="bld"><strong>{b.name}</strong><small>{b.look ? b.look.style + ', ' + b.look.roof + ' roof' : ''}{b.level > 1 ? ' · level ' + b.level : ''}</small>
          <Meter label="condition" value={b.condition} tip={Math.round(b.condition) + '/100'} />
          {b.project && <em>{b.project.kind === 'build' ? 'Being built' : b.project.kind === 'repair' ? 'Under repair' : 'Adding ' + b.project.what} · {b.project.paid ? b.project.progress + '%' : 'waiting for materials'}</em>}
          {b.scar && <em>Remembers {b.scar.cause}</em>}{b.upgrades.length > 0 && <em>Has {b.upgrades.join(', ')}</em>}
        </div>))}
      </div>
      {w.monuments.length > 0 && <><h3>Monuments</h3><ul>{w.monuments.map((m) => <li key={m.id}>{m.name}, raised {when(m.day)}</li>)}</ul></>}
    </>
  )
}

function Valley({ w }) {
  const eco = w.ecology, wl = eco.wildlife
  return (
    <>
      <div className="stats-row">
        <div><b>{w.weather.kind}</b>{Math.round(w.weather.temp)}°C</div><div><b>{Math.round(eco.forest)}</b>forest</div><div><b>{Math.round(eco.soil)}</b>soil</div>
        <div><b>{Math.round(eco.river)}</b>river</div><div><b>{Math.round(eco.fish)}</b>fish</div><div><b>{Math.round(eco.pollution)}</b>pollution</div>
      </div>
      <div className="charts">
        <Spark rows={eco.history} keyName="f" label="Forest" color="#A7BD8A" /><Spark rows={eco.history} keyName="r" label="River" color="#668F91" />
        <Spark rows={eco.history} keyName="deer" label="Deer" color="#c9a36a" /><Spark rows={eco.history} keyName="wolves" label="Wolves" color="#9B85BB" />
      </div>
      <p className="muted">Hares {Math.round(wl.hares)} · foxes {Math.round(wl.foxes)} · birds {Math.round(wl.birds)} · floods {eco.floods} · wildfires {eco.fires}</p>
      <h3>Bestiary</h3>
      <div className="grid">{w.species.map((s) => (
        <div key={s.id} className="beast"><strong>{s.name}{s.legend ? ' ✦' : ''}</strong><small>{s.present ? 'In ' + HABITATS[s.habitat] : s.extinct != null ? 'Gone from the valley' : 'Away'} · {s.legend ? 'legendary' : 'about ' + s.population}</small><p>{s.description}</p>
          {s.individuals.filter((i) => i.alive).map((i) => <em key={i.id}>{i.name}: {i.deeds[0]?.text || 'not yet seen by villagers'}</em>)}</div>))}
      </div>
      <h3>Adventurers</h3>
      <div className="grid">{w.heroes.parties.filter((p) => p.status !== 'gone').map((p) => (
        <div key={p.id} className="beast"><strong>{p.name}{p.legend ? ' ✦' : ''}</strong><small>{p.status === 'quest' ? p.job.title : p.status} · renown {p.renown}</small>
          <p>{p.members.map((m) => m.name + ' (' + m.cls.toLowerCase() + ', lvl ' + m.level + (m.alive ? '' : ', fallen') + ')').join(', ')}</p><em>{p.log[0]?.text}</em></div>))}
      </div>
      {w.heroes.artifacts.length > 0 && <><h3>Artifacts</h3><ul>{w.heroes.artifacts.map((a) => <li key={a.id}><b>{a.name}</b>, which {a.power}. Found in {a.from} by {a.by}.</li>)}</ul></>}
      <h3>Neighbours</h3>
      <div className="grid">{w.realm.settlements.map((s) => (
        <div key={s.id} className="beast"><strong>{s.name}</strong><small>{s.status === 'ruined' ? 'abandoned' : s.kind + ' of ' + s.population} · {s.attitude > 30 ? 'friendly' : s.attitude < -30 ? 'hostile' : 'wary'}{s.treaty ? ' · ' + s.treaty.kind : ''}{s.war ? ' · at war' : ''}</small>
          <p>{s.leader.title} {s.leader.name} ({s.leader.temper}). Known for its {s.makes}. Reached by {s.road}.</p>{s.history[0] && <em>{s.history[0].text}</em>}</div>))}
      </div>
    </>
  )
}

function Powers({ w, go }) {
  const [who, setWho] = useState('')
  const [msg, setMsg] = useState('')
  const act = (k) => { const r = intervene(k, k === 'protect' ? Number(who) : undefined); setMsg(r.ok ? POWERS[k].label + '. The world will answer in its own way.' : r.reason) }
  return (
    <>
      <p className="intro">You are not the ruler of {w.name}. You can only lean on the world a little. Favour returns slowly: {Math.floor(w.favour)} of 100.</p>
      {msg && <p className="warn">{msg}</p>}
      <div className="grid">{Object.entries(POWERS).map(([k, p]) => (
        <div key={k} className="power"><strong>{p.label}</strong><small>{p.cost} favour</small><p>{p.text}</p>
          {k === 'protect' && <select value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose someone</option>{living(w).map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</select>}
          <button disabled={w.favour < p.cost || (k === 'protect' && !who)} onClick={() => act(k)}>Use</button></div>))}
      </div>
      <h3>Watch time pass</h3>
      <div className="seg">{[1, 5, 10, 40].map((d) => <button key={d} onClick={() => { fastForward(d); setMsg(d + ' day' + (d > 1 ? 's' : '') + ' passed.') }}>+{d} day{d > 1 ? 's' : ''}</button>)}</div>
      {w.interventions.length > 0 && <><h3>Your hand in history</h3><ul>{w.interventions.slice(0, 10).map((i, n) => <li key={n}>{when(i.day)}: {POWERS[i.key]?.label}</li>)}</ul></>}
    </>
  )
}
