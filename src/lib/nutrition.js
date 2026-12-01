// Cálculos de nutrición compartidos entre Hoy, Nutrición, Progreso y Rachas.

// Formatea con separador de miles también en números de 4 cifras (1.550, 12.600).
const numFmt = new Intl.NumberFormat('es', { useGrouping: 'always', maximumFractionDigits: 0 })
export const fmtNum = (n) => numFmt.format(Math.round(Number(n) || 0))

export function sumLogs(logs) {
  return (logs || []).reduce((acc, n) => {
    const qty = Number(n.qty || 1)
    acc.kcal += Number(n.kcal || 0) * qty
    acc.protein += Number(n.protein_g || 0) * qty
    return acc
  }, { kcal: 0, protein: 0 })
}

export function aggregateByDate(rows) {
  const m = new Map()
  for (const n of rows || []) {
    const qty = Number(n.qty || 1)
    const cur = m.get(n.date) || { kcal: 0, protein_g: 0 }
    cur.kcal += Number(n.kcal || 0) * qty
    cur.protein_g += Number(n.protein_g || 0) * qty
    m.set(n.date, cur)
  }
  return m
}

// Piso de proteína: el mínimo aceptable del día (~90% de la meta, redondeado a 5 g).
export const proteinFloor = (goal) => Math.round((goal * 0.9) / 5) * 5

// Estado del día para la pastilla del resumen.
export function dayStatus({ kcal, kcalGoal, protein, proteinGoal, hasData = true, isPast = false }) {
  if (!hasData) return { label: 'Sin registro', tone: '' }
  if (kcal > kcalGoal) return { label: 'Sobre el techo', tone: 'danger' }
  if (protein >= proteinGoal) return { label: 'Día cumplido', tone: 'success' }
  if (isPast) return protein >= proteinFloor(proteinGoal) ? { label: 'Piso cumplido', tone: 'prot' } : { label: 'Faltó proteína', tone: 'warn' }
  return { label: 'En curso', tone: '' }
}

// Comidas del quick-add que mejor cierran la proteína del día sin pasar el techo.
export function closers(foods, kcalLeft, protLeft) {
  if (protLeft <= 0) return []
  const ranked = (foods || [])
    .filter((f) => Number(f.protein_g) >= 10 && Number(f.kcal) > 0)
    .sort((a, b) => b.protein_g / b.kcal - a.protein_g / a.kcal)
  const fit = ranked.filter((f) => Number(f.kcal) <= kcalLeft)
  return (fit.length ? fit : ranked.slice(0, 1)).slice(0, 3)
}
