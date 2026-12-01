import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Dumbbell, Moon, Pill, Footprints, Ruler, Camera,
  ChevronRight, Play, CheckCircle2, Plus,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import * as db from '../data/db'
import {
  useProfile, useProgramDays, useTodaySession, useNutritionToday, useNutritionRange,
  useSupplements, useSupplementLogs, useStepsToday, useUserFoods,
  useBodyMetrics, useTrainingStreak, useSessions, qk,
} from '../data/hooks'
import { isoWeekday, todayStr, weekStart, addDays, WEEKDAY_LONG, daysBetween } from '../lib/dates'
import { nextRotationDay } from '../lib/program'
import { Card, Spinner } from '../components/ui'
import { DayMacros, WeekBars, WeekLegend } from '../components/nutrition'
import { aggregateByDate, closers, dayStatus, fmtNum, sumLogs } from '../lib/nutrition'

export default function Today() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuth()
  const toast = useToast()
  const { data: profile } = useProfile()
  const { data: programDays } = useProgramDays(profile?.active_program_id)
  const { data: session } = useTodaySession()
  const { data: sessions } = useSessions()
  const { data: nutrition } = useNutritionToday()
  const { data: foods } = useUserFoods()
  const { data: supplements } = useSupplements()
  const { data: supLogs } = useSupplementLogs()
  const { data: steps } = useStepsToday()
  const { data: metrics } = useBodyMetrics()
  const train = useTrainingStreak()
  const [pickDay, setPickDay] = useState(false)

  const today = todayStr()
  const wd = isoWeekday()
  const from = weekStart()
  const { data: weekRows } = useNutritionRange(from, addDays(from, 6))
  const nextDay = useMemo(() => nextRotationDay(programDays, sessions), [programDays, sessions])

  const proteinGoal = profile?.protein_goal_g || 145
  const kcalGoal = profile?.target_kcal || 2050

  const week = useMemo(() => {
    const byDay = aggregateByDate(weekRows)
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(from, i)
      const agg = byDay.get(date) || { kcal: 0, protein_g: 0 }
      return { date, wd: i + 1, hasData: byDay.has(date), isFuture: date > today, kcal: agg.kcal, protein_g: agg.protein_g }
    })
    // Balance y proteína sobre los días ya cerrados (antes de hoy) con registro.
    const closed = days.filter((d) => d.date < today && d.hasData)
    return {
      days,
      closed: closed.length,
      balance: closed.reduce((s, d) => s + (d.kcal - kcalGoal), 0),
      protHit: closed.filter((d) => d.protein_g >= proteinGoal).length,
    }
  }, [weekRows, from, today, kcalGoal, proteinGoal])

  if (!profile) return <div className="page"><Spinner /></div>

  const { kcal: kcalToday, protein: proteinToday } = sumLogs(nutrition)
  const status = dayStatus({ kcal: kcalToday, kcalGoal, protein: proteinToday, proteinGoal, hasData: (nutrition || []).length > 0 })
  const kcalLeft = kcalGoal - kcalToday
  const protLeft = proteinGoal - proteinToday
  const suggestions = closers(foods, kcalLeft, protLeft)

  const activeSupps = (supplements || []).filter((s) => s.active)
  const suppsTaken = (supLogs || []).filter((l) => l.taken).length
  const stepGoal = profile.step_goal || 9000
  const lastMetric = metrics?.length ? metrics[metrics.length - 1] : null
  const photoDue = lastMetric ? daysBetween(lastMetric.date, today) >= (profile.photo_reminder_days || 14) : true

  const sessionDone = session?.status === 'completed'
  const dayList = [...(programDays || [])].sort((a, b) => a.order_index - b.order_index)
  const dateLabel = new Date(today + 'T00:00:00').toLocaleDateString('es', { day: 'numeric', month: 'long' })

  function invalidateNut() {
    qc.invalidateQueries({ queryKey: qk.nutrition(user.id, today) })
    qc.invalidateQueries({ queryKey: qk.nutritionWeek(user.id, weekStart()) })
    qc.invalidateQueries({ queryKey: ['nutritionRange'] })
  }

  async function quickAdd(food) {
    const row = await db.addNutrition(user.id, {
      food_id: food.id || null, name: food.name,
      protein_g: Number(food.protein_g) || 0, kcal: food.kcal ? Number(food.kcal) : null, qty: 1,
      date: today,
    })
    invalidateNut()
    toast.toast({
      type: 'success', title: `${food.name} agregado`, ttl: 5000,
      body: `${fmtNum(food.kcal)} kcal, ${fmtNum(food.protein_g)} g de proteína`,
      action: { label: 'Deshacer', onClick: async () => { await db.deleteNutrition(row.id); invalidateNut() } },
    })
  }

  return (
    <div className="page">
      <div className="page-head">
        <p className="eyebrow">{WEEKDAY_LONG[wd]} {dateLabel}</p>
        <h1>Hola, {profile.full_name?.split(' ')[0] || 'crack'}</h1>
      </div>

      {/* Hoy: lo que queda de calorías y lo que falta de proteína */}
      <Card>
        <div className="row between" style={{ marginBottom: 16 }}>
          <span className="label-caps">Hoy</span>
          <span className={`pill ${status.tone}`}>{status.label}</span>
        </div>
        <DayMacros kcal={kcalToday} kcalGoal={kcalGoal} protein={proteinToday} proteinGoal={proteinGoal} />

        {suggestions.length > 0 && (
          <div className="closer">
            <div className="row between" style={{ marginBottom: 10 }}>
              <span className="label-caps">{kcalLeft > 0 ? 'Para cerrar la proteína' : 'Lo más eficiente en proteína'}</span>
              <span className="faint" style={{ fontSize: '0.74rem' }}>tocá para sumar</span>
            </div>
            <div className="hscroll">
              {suggestions.map((f) => (
                <button key={f.id} className="food-tile sm" onClick={() => quickAdd(f)}>
                  <span className="name">{f.name}</span>
                  <span className="meta"><span className="g">+{fmtNum(f.protein_g)} g</span><span className="k">{fmtNum(f.kcal)} kcal</span></span>
                </button>
              ))}
            </div>
          </div>
        )}

        <button className="btn btn-primary btn-block btn-lg mt-16" onClick={() => navigate('/nutrition')}>
          <Plus size={18} strokeWidth={2.4} /> Registrar comida
        </button>
      </Card>

      {/* Semana lun–dom */}
      <Card>
        <div className="row between" style={{ marginBottom: 22 }}>
          <span className="label-caps">Esta semana</span>
          <button className="link-btn" onClick={() => navigate('/progress')}>Ver detalle <ChevronRight size={14} /></button>
        </div>
        <WeekBars days={week.days} kcalGoal={kcalGoal} proteinGoal={proteinGoal} today={today}
          onSelect={(d) => navigate(`/nutrition?date=${d.date}`)} />
        <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginTop: 18 }}>
          <div className="stat">
            <span className="l">Balance de calorías</span>
            {week.closed ? (
              <span className="v" style={{ color: week.balance > 0 ? 'var(--danger)' : 'var(--success)' }}>
                {week.balance > 0 ? '+' : '−'}{fmtNum(Math.abs(week.balance))}
              </span>
            ) : <span className="v faint">0</span>}
            <span className="l">{week.closed ? (week.balance > 0 ? 'kcal sobre el techo' : 'kcal bajo el techo') : 'se calcula desde mañana'}</span>
          </div>
          <div className="stat">
            <span className="l">Proteína cumplida</span>
            <span className="v">{week.protHit}<span className="faint" style={{ fontSize: '0.6em' }}> de {week.closed}</span></span>
            <span className="l">{week.closed === 1 ? 'día cerrado' : 'días cerrados'}</span>
          </div>
        </div>
        <div className="divider" />
        <WeekLegend />
      </Card>

      {/* Comidas de hoy */}
      {(nutrition || []).length > 0 && (
        <Card>
          <div className="row between" style={{ marginBottom: 4 }}>
            <span className="label-caps">Comidas de hoy</span>
            <button className="link-btn" onClick={() => navigate('/nutrition')}>Editar <ChevronRight size={14} /></button>
          </div>
          {nutrition.map((l) => {
            const qty = Number(l.qty || 1)
            return (
              <div key={l.id} className="log-row">
                <div className="log-main" style={{ cursor: 'default' }}>
                  <span className="name">{l.name}{qty > 1 ? <span className="faint"> ×{qty}</span> : null}</span>
                  <span className="vals">
                    <span className="k">{l.kcal != null ? `${fmtNum(l.kcal * qty)} kcal` : 'sin kcal'}</span>
                    <span className="g">{fmtNum(l.protein_g * qty)} g prot</span>
                  </span>
                </div>
              </div>
            )
          })}
        </Card>
      )}

      {/* Entrenamiento (rutina rotativa) */}
      <Card>
        <div className="row between" style={{ marginBottom: 14 }}>
          <span className="label-caps">Entrenamiento</span>
          <span className="faint num" style={{ fontSize: '0.78rem' }}>Esta semana {train.thisWeek} de {train.goal}</span>
        </div>
        {session ? (
          <>
            <div className="row between">
              <div className="row gap-12">
                <span className="lead" style={{ width: 44, height: 44, background: 'var(--accent-soft)', color: 'var(--accent)' }}><Dumbbell size={21} /></span>
                <div className="col" style={{ gap: 2 }}>
                  <strong style={{ fontSize: '1.05rem' }}>{session.title || 'Entrenamiento'}</strong>
                  <span className="muted" style={{ fontSize: '0.84rem' }}>{sessionDone ? 'Completada hoy' : 'En progreso'}</span>
                </div>
              </div>
              {sessionDone && <CheckCircle2 size={24} color="var(--success)" />}
            </div>
            <button className={`btn ${sessionDone ? 'btn-ghost' : 'btn-light'} btn-block mt-16`} onClick={() => navigate('/workout')}>
              {sessionDone ? <><CheckCircle2 size={17} /> Ver sesión</> : <><Play size={17} /> Continuar</>}
            </button>
          </>
        ) : nextDay ? (
          <>
            <div className="row gap-12">
              <span className="lead" style={{ width: 44, height: 44, background: 'var(--accent-soft)', color: 'var(--accent)' }}><Dumbbell size={21} /></span>
              <div className="col grow" style={{ gap: 2 }}>
                <strong style={{ fontSize: '1.05rem' }}>{nextDay.name}</strong>
                <span className="muted" style={{ fontSize: '0.84rem' }}>
                  {nextDay.program_day_exercises?.length || 0} ejercicios{nextDay.focus ? `, ${nextDay.focus.replace(/\s*·\s*/g, ', ').toLowerCase()}` : ''}
                </span>
              </div>
            </div>
            <button className="btn btn-light btn-block mt-16" onClick={() => navigate('/workout')}>
              <Play size={17} /> Empezar entrenamiento
            </button>
            <button className="link-btn mt-12" onClick={() => setPickDay((v) => !v)} style={{ width: '100%', justifyContent: 'center' }}>
              Elegir otro día
              <ChevronRight size={14} style={{ transform: pickDay ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }} />
            </button>
            {pickDay && (
              <div className="col gap-8 mt-12">
                {dayList.map((d) => (
                  <button key={d.id} className="list-row" onClick={() => navigate(`/workout?day=${d.id}`)}
                    style={{ background: 'var(--bg-elev)', border: `1px solid ${d.id === nextDay.id ? 'var(--border-strong)' : 'var(--border)'}`, borderRadius: 14, padding: 12, cursor: 'pointer', textAlign: 'left' }}>
                    <div className="grow">
                      <strong style={{ fontSize: '0.9rem' }}>{d.name}</strong>
                      {d.focus && <span className="faint" style={{ display: 'block', fontSize: '0.78rem' }}>{d.focus.replace(/\s*·\s*/g, ', ')}</span>}
                    </div>
                    {d.id === nextDay.id && <span className="pill accent">próximo</span>}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="center" style={{ padding: '8px 0' }}>
            <strong>No tenés un programa activo</strong>
            <p className="muted mt-8" style={{ fontSize: '0.88rem' }}>Generá o elegí uno desde tu perfil para arrancar.</p>
            <button className="btn btn-ghost btn-block mt-16" onClick={() => navigate('/profile')}>Ir a Programa</button>
          </div>
        )}
      </Card>

      {/* Accesos secundarios */}
      <div className="tile-grid">
        <Tile icon={Footprints} color="var(--info)" label={`Pasos de ${fmtNum(stepGoal)}`} value={fmtNum(steps || 0)} onClick={() => navigate('/cardio')} />
        <Tile icon={Pill} color="var(--success)" label="Suplementos" value={`${suppsTaken} de ${activeSupps.length}`} onClick={() => navigate('/supplements')} />
        <Tile icon={Ruler} color="var(--warn)" label="Peso" value={lastMetric?.weight_kg != null ? `${lastMetric.weight_kg} kg` : 'Registrar'} onClick={() => navigate('/metrics')} />
        <Tile icon={Moon} color="var(--xp)" label="Sueño" value="Registrar" onClick={() => navigate('/sleep')} />
      </div>

      {photoDue && (
        <Card className="mt-12">
          <div className="row gap-12">
            <span className="lead" style={{ width: 44, height: 44, background: 'var(--warn-soft)', color: 'var(--warn)' }}><Camera size={20} /></span>
            <div className="grow">
              <strong>Foto de progreso</strong>
              <p className="muted" style={{ fontSize: '0.82rem' }}>Tocan tus fotos cada {profile.photo_reminder_days || 14} días. Misma luz y pose.</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}

function Tile({ icon: Icon, color, label, value, onClick }) {
  return (
    <button className="tile" onClick={onClick}>
      <span className="lead" style={{ color }}><Icon size={18} /></span>
      <span className="col grow" style={{ gap: 1 }}>
        <span className="tv">{value}</span>
        <span className="tl">{label}</span>
      </span>
    </button>
  )
}
