import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { Trophy, Dumbbell, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import * as db from '../data/db'
import {
  useProfile, useProgramDays, useExerciseHistory, useSessions,
  useNutritionRange, qk,
} from '../data/hooks'
import { weekStart, addDays, todayStr, WEEKDAY_NAMES } from '../lib/dates'
import { Card, Spinner, Empty, Stat, ProgressBar } from '../components/ui'
import { LogItem, WeekBars, WeekLegend } from '../components/nutrition'
import { aggregateByDate, fmtNum } from '../lib/nutrition'

export default function Progress() {
  const { data: profile } = useProfile()
  const [tab, setTab] = useState('nutricion') // nutricion | entreno

  if (!profile) return <div className="page"><Spinner /></div>

  return (
    <div className="page">
      <div className="page-head"><p className="eyebrow">Progreso</p><h1>Tu progreso</h1></div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'nutricion'} onClick={() => setTab('nutricion')}>Nutrición</button>
        <button role="tab" aria-selected={tab === 'entreno'} onClick={() => setTab('entreno')}>Entrenamiento</button>
      </div>

      {tab === 'nutricion' ? <NutritionProgress profile={profile} /> : <TrainingProgress profile={profile} />}
    </div>
  )
}

// ───────────────────────── Nutrición ─────────────────────────

