// City-wide math for the home page and the grade on a building report. Pure functions, so they are tested.

const YEAR = 365 * 864e5

// Same cut points as Pulse's neighborhood grades.
export const gradeOf = (score) => (score >= 0.8 ? 'A' : score >= 0.6 ? 'B' : score >= 0.4 ? 'C' : score >= 0.2 ? 'D' : 'F')

// Share of values strictly greater than v, so the lowest (best) value scores near 1.
export function betterThan(values, v) {
  if (values.length < 2) return 1
  return values.filter((x) => x > v).length / (values.length - 1)
}

// Ray casting, from Pulse's score.js. Works on GeoJSON Polygon and MultiPolygon in [lng, lat].
export function contains(geometry, [x, y]) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  let inside = false
  for (const ring of polys.flat()) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

export const areaAt = (areas, point) => areas.find((a) => contains(a.geometry, point))?.id ?? null

// Per 1,000 residents, so big and small neighborhoods compare fairly.
export const per1k = (n, pop) => (pop > 0 ? (n / pop) * 1000 : null)

// Grades every neighborhood on open recent violations per 1,000 residents: fewer is better.
// Areas with no population figure get no grade rather than a made-up one.
export function gradeAreas(areas) {
  const withRate = areas.map((a) => ({ ...a, rate: per1k(a.open, a.pop), complaintRate: per1k(a.complaints, a.pop) }))
  const rates = withRate.filter((a) => a.rate != null).map((a) => a.rate)
  return withRate.map((a) => (a.rate == null ? { ...a, grade: null } : { ...a, grade: gradeOf(betterThan(rates, a.rate)) }))
}

// One letter for one building, from the same facts as the verdict line. Never an A+ "safe": A means no red flags on file.
export function buildingGrade(s) {
  if (s.scofflaw || s.recentOpen >= 10) return 'F'
  if (s.recentOpen >= 5) return 'D'
  if (s.recentOpen > 0) return 'C'
  if (s.open > 0 || s.complaintsLastYear >= 3) return 'B'
  return 'A'
}

// Violations per year for the last `years` years, oldest first, split into still open and fixed.
export function byYear(violations, now = Date.now(), years = 10) {
  const end = new Date(now).getFullYear()
  const rows = Array.from({ length: years }, (_, i) => ({ year: end - years + 1 + i, open: 0, fixed: 0 }))
  for (const v of violations) {
    const y = new Date(v.violation_date).getFullYear()
    const row = rows[y - (end - years + 1)]
    if (!row) continue
    if (v.violation_status === 'OPEN') row.open++
    else row.fixed++
  }
  return rows
}

export const isRecent = (date, now = Date.now()) => now - new Date(date).getTime() < 2 * YEAR
