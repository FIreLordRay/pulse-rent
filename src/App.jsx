import { useEffect, useMemo, useState } from 'react'
import { Building2, ExternalLink, ClipboardList, Phone, Gavel, House, GraduationCap, LayoutGrid, ArrowRight, ArrowLeft, Map as MapIcon, Search, CalendarRange } from 'lucide-react'
import { lookupAddress, buildingReport, updatedDates } from './data.js'
import { summarize, verdict, sentence } from './report.js'
import { buildingGrade, byYear, gradeAreas, per1k } from './city.js'
import CityMap, { title } from './CityMap.jsx'

const PULSE = 'https://firelordray.github.io/city-scorecard/'
const SCHOOLS = 'https://firelordray.github.io/pulse-schools/'
const SUITE = 'https://firelordray.github.io/pulse/'
// A bare "2026-09-01" parses as UTC midnight and shows as Aug 31 in Chicago, so read date-only strings as local.
const day = (d) => (d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00` : d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'never')
const fmt = (n, d = 0) => (n == null || !isFinite(n) ? '–' : n.toLocaleString(undefined, { maximumFractionDigits: d }))
const addr = (s) => title(s).replace(/\b(N|S|E|W)\b/g, (m) => m.toUpperCase())

// Views live in the hash so each has its own link. A building report never does: the address stays in memory.
function parse(hash) {
  const [view, id] = hash.replace(/^#\/?/, '').split('/')
  if (view === 'neighborhoods' || view === 'scofflaw') return { view }
  if (view === 'area' && id) return { view, id }
  return { view: 'home' }
}

// Loads public/city.json (saved by `npm run snapshot`) and grades every neighborhood.
function useCity() {
  const [city, setCity] = useState(null)
  useEffect(() => {
    fetch('./city.json').then((r) => (r.ok ? r.json() : null)).then((c) => {
      if (!c) return
      const areas = gradeAreas(c.areas)
      const pop = areas.reduce((s, a) => s + (a.pop ?? 0), 0)
      const open = areas.reduce((s, a) => s + a.open, 0)
      setCity({
        ...c, areas, byId: Object.fromEntries(areas.map((a) => [a.id, a])),
        totals: { open, pop, rate: per1k(open, pop), buildings: areas.reduce((s, a) => s + a.buildings, 0), units: areas.reduce((s, a) => s + a.units, 0) },
      })
    }).catch(() => {})
  }, [])
  return city
}

export default function App() {
  const [route, setRoute] = useState(() => parse(location.hash))
  const [text, setText] = useState('')
  const [state, setState] = useState({ phase: 'idle' })   // idle | looking | done | error
  const [dates, setDates] = useState({})
  const city = useCity()
  useEffect(() => { updatedDates().then(setDates, () => {}) }, [])
  useEffect(() => {
    const on = () => { setRoute(parse(location.hash)); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  async function check(query) {
    const q = (query ?? text).trim()
    if (!q) return
    setText(q)
    if (route.view !== 'home') location.hash = '#/'
    window.scrollTo(0, 0)
    setState({ phase: 'looking', msg: 'Finding the address…' })
    try {
      const a = await lookupAddress(q)
      if (!a) return setState({ phase: 'error', msg: "Couldn't find that as a Chicago street address. Try the house number and street, like 7851 S Avalon Ave." })
      setState({ phase: 'looking', msg: `Pulling city records for ${a.label}…` })
      const data = await buildingReport(a)
      setState({ phase: 'done', addr: a, data, sum: summarize(data) })
    } catch (err) {
      setState({ phase: 'error', msg: `Something didn't load: ${err.message}. Try again in a minute.` })
    }
  }
  const reset = () => { setState({ phase: 'idle' }); setText('') }
  const cur = (v) => (route.view === v || (v === 'neighborhoods' && route.view === 'area') ? 'page' : undefined)

  return (
    <div className="shell">
      <aside className="sidebar">
        <p className="brand"><a href="#/" onClick={reset}>Pulse Rent</a></p>
        <nav aria-label="Views">
          <a href="#/" aria-current={cur('home')} onClick={reset}><Building2 size={18} aria-hidden="true" />Building report</a>
          <a href="#neighborhoods" aria-current={cur('neighborhoods')}><MapIcon size={18} aria-hidden="true" />Neighborhoods</a>
          <a href="#scofflaw" aria-current={cur('scofflaw')}><Gavel size={18} aria-hidden="true" />Scofflaw list</a>
          <span className="nav-label">More from Pulse</span>
          <a href={PULSE}><House size={18} aria-hidden="true" />Pulse: neighborhoods</a>
          <a href={SCHOOLS}><GraduationCap size={18} aria-hidden="true" />Pulse Schools</a>
          <a href={SUITE}><LayoutGrid size={18} aria-hidden="true" />All of Pulse</a>
        </nav>
        <p className="muted small">Data: City of Chicago. Part of the <a href={SUITE}>Pulse</a> suite.</p>
      </aside>
      <div className="content">
        <main className="panel">
          {route.view === 'home' && <>
            <div className="landing">
              {city && <CityMap areas={city.areas} legend className="hero-map" />}
              <section className="landing-hero">
                <h1>Is this building safe to rent?</h1>
                <p className="lede">Type a Chicago address to see what the city has on the building: code violations, 311 complaints, the scofflaw list and affordable housing.</p>
                <form className="landing-search" onSubmit={(e) => { e.preventDefault(); check() }} role="search">
                  <label htmlFor="addr" className="visually-hidden">Street address</label>
                  <input id="addr" value={text} onChange={(e) => setText(e.target.value)} placeholder="Street address, like 7851 S Avalon Ave"
                    autoComplete="street-address" disabled={state.phase === 'looking'} />
                  <button className="go-btn" disabled={state.phase === 'looking' || !text.trim()}>Check building</button>
                </form>
                <p className="muted small-note">Your address is looked up with OpenStreetMap and never saved or put in the link.</p>
              </section>
              {state.phase === 'looking' && <p className="muted" role="status">{state.msg}</p>}
              {state.phase === 'error' && <p className="error" role="alert">{state.msg}</p>}
              {state.phase !== 'done' && city && <Overview city={city} onCheck={check} />}
            </div>
            {state.phase === 'done' && <Report {...state} city={city} onBack={reset} />}
          </>}
          {route.view === 'neighborhoods' && (city ? <Ranking city={city} /> : <Loading />)}
          {route.view === 'area' && (city ? <AreaPage city={city} id={route.id} onCheck={check} /> : <Loading />)}
          {route.view === 'scofflaw' && (city ? <Scofflaw city={city} onCheck={check} /> : <Loading />)}
          <Sources dates={dates} city={city} />
        </main>
      </div>
    </div>
  )
}

