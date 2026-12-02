import { describe, expect, it } from 'vitest'
import { areaAt, betterThan, buildingGrade, byYear, gradeAreas, gradeOf, per1k } from './city.js'

const square = (x, y) => ({ type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] })

describe('neighborhood grades', () => {
  it('uses the same cut points as Pulse', () => {
    expect([0.9, 0.7, 0.5, 0.3, 0.1].map(gradeOf)).toEqual(['A', 'B', 'C', 'D', 'F'])
  })

  it('ranks the lowest rate best and the highest worst', () => {
    expect(betterThan([1, 2, 3], 1)).toBe(1)
    expect(betterThan([1, 2, 3], 3)).toBe(0)
  })

  it('grades on violations per 1,000 residents, so a big area is not punished for size', () => {
    const graded = gradeAreas([
      { id: '1', open: 100, pop: 100_000 },   // 1 per 1k
      { id: '2', open: 50, pop: 1_000 },      // 50 per 1k
      { id: '3', open: 10, pop: 2_000 },      // 5 per 1k
    ])
    expect(graded.map((a) => a.grade)).toEqual(['A', 'F', 'C'])
    expect(graded[0].rate).toBe(1)
  })

  it('gives no grade when there is no population figure', () => {
    expect(gradeAreas([{ id: '1', open: 5, pop: null }])[0].grade).toBeNull()
    expect(per1k(5, 0)).toBeNull()
  })

  it('finds which neighborhood a point is in', () => {
    const areas = [{ id: 'a', geometry: square(0, 0) }, { id: 'b', geometry: square(2, 0) }]
    expect(areaAt(areas, [2.5, 0.5])).toBe('b')
    expect(areaAt(areas, [9, 9])).toBeNull()
  })
})

describe('building grade', () => {
  const base = { scofflaw: false, recentOpen: 0, open: 0, complaintsLastYear: 0 }
  it('fails scofflaw buildings and buildings with 10+ recent open violations', () => {
    expect(buildingGrade({ ...base, scofflaw: true })).toBe('F')
    expect(buildingGrade({ ...base, recentOpen: 10 })).toBe('F')
  })
  it('steps down with recent open violations', () => {
    expect(buildingGrade({ ...base, recentOpen: 5 })).toBe('D')
    expect(buildingGrade({ ...base, recentOpen: 1 })).toBe('C')
  })
  it('gives a B for old unfixed violations or repeated complaints', () => {
    expect(buildingGrade({ ...base, open: 2 })).toBe('B')
    expect(buildingGrade({ ...base, complaintsLastYear: 3 })).toBe('B')
  })
  it('gives an A only when nothing is flagged', () => {
    expect(buildingGrade(base)).toBe('A')
  })
})

describe('violations by year', () => {
  it('counts open and fixed per year and drops anything older than the window', () => {
    const now = new Date('2026-06-01').getTime()
    const rows = byYear([
      { violation_date: '2026-02-01', violation_status: 'OPEN' },
      { violation_date: '2026-03-01', violation_status: 'COMPLIED' },
      { violation_date: '2024-05-01', violation_status: 'OPEN' },
      { violation_date: '2001-01-01', violation_status: 'OPEN' },
    ], now, 3)
    expect(rows).toEqual([
      { year: 2024, open: 1, fixed: 0 },
      { year: 2025, open: 0, fixed: 0 },
      { year: 2026, open: 1, fixed: 1 },
    ])
  })
})