function NutritionProgress({ profile }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const proteinGoal = profile.protein_goal_g || 145
  const kcalGoal = profile.target_kcal || 2050
  const today = todayStr()

  const [weekOff, setWeekOff] = useState(0)
  const [openDate, setOpenDate] = useState(null)

  function invalidateNut() {
    qc.invalidateQueries({ queryKey: ['nutrition'] })
    qc.invalidateQueries({ queryKey: ['nutritionRange'] })
    qc.invalidateQueries({ queryKey: qk.nutritionWeek(user.id, weekStart()) })
  }
  async function saveNut(id, patch) {
    await db.updateNutrition(id, patch)
    invalidateNut()
  }
  async function removeNut(id) {
    await db.deleteNutrition(id)
    invalidateNut()
  }
  async function duplicateNut(l) {
    await db.addNutrition(user.id, {
      food_id: l.food_id || null, name: l.name,
      protein_g: Number(l.protein_g) || 0, kcal: l.kcal ?? null, qty: Number(l.qty) || 1,
      date: l.date,
    })
    invalidateNut()
  }
  const from = addDays(weekStart(), weekOff * 7)
  const to = addDays(from, 6)
  const { data: weekRows, isLoading } = useNutritionRange(from, to)
  const byDay = useMemo(() => aggregateByDate(weekRows), [weekRows])

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i)
    const agg = byDay.get(date) || { kcal: 0, protein_g: 0 }
    return {
      date, wd: i + 1, hasData: byDay.has(date), isFuture: date > today,
      kcal: agg.kcal, protein_g: agg.protein_g,
      proteinReached: agg.protein_g >= proteinGoal,
      kcalOver: agg.kcal > kcalGoal,
    }
  }), [from, byDay, proteinGoal, kcalGoal, today])

  const logged = days.filter((d) => d.hasData)

  // Totales de la semana (no promedio) vs meta semanal (×7).
  const weekKcal = days.reduce((s, d) => s + d.kcal, 0)
  const weekProt = days.reduce((s, d) => s + d.protein_g, 0)
  const weekKcalGoal = kcalGoal * 7
  const weekProtGoal = proteinGoal * 7
  const kcalLeft = weekKcalGoal - weekKcal

  const fmtDay = (d) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`
  const openDay = days.find((d) => d.date === openDate)
  const openItems = openDay ? (weekRows || []).filter((r) => r.date === openDate) : []

  return (
    <>
      {/* Navegación de semana */}
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { setWeekOff((o) => o - 1); setOpenDate(null) }} aria-label="semana anterior"><ChevronLeft size={18} /></button>
        <div className="center grow">
          <strong style={{ fontSize: '0.95rem' }}>{weekOff === 0 ? 'Esta semana' : weekOff === -1 ? 'Semana pasada' : `Semana del ${fmtDay(from)}`}</strong>
          <div className="faint num" style={{ fontSize: '0.76rem' }}>{fmtDay(from)} al {fmtDay(to)}</div>
        </div>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { setWeekOff((o) => Math.min(0, o + 1)); setOpenDate(null) }} disabled={weekOff >= 0} aria-label="semana siguiente"><ChevronRight size={18} /></button>
      </div>

      {/* Totales de la semana (no promedio): calorías a la izquierda, proteína a la derecha. */}
      <Card>
        <div className="row between" style={{ marginBottom: 16 }}>
          <span className="label-caps">Totales de la semana</span>
          <span className="faint num" style={{ fontSize: '0.78rem' }}>{logged.length} de 7 días</span>
        </div>
        <div className="macros compact">
          <div className="macro">
            <span className="label-caps"><i className="dot kcal" /> Calorías</span>
            <div className={`big-num${kcalLeft < 0 ? ' danger' : ''}`}>{fmtNum(weekKcal)}</div>
            <span className="macro-sub">de {fmtNum(weekKcalGoal)} kcal</span>
            <ProgressBar value={weekKcal} max={weekKcalGoal} variant={kcalLeft < 0 ? 'danger' : 'kcal'} />
            <span className="macro-foot">
              {kcalLeft < 0 ? <><b>{fmtNum(-kcalLeft)}</b> sobre el techo</> : <><b>{fmtNum(kcalLeft)}</b> disponibles</>}
            </span>
          </div>
          <div className="macro">
            <span className="label-caps"><i className="dot prot" /> Proteína</span>
            <div className={`big-num${weekProt >= weekProtGoal ? ' success' : ''}`}>{fmtNum(weekProt)}<small>g</small></div>
            <span className="macro-sub">de {fmtNum(weekProtGoal)} g</span>
            <ProgressBar value={weekProt} max={weekProtGoal} variant={weekProt >= weekProtGoal ? 'success' : 'prot'} />
            <span className="macro-foot"><b>{logged.filter((d) => d.proteinReached).length}</b> de {logged.length} días cumplida</span>
          </div>
        </div>
        {/* Solo semanas pasadas: promedio por día registrado. */}
        {weekOff < 0 && logged.length > 0 && (
          <>
            <div className="divider" />
            <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
              <Stat label="Promedio de kcal por día" value={fmtNum(weekKcal / logged.length)} color={weekKcal / logged.length > kcalGoal ? 'var(--danger)' : undefined} />
              <Stat label="Promedio de proteína por día" value={fmtNum(weekProt / logged.length)} suffix="g" />
            </div>
          </>
        )}
      </Card>

      <Card>
        <div className="row between" style={{ marginBottom: 22 }}>
          <span className="label-caps">Día por día</span>
          <button className="link-btn" onClick={() => navigate('/nutrition')}><Plus size={14} /> Registrar</button>
        </div>
        {isLoading ? <Spinner /> : (
          <>
            <WeekBars days={days} kcalGoal={kcalGoal} proteinGoal={proteinGoal} today={today} selected={openDate}
              onSelect={(d) => setOpenDate(openDate === d.date ? null : d.date)} />
            <div className="divider" />
            {openDay ? (
              <>
                <div className="row between">
                  <strong>{WEEKDAY_NAMES[openDay.wd]} {fmtDay(openDay.date)}</strong>
                  <span className="num" style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                    <span style={{ color: openDay.kcalOver ? 'var(--danger)' : 'var(--text)' }}>{fmtNum(openDay.kcal)} kcal</span>
                    <span style={{ color: 'var(--prot)', marginLeft: 10 }}>{fmtNum(openDay.protein_g)} g prot{openDay.proteinReached ? <Check size={13} style={{ marginLeft: 3, verticalAlign: '-2px' }} /> : null}</span>
                  </span>
                </div>
                <div className="mt-8">
                  {openItems.length
                    ? openItems.map((l) => <LogItem key={l.id} log={l} onSave={saveNut} onDuplicate={duplicateNut} onRemove={removeNut} />)
                    : <p className="faint" style={{ fontSize: '0.84rem', padding: '8px 0' }}>Nada registrado ese día.</p>}
                </div>
              </>
            ) : (
              <>
                <WeekLegend />
                <p className="faint mt-12" style={{ fontSize: '0.8rem' }}>Tocá un día para ver y editar lo que comiste.</p>
              </>
            )}
          </>
        )}
      </Card>
    </>
  )
}

// ─────────────────────── Entrenamiento ───────────────────────

function TrainingProgress({ profile }) {
  const { data: programDays } = useProgramDays(profile?.active_program_id)
  const { data: sessions } = useSessions()

  const exercises = useMemo(() => {
    const map = new Map()
    for (const d of programDays || []) {
      for (const pde of d.program_day_exercises || []) {
        if (pde.exercise && !map.has(pde.exercise_id)) map.set(pde.exercise_id, pde.exercise)
      }
    }
    return [...map.values()]
  }, [programDays])

  const [selected, setSelected] = useState(null)
  const exId = selected || exercises[0]?.id

  const weekly = useMemo(() => {
    const byWeek = new Map()
    for (const s of sessions || []) {
      if (s.status !== 'completed') continue
      const w = weekStart(s.date)
      byWeek.set(w, (byWeek.get(w) || 0) + Number(s.total_volume_kg || 0))
    }
    return [...byWeek.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-8)
      .map(([w, v]) => ({ week: w.slice(5), Volumen: Math.round(v) }))
  }, [sessions])

  const completedCount = (sessions || []).filter((s) => s.status === 'completed').length

  return (
    <>
      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(2,1fr)', marginBottom: 14 }}>
        <Card style={{ padding: 14 }}><Stat label="Sesiones completadas" value={completedCount} /></Card>
        <Card style={{ padding: 14 }}><Stat label="Volumen esta semana" value={fmtNum(weekly.at(-1)?.Volumen ?? 0)} suffix="kg" /></Card>
      </div>

      <Card title="Volumen semanal">
        {weekly.length > 0 ? (
          <div style={{ height: 180 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <XAxis dataKey="week" stroke="var(--text-faint)" fontSize={11} />
                <YAxis stroke="var(--text-faint)" fontSize={11} />
                <Tooltip contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10 }} cursor={{ fill: 'var(--surface-2)' }} />
                <Bar dataKey="Volumen" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <Empty icon="🏋️" title="Sin sesiones todavía">Completá tu primer entrenamiento.</Empty>}
      </Card>

      <Card title="Por ejercicio">
        <div className="row wrap gap-8" style={{ marginBottom: 12 }}>
          {exercises.map((ex) => (
            <button key={ex.id} className="chip" aria-pressed={exId === ex.id} onClick={() => setSelected(ex.id)}>{ex.name}</button>
          ))}
        </div>
        {exId && <ExerciseChart exerciseId={exId} />}
      </Card>
    </>
  )
}

function ExerciseChart({ exerciseId }) {
  const { data: history, isLoading } = useExerciseHistory(exerciseId)

  const { data, pr, estPr } = useMemo(() => {
    const bySession = new Map()
    for (const s of history || []) {
      const date = s.session?.date
      if (!date) continue
      const w = Number(s.weight_kg)
      const e1rm = w * (1 + Number(s.reps) / 30) // Epley
      const cur = bySession.get(date) || { date, top: 0, e1rm: 0 }
      cur.top = Math.max(cur.top, w)
      cur.e1rm = Math.max(cur.e1rm, e1rm)
      bySession.set(date, cur)
    }
    const arr = [...bySession.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((d) => ({ date: d.date.slice(5), Peso: d.top, e1RM: Math.round(d.e1rm) }))
    const pr = arr.reduce((m, d) => Math.max(m, d.Peso), 0)
    const estPr = arr.reduce((m, d) => Math.max(m, d.e1RM), 0)
    return { data: arr, pr, estPr }
  }, [history])

  if (isLoading) return <Spinner />
  if (!data.length) return <Empty icon="📊" title="Sin registros">Registrá este ejercicio en una sesión.</Empty>

  return (
    <>
      <div className="row gap-12" style={{ marginBottom: 12 }}>
        <span className="pill accent"><Trophy size={14} /> PR {pr} kg</span>
        <span className="pill"><Dumbbell size={14} /> e1RM ~{estPr} kg</span>
      </div>
      <div style={{ height: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <XAxis dataKey="date" stroke="var(--text-faint)" fontSize={11} />
            <YAxis stroke="var(--text-faint)" fontSize={11} />
            <Tooltip contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10 }} />
            <Line type="monotone" dataKey="Peso" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3 }} />
            <Line type="monotone" dataKey="e1RM" stroke="var(--xp)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}