const Loading = () => <p className="muted" role="status">Loading the city-wide numbers…</p>
const Grade = ({ g, label = 'Grade' }) => (g ? <span className={`grade fill${g}`} aria-label={`${label} ${g}`}>{g}</span> : <span className="muted">–</span>)

function CheckButton({ address, onCheck }) {
  return <button type="button" className="check" onClick={() => onCheck(address)}>Check <span className="visually-hidden">{addr(address)}</span><ArrowRight size={16} aria-hidden="true" /></button>
}

// The city at a glance, under the search box, so the page has something to show before anyone types.
function Overview({ city, onCheck }) {
  const { totals, worst, scofflaw } = city
  const worstAreas = [...city.areas].filter((a) => a.rate != null).sort((a, b) => b.rate - a.rate).slice(0, 3)
  return (
    <section className="overview" aria-labelledby="city-h">
      <h2 id="city-h">Chicago right now</h2>
      <div className="kpis">
        <div className="kpi"><span className="muted">Open code violations from the last 2 years</span><strong>{fmt(totals.open)}</strong></div>
        <div className="kpi"><span className="muted">Buildings with one or more open</span><strong>{fmt(totals.buildings)}</strong></div>
        <div className="kpi"><span className="muted">Buildings on the scofflaw list</span><strong>{fmt(scofflaw.length)}</strong></div>
        <div className="kpi"><span className="muted">City-supported affordable units</span><strong>{fmt(totals.units)}</strong></div>
      </div>
      <p className="finding">
        <strong>{fmt(worstAreas[0].rate / totals.rate, 1)}×</strong>
        <span>{title(worstAreas[0].name)} has {fmt(worstAreas[0].rate / totals.rate, 1)} times the city's rate of open code violations per resident. {worstAreas.slice(1).map((a) => title(a.name)).join(' and ')} come next.</span>
        <a className="cta" href="#neighborhoods">See every neighborhood graded <ArrowRight size={14} aria-hidden="true" /></a>
      </p>

      <h2>Most open violations right now</h2>
      <p className="muted">Tap one to see its full report. Counts are code violations found in the last two years and still open.</p>
      <ol className="buildings">
        {worst.slice(0, 6).map((b) => (
          <li key={b.address}>
            <span><b>{addr(b.address)}</b><span className="muted">{city.byId[b.area] ? title(city.byId[b.area].name) : 'Chicago'}</span></span>
            <span className="count">{b.open}<span className="muted"> open</span></span>
            <CheckButton address={b.address} onCheck={onCheck} />
          </li>
        ))}
      </ol>

      <ul className="doors">
        <li><a href="#neighborhoods"><MapIcon size={22} aria-hidden="true" /><b>Grade every neighborhood</b><span className="muted">All 77, A to F, on open violations per resident.</span><ArrowRight className="go" size={18} aria-hidden="true" /></a></li>
        <li><a href="#scofflaw"><Gavel size={22} aria-hidden="true" /><b>The scofflaw list</b><span className="muted">{fmt(scofflaw.length)} buildings whose owners were taken to court and didn't fix.</span><ArrowRight className="go" size={18} aria-hidden="true" /></a></li>
      </ul>
    </section>
  )
}

