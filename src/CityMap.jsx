import { useMemo } from 'react'

const W = 300  // viewBox width; height follows Chicago's shape
export const GRADES = ['A', 'B', 'C', 'D', 'F']
export const title = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())

// All 77 neighborhoods as one SVG filled by grade, drawn straight from the boundary data (same as Pulse's map).
// Tapping an area opens its page; keyboard and screen-reader users get the same pages from the table and lists,
// so the map stays out of the tab order.
export default function CityMap({ areas, highlight = null, legend = false, className = '' }) {
  const { shapes, h } = useMemo(() => {
    const rings = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).flat()
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const a of areas) for (const r of rings(a.geometry)) for (const [x, y] of r) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180) // longitude degrees shrink with latitude
    const s = W / ((x1 - x0) * k)
    const shapes = areas.map((a) => ({
      id: a.id, grade: a.grade ?? 'none', name: title(a.name),
      d: rings(a.geometry).map((r) => 'M' + r.map(([x, y]) => `${((x - x0) * k * s).toFixed(1)},${((y1 - y) * s).toFixed(1)}`).join('L') + 'Z').join(''),
    }))
    return { shapes, h: Math.ceil((y1 - y0) * s) }
  }, [areas])

  return (
    <figure className={`citymap ${className}`}>
      <svg viewBox={`0 0 ${W} ${h}`} aria-hidden="true" focusable="false">
        {[...shapes].sort((a, b) => (a.id === highlight) - (b.id === highlight)).map((p) => (
          <a key={p.id} href={`#area/${p.id}`} tabIndex={-1}>
            <path d={p.d} className={`fill${p.grade}${highlight && p.id !== highlight ? ' dim' : ''}${p.id === highlight ? ' here' : ''}`}>
              <title>{`${p.name}: ${p.grade}`}</title>
            </path>
          </a>
        ))}
      </svg>
      {legend && (
        <figcaption>
          {GRADES.map((g) => <span key={g}><i className={`fill${g}`} />{g}</span>)}
          <span className="muted">Tap a neighborhood</span>
        </figcaption>
      )}
    </figure>
  )
}
