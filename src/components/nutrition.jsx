// Piezas compartidas de nutrición: resumen del día, semana en barras y fila de comida.
import { useState } from 'react'
import { Check, Copy, Pencil, Trash2, X } from 'lucide-react'
import { ProgressBar } from './ui'
import { WEEKDAY_NAMES } from '../lib/dates'
import { fmtNum, proteinFloor } from '../lib/nutrition'

// Resumen del día: lo que queda de calorías y lo que falta de proteína.
export function DayMacros({ kcal, kcalGoal, protein, proteinGoal, compact = false }) {
  const kcalLeft = kcalGoal - kcal
  const over = kcalLeft < 0
  const protLeft = proteinGoal - protein
  const reached = protLeft <= 0
  const floor = proteinFloor(proteinGoal)
  const floorOk = protein >= floor

  return (
    <div className={`macros${compact ? ' compact' : ''}`}>
      <div className="macro">
        <span className="label-caps"><i className="dot kcal" /> Calorías</span>
        <div className={`big-num${over ? ' danger' : ''}`}>
          {over ? '+' : ''}{fmtNum(Math.abs(kcalLeft))}<small>kcal</small>
        </div>
        <span className="macro-sub">{over ? 'sobre el techo' : 'te quedan'}</span>
        <ProgressBar value={kcal} max={kcalGoal} variant={over ? 'danger' : 'kcal'} />
        <span className="macro-foot"><b>{fmtNum(kcal)}</b> de {fmtNum(kcalGoal)}</span>
      </div>
      <div className="macro">
        <span className="label-caps"><i className="dot prot" /> Proteína</span>
        <div className={`big-num${reached ? ' success' : ''}`}>
          {fmtNum(reached ? protein : protLeft)}<small>g</small>
        </div>
        <span className="macro-sub">
          {reached ? <><Check size={14} color="var(--success)" /> meta cumplida</> : 'te faltan'}
        </span>
        <div className="bar-wrap">
          <ProgressBar value={protein} max={proteinGoal} variant={reached ? 'success' : 'prot'} />
          {!reached && <i className="tick" style={{ left: `${(floor / proteinGoal) * 100}%` }} title={`Piso ${floor} g`} />}
        </div>
        <span className="macro-foot">
          {reached
            ? <><b>{fmtNum(protein)}</b> de {fmtNum(proteinGoal)}</>
            : <><b>{fmtNum(protein)}</b> de {fmtNum(proteinGoal)}, {floorOk ? 'piso cumplido' : `piso ${floor}`}</>}
        </span>
      </div>
    </div>
  )
}

// Semana lun–dom: una barra de calorías por día contra el techo y un punto si se cumplió la proteína.
// days: [{ date, wd, kcal, protein_g, hasData, isFuture }]
export function WeekBars({ days, kcalGoal, proteinGoal, today, selected, onSelect }) {
  const scale = Math.max(kcalGoal * 1.3, ...days.map((d) => d.kcal))
  const PLOT = 92
  return (
    <div className="weekbars-wrap">
      <div className="wb-ceiling" style={{ top: PLOT - (kcalGoal / scale) * PLOT }}><span>{fmtNum(kcalGoal)}</span></div>
      <div className="weekbars">
        {days.map((d) => {
          const over = d.kcal > kcalGoal
          const cls = ['wb-col', d.date === today ? 'today' : '', d.isFuture ? 'future' : '', selected === d.date ? 'selected' : ''].join(' ')
          const h = d.hasData ? Math.max(6, (d.kcal / scale) * PLOT) : d.isFuture ? PLOT * 0.5 : 4
          return (
            <button key={d.date} className={cls} onClick={() => onSelect?.(d)} disabled={!onSelect || d.isFuture}
              aria-label={`${WEEKDAY_NAMES[d.wd]} ${d.date.slice(8)}: ${d.hasData ? `${fmtNum(d.kcal)} kcal, ${fmtNum(d.protein_g)} g` : 'sin registro'}`}>
              <div className="wb-plot">
                {/* Si se pasó, el tramo por encima del techo va en rojo. */}
                <div className={`wb-bar ${d.hasData ? 'ok' : 'nodata'}`}
                  style={{ height: h, background: over ? `linear-gradient(to top, var(--kcal) ${(kcalGoal / d.kcal) * 100}%, var(--danger) ${(kcalGoal / d.kcal) * 100}%)` : undefined }} />
              </div>
              <span className="wb-day">{WEEKDAY_NAMES[d.wd][0]}</span>
              <span className={`wb-prot ${d.hasData ? (d.protein_g >= proteinGoal ? 'hit' : 'miss') : ''}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function WeekLegend() {
  return (
    <div className="legend">
      <span><i className="dot kcal" /> Calorías bajo el techo</span>
      <span><i className="dot danger" /> Sobre el techo</span>
      <span><i className="dot prot" /> Proteína cumplida</span>
    </div>
  )
}

// Fila de comida registrada. Al tocarla se despliegan las acciones (duplicar, editar, quitar).
export function LogItem({ log, onSave, onDuplicate, onRemove }) {
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState(null) // { name, protein_g, kcal }
  const qty = Number(log.qty || 1)

  async function save() {
    if (!edit?.name) return
    await onSave(log.id, {
      name: edit.name,
      protein_g: Number(edit.protein_g) || 0,
      kcal: edit.kcal === '' || edit.kcal == null ? null : Number(edit.kcal),
    })
    setEdit(null); setOpen(false)
  }

  if (edit) {
    return (
      <div className="log-row col gap-8" style={{ padding: '12px 0' }}>
        <input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Nombre" aria-label="Nombre" />
        <div className="row gap-8">
          <input className="input num grow" inputMode="numeric" value={edit.kcal} onChange={(e) => setEdit({ ...edit, kcal: e.target.value })} placeholder="kcal" aria-label="kcal" />
          <input className="input num grow" inputMode="decimal" value={edit.protein_g} onChange={(e) => setEdit({ ...edit, protein_g: e.target.value })} placeholder="g prot" aria-label="gramos de proteína" />
          <button className="btn btn-primary btn-icon" onClick={save} aria-label="guardar"><Check size={18} /></button>
          <button className="btn btn-ghost btn-icon" onClick={() => setEdit(null)} aria-label="cancelar"><X size={18} /></button>
        </div>
      </div>
    )
  }

  return (
    <div className="log-row">
      <button className="log-main" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="name">{log.name}{qty > 1 ? <span className="faint"> ×{qty}</span> : null}</span>
        <span className="vals">
          <span className="k">{log.kcal != null ? `${fmtNum(log.kcal * qty)} kcal` : 'sin kcal'}</span>
          <span className="g">{fmtNum(log.protein_g * qty)} g prot</span>
        </span>
      </button>
      {open && (
        <div className="log-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => { onDuplicate(log); setOpen(false) }}><Copy size={14} /> Duplicar</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ name: log.name, protein_g: log.protein_g ?? '', kcal: log.kcal ?? '' })}><Pencil size={14} /> Editar</button>
          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => onRemove(log.id)}><Trash2 size={14} /> Quitar</button>
        </div>
      )}
    </div>
  )
}