const COLS = [
  ['name', 'Neighborhood', (a) => a.name, 1],
  ['rate', 'Open violations per 1,000 residents', (a) => a.rate, -1],
  ['buildings', 'Buildings with open violations', (a) => a.buildings, -1],
  ['complaintRate', '311 building complaints per 1,000, last year', (a) => a.complaintRate, -1],
  ['scofflaw', 'Scofflaw buildings', (a) => a.scofflaw, -1],
]

function Ranking({ city }) {
  const [sort, setSort] = useState({ key: 'rate', dir: -1 })
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const get = COLS.find((c) => c[0] === sort.key)[2]
    return city.areas
      .filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()))
      .sort((a, b) => (get(a) > get(b) ? 1 : get(a) < get(b) ? -1 : 0) * sort.dir)
  }, [city, sort, q])
  const by = (key, first) => setSort((s) => ({ key, dir: s.key === key ? -s.dir : first }))
  return (
    <section aria-labelledby="rank-h">
      <div className="landing">
        <CityMap areas={city.areas} legend className="hero-map" />
        <div className="landing-hero">
          <h1 id="rank-h">Where are the problem buildings?</h1>
          <p className="lede">Every neighborhood graded on open code violations per 1,000 residents. City-wide it's {fmt(city.totals.rate, 1)}. A means fewer open violations than most of Chicago, F means more.</p>
        </div>
      </div>
      <label className="filter"><Search size={18} aria-hidden="true" /><span className="visually-hidden">Find a neighborhood</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a neighborhood" /></label>
      <div className="table-wrap">
        <table>
          <thead><tr>
            {COLS.slice(0, 1).map(([k, label, , first]) => <Th key={k} k={k} label={label} sort={sort} onSort={() => by(k, first)} />)}
            <th scope="col">Grade</th>
            {COLS.slice(1).map(([k, label, , first]) => <Th key={k} k={k} label={label} sort={sort} onSort={() => by(k, first)} />)}
          </tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <th scope="row"><a href={`#area/${a.id}`}>{title(a.name)}</a></th>
                <td><Grade g={a.grade} /></td>
                <td>{fmt(a.rate, 1)}</td>
                <td>{fmt(a.buildings)}</td>
                <td>{fmt(a.complaintRate, 1)}</td>
                <td>{fmt(a.scofflaw)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="muted">No neighborhood matches "{q}".</p>}
    </section>
  )
}

function Th({ k, label, sort, onSort }) {
  const on = sort.key === k
  return (
    <th scope="col" aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button type="button" className="sort" onClick={onSort}>{label}{on ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}</button>
    </th>
  )
}

