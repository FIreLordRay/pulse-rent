// Saves the city-wide picture to public/city.json: every neighborhood's open code violations, 311 building
// complaints, scofflaw buildings and affordable units, plus the buildings with the most open violations.
// Building reports stay live; this file only feeds the home page, map and lists. Run with `npm run snapshot`.
import { writeFileSync } from 'node:fs'
import { COMPLAINTS } from '../src/data.js'
import { areaAt } from '../src/city.js'

const B = 'https://data.cityofchicago.org/resource'
const since = (days) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10)
const RECENT = since(2 * 365)
const OPEN = `violation_status = 'OPEN' AND violation_date > '${RECENT}'`
const q = (s) => `'${s.replaceAll("'", "''")}'`

// The portal answers "Service unavailable" often, so retry with longer waits than the live page.
async function get(id, params, ext = 'json') {
  const url = `${B}/${id}.${ext}?` + new URLSearchParams({ $limit: 50000, ...params })
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(120_000) }).catch(() => null)
    if (res?.ok) return res.json()
    console.warn(`  ${id}: ${res ? `HTTP ${res.status}` : 'no answer'}, retrying`)
    await new Promise((r) => setTimeout(r, 5000 * (i + 1)))
  }
  throw new Error(`${id}: the City of Chicago data portal did not answer`)
}

// 4 decimals is about 10 m: plenty for a city map, and it keeps the file small.
const round = (ring) => ring.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])
  .filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])
const slim = (g) => ({ type: g.type, coordinates: g.type === 'Polygon' ? g.coordinates.map(round) : g.coordinates.map((p) => p.map(round)) })

console.log('Loading neighborhoods, population and city records…')
const [geo, acs, regionTotals, regions, complaints, scofflaw, affordable, top] = await Promise.all([
  get('igwz-8jzy', { $limit: 100 }, 'geojson'),
  get('t68z-cikk', { $select: 'community_area, total_population, acs_year', $order: 'acs_year', $limit: 1000 }),
  // Violations carry no community area column, only the portal's computed region for Community Areas.
  get('22u3-xenr', { $select: ':@computed_region_vrxf_vc4k as region, count(*) as open, count(distinct property_group) as buildings', $where: OPEN, $group: ':@computed_region_vrxf_vc4k' }),
  // The computed region's own dataset says which neighborhood number each region code is.
  get('vrxf-vc4k', { $select: '_feature_id, area_numbe', $limit: 100 }),
  get('v6vf-nfxy', { $select: 'community_area, count(*) as n', $where: `created_date > '${since(365)}' AND duplicate = false AND sr_type in (${COMPLAINTS.map(q).join(',')})`, $group: 'community_area' }),
  get('crg5-4zyp', { $select: 'address, community_area_number, building_list_date, latitude, longitude', $order: 'building_list_date DESC' }),
  get('s6ha-ppgi', { $select: 'community_area_number, sum(units) as units, count(*) as developments', $group: 'community_area_number' }),
  get('22u3-xenr', { $select: 'property_group, count(*) as open, max(address) as address, avg(latitude) as lat, avg(longitude) as lng', $where: `${OPEN} AND latitude IS NOT NULL`, $group: 'property_group', $order: 'open DESC', $limit: 400 }),
])

const shapes = geo.features.map((f) => ({ id: f.properties.area_numbe, name: f.properties.community, geometry: f.geometry }))
const pop = {}
for (const r of acs) pop[String(r.community_area).toUpperCase()] = +r.total_population   // latest year wins

const regionArea = Object.fromEntries(regions.map((r) => [String(r._feature_id), String(r.area_numbe)]))
const unmapped = regionTotals.filter((r) => r.region && !regionArea[r.region])
if (unmapped.length) console.warn(`  ${unmapped.length} regions could not be placed and are left out`)

const open = {}, buildings = {}
for (const r of regionTotals) {
  const id = regionArea[r.region]
  if (!id) continue
  open[id] = (open[id] ?? 0) + +r.open
  buildings[id] = (buildings[id] ?? 0) + +r.buildings
}
const complaintsBy = Object.fromEntries(complaints.map((c) => [c.community_area, +c.n]))
const unitsBy = Object.fromEntries(affordable.map((a) => [a.community_area_number, +a.units]))

// One row per scofflaw building: the list repeats a building once per court case.
const seen = new Set()
const scofflawBuildings = scofflaw.filter((s) => {
  const k = s.address?.trim().toUpperCase()
  if (!k || seen.has(k)) return false
  seen.add(k)
  return true
}).map((s) => ({ address: s.address.trim(), area: s.community_area_number ?? null, listed: s.building_list_date?.slice(0, 10) ?? null }))
const scofflawBy = {}
for (const s of scofflawBuildings) if (s.area) scofflawBy[s.area] = (scofflawBy[s.area] ?? 0) + 1

const areas = shapes.map((s) => ({
  id: s.id,
  name: s.name,
  pop: pop[s.name.toUpperCase()] ?? null,
  open: open[s.id] ?? 0,
  buildings: buildings[s.id] ?? 0,
  complaints: complaintsBy[s.id] ?? 0,
  scofflaw: scofflawBy[s.id] ?? 0,
  units: unitsBy[s.id] ?? 0,
  geometry: slim(s.geometry),
}))

const worst = top.map((t) => ({ address: t.address, open: +t.open, area: areaAt(shapes, [+t.lng, +t.lat]) }))

const out = { savedAt: new Date().toISOString(), since: RECENT, areas, worst, scofflaw: scofflawBuildings }
writeFileSync(new URL('../public/city.json', import.meta.url), JSON.stringify(out))
const total = areas.reduce((s, a) => s + a.open, 0)
console.log(`saved ${areas.length} neighborhoods, ${total.toLocaleString()} open violations, ${worst.length} buildings, ${scofflawBuildings.length} scofflaw buildings`)
console.log(`  no population for: ${areas.filter((a) => !a.pop).map((a) => a.name).join(', ') || 'none'}`)