function AreaPage({ city, id, onCheck }) {
  const a = city.byId[id]
  if (!a) return <p className="error" role="alert">No neighborhood with that number. <a href="#neighborhoods">See all neighborhoods</a></p>
  const buildings = city.worst.filter((b) => b.area === id).slice(0, 8)
  const scoff = city.scofflaw.filter((s) => s.area === id)
  const times = a.rate / city.totals.rate
  const rank = [...city.areas].filter((x) => x.rate != null).sort((x, y) => y.rate - x.rate).findIndex((x) => x.id === id) + 1
  return (
    <section aria-labelledby="area-h">
      <p><a href="#neighborhoods" className="back"><ArrowLeft size={16} aria-hidden="true" /> All neighborhoods</a></p>
      <div className="hero">
        <CityMap areas={city.areas} highlight={id} className="here-map" />
        <div>
          <h1 id="area-h" className="area-name">{title(a.name)} <Grade g={a.grade} /></h1>
          <p className="headline"><strong>{fmt(a.rate, 1)}</strong> open code violations per 1,000 residents, {times >= 1.05 ? `${fmt(times, 1)}× the city rate` : times <= 0.95 ? `${fmt(1 / times, 1)}× lower than the city rate` : 'about the city rate'}. {rank > 0 && `#${rank} of ${city.areas.length} for open violations per resident.`}</p>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi"><span className="muted">Open code violations, last 2 years</span><strong>{fmt(a.open)}</strong></div>
        <div className="kpi"><span className="muted">Buildings with open violations</span><strong>{fmt(a.buildings)}</strong></div>
        <div className="kpi"><span className="muted">311 building complaints, last year</span><strong>{fmt(a.complaints)}</strong></div>
        <div className="kpi"><span className="muted">Scofflaw buildings</span><strong>{fmt(a.scofflaw)}</strong></div>
        <div className="kpi"><span className="muted">Affordable units</span><strong>{fmt(a.units)}</strong></div>
      </div>

      <h2><ClipboardList size={20} aria-hidden="true" /> Buildings with the most open violations here</h2>
      {buildings.length === 0
        ? <p className="muted">None of the city's {city.worst.length} buildings with the most open violations are in {title(a.name)}.</p>
        : <ol className="buildings">{buildings.map((b) => (
          <li key={b.address}>
            <span><b>{addr(b.address)}</b></span>
            <span className="count">{b.open}<span className="muted"> open</span></span>
            <CheckButton address={b.address} onCheck={onCheck} />
          </li>))}
        </ol>}

      <h2><Gavel size={20} aria-hidden="true" /> On the scofflaw list</h2>
      {scoff.length === 0
        ? <p className="muted">No buildings in {title(a.name)} are on the Building Code Scofflaw list.</p>
        : <ol className="buildings">{scoff.map((s) => (
          <li key={s.address}>
            <span><b>{addr(s.address)}</b><span className="muted">Listed {day(s.listed)}</span></span>
            <CheckButton address={s.address} onCheck={onCheck} />
          </li>))}
        </ol>}

      <div className="act">
        <p>How is the city serving {title(a.name)} beyond housing? 311 speed, clinics, safety and more.</p>
        <a className="btn" href={`${PULSE}#neighborhood/${id}`}>See {title(a.name)} on Pulse <ArrowRight size={16} aria-hidden="true" /></a>
      </div>
    </section>
  )
}

function Scofflaw({ city, onCheck }) {
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return city.scofflaw.filter((s) => !t || s.address.toLowerCase().includes(t) || (city.byId[s.area]?.name.toLowerCase().includes(t)))
  }, [city, q])
  return (
    <section aria-labelledby="sc-h">
      <div className="landing-hero">
        <h1 id="sc-h">The Building Code Scofflaw list</h1>
        <p className="lede">{fmt(city.scofflaw.length)} Chicago buildings whose owners were taken to housing court over serious code violations and still didn't fix them. The city can deny these owners permits and licenses until they do.</p>
      </div>
      <label className="filter"><Search size={18} aria-hidden="true" /><span className="visually-hidden">Search by address or neighborhood</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by address or neighborhood" /></label>
      <p className="muted" role="status">{rows.length === city.scofflaw.length ? `${fmt(rows.length)} buildings, newest listings first.` : `${fmt(rows.length)} of ${fmt(city.scofflaw.length)} buildings.`}</p>
      <ol className="buildings">
        {rows.map((s) => (
          <li key={s.address}>
            <span><b>{addr(s.address)}</b><span className="muted">{city.byId[s.area] ? <a href={`#area/${s.area}`}>{title(city.byId[s.area].name)}</a> : 'Chicago'} · listed {day(s.listed)}</span></span>
            <CheckButton address={s.address} onCheck={onCheck} />
          </li>
        ))}
      </ol>
    </section>
  )
}

function Report({ addr: a, data, sum, city, onBack }) {
  const v = verdict(sum)
  const g = buildingGrade(sum)
  const others = data.addresses.length > 1 ? data.addresses.length - 1 : 0
  return (
    <section aria-labelledby="report-h" aria-live="polite">
      <p><button type="button" className="back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back to the city view</button></p>
      <div className={`hero verdict ${v.level}`}>
        <span className={`grade big fill${g}`} aria-hidden="true">{g}</span>
        <div>
          <h2 id="report-h">{a.label}</h2>
          {others > 0 && <p className="muted">City records count this as one building with {others} other address{others > 1 ? 'es' : ''}.</p>}
          <p className="headline"><span className="visually-hidden">Grade {g}. </span>{v.text}</p>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><span className="muted">Open code violations</span><strong>{fmt(sum.open)}</strong></div>
        <div className="kpi"><span className="muted">All code violations on file</span><strong>{fmt(sum.total)}</strong></div>
        <div className="kpi"><span className="muted">311 building complaints, last 3 years</span><strong>{fmt(sum.complaints)}</strong></div>
        <div className="kpi"><span className="muted">Last violation found</span><strong className="date">{day(sum.lastInspected)}</strong></div>
      </div>

      {sum.total > 0 && <>
        <h2><CalendarRange size={20} aria-hidden="true" /> Code violations by year</h2>
        <Timeline rows={byYear(data.violations)} />
      </>}

      {sum.scofflaw && <>
        <h2><Gavel size={20} aria-hidden="true" /> On the Building Code Scofflaw list</h2>
        <ol className="nearest">
          {data.scofflaw.map((s) => (
            <li key={s.circuit_court_case_number + s.building_list_date}>
              <span><b>{s.address}</b> <span className="muted">· listed {day(s.building_list_date)}</span></span>
              <span>Owner named in court: {s.defendant_owner}</span>
              <span className="muted">Housing court case {s.circuit_court_case_number}</span>
            </li>
          ))}
        </ol>
      </>}

      <h2><ClipboardList size={20} aria-hidden="true" /> Open violations, newest first</h2>
      {sum.latestOpen.length === 0
        ? <p className="muted">None open right now.</p>
        : <ol className="nearest">
          {sum.latestOpen.map((x) => (
            <li key={x.id}>
              <span><b>{sentence(x.violation_description)}</b> <span className="muted">· found {day(x.violation_date)} · {x.address}</span></span>
              {x.violation_inspector_comments && <span className="muted comment">Inspector: {sentence(x.violation_inspector_comments)}</span>}
            </li>
          ))}
        </ol>}
      {sum.open > sum.latestOpen.length && <p className="muted">Plus {fmt(sum.open - sum.latestOpen.length)} more open violation{sum.open - sum.latestOpen.length > 1 ? 's' : ''}.</p>}

      <h2><Phone size={20} aria-hidden="true" /> Recent 311 complaints about the building</h2>
      {data.requests.length === 0
        ? <p className="muted">No building, plumbing, heat-related, rat or water complaints to 311 in the last 3 years.</p>
        : <ol className="nearest">
          {data.requests.slice(0, 5).map((r) => (
            <li key={r.sr_number}>
              <span><b>{r.sr_type}</b> <span className="muted">· {day(r.created_date)} · {r.status}</span></span>
            </li>
          ))}
        </ol>}

      <h2><House size={20} aria-hidden="true" /> City-supported affordable housing</h2>
      {data.affordable.length === 0
        ? <p className="muted">Not on the city's list of affordable rental buildings.</p>
        : <ol className="nearest">
          {data.affordable.map((x) => (
            <li key={x.address + x.property_name}>
              <span><b>{x.property_name}</b> <span className="muted">· {x.property_type} · {x.units} affordable units</span></span>
              <span className="muted">{x.management_company}{x.phone_number && <> · <a href={`tel:${x.phone_number}`}>{x.phone_number}</a></>}</span>
            </li>
          ))}
        </ol>}

      {city && <p className="muted">How does the rest of the area compare? <a href="#neighborhoods">See every neighborhood graded</a>.</p>}

      <div className="act">
        <p>Living here and something is wrong? Report it to the city.</p>
        <a className="btn" href="https://311.chicago.gov" target="_blank" rel="noopener noreferrer">Open CHI311 <ExternalLink size={16} aria-hidden="true" /></a>
      </div>
    </section>
  )
}

// Violations found per year: rose for still open, gold for marked fixed.
function Timeline({ rows }) {
  const W = 600, H = 170, top = 16, bottom = 24
  const max = Math.max(1, ...rows.map((r) => r.open + r.fixed))
  const bw = W / rows.length
  const y = (n) => ((H - top - bottom) * n) / max
  const said = rows.filter((r) => r.open + r.fixed).map((r) => `${r.year}: ${r.open + r.fixed} found, ${r.open} still open`).join('; ')
  return (
    <figure className="timeline">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Code violations found per year, ${rows[0].year} to ${rows.at(-1).year}. ${said || 'None found in these years.'}`}>
        {rows.map((r, i) => {
          const x = i * bw + bw * 0.18, w = bw * 0.64, base = H - bottom
          const hf = y(r.fixed), ho = y(r.open)
          return (
            <g key={r.year}>
              <rect x={x} y={base - hf} width={w} height={hf} className="bar-fixed" rx="2" />
              <rect x={x} y={base - hf - ho} width={w} height={ho} className="bar-open" rx="2" />
              {r.open + r.fixed > 0 && <text x={x + w / 2} y={base - hf - ho - 4} className="bar-n">{r.open + r.fixed}</text>}
              <text x={x + w / 2} y={H - 6} className="bar-year">{(i % 2 === rows.length % 2 || i === rows.length - 1) ? r.year : ''}</text>
            </g>
          )
        })}
      </svg>
      <figcaption><span><i className="bar-open" />Still open</span><span><i className="bar-fixed" />Marked fixed</span></figcaption>
    </figure>
  )
}

function Sources({ dates, city }) {
  const d = (k) => (dates[k] ? `updated ${day(dates[k])}` : 'update date unavailable')
  return (
    <details className="method">
      <summary>What this covers, and what it can't tell you</summary>
      <p>These records only show what someone reported or an inspector found. A building with no record may simply never have been inspected, and an open violation can be fixed but not yet re-inspected. Always see the unit in person.</p>
      <p>A building's grade comes from the same facts as its verdict: F for the scofflaw list or 10+ recent open violations, D for 5 to 9, C for 1 to 4, B for older unfixed violations or 3+ complaints last year, A when nothing is flagged. An A means no red flags on file, not a promise.</p>
      <p>Neighborhood grades rank all 77 community areas on open code violations from the last two years per 1,000 residents, with the same A to F cut points as Pulse. {city && `City-wide numbers were saved ${day(city.savedAt)}; building reports are always live.`}</p>
      <ul>
        <li>Code violations: <a href="https://data.cityofchicago.org/d/22u3-xenr">Building Violations</a>, {d('violations')}. Grouped by the city's building record, so every address of a building counts.</li>
        <li>311: <a href="https://data.cityofchicago.org/d/v6vf-nfxy">311 Service Requests</a>, {d('requests')}. Building, plumbing, porch, no AC, vacant building, rat, no water, basement water and lead requests, duplicates removed. Heat complaints are filed under "Building Violation".</li>
        <li>Scofflaw list: <a href="https://data.cityofchicago.org/d/crg5-4zyp">Building Code Scofflaw List</a>, {d('scofflaw')}.</li>
        <li>Affordable housing: <a href="https://data.cityofchicago.org/d/s6ha-ppgi">Affordable Rental Housing Developments</a>, {d('affordable')}.</li>
        <li>Neighborhoods and population: <a href="https://data.cityofchicago.org/d/igwz-8jzy">Community Area boundaries</a> and the <a href="https://data.cityofchicago.org/d/t68z-cikk">American Community Survey</a> by community area.</li>
      </ul>
    </details>
  )
}
