import { Dumbbell, Flame, Check } from 'lucide-react'
import { useProfile, useTrainingStreak, useNutritionStreak } from '../data/hooks'
import { Card, Spinner, ProgressBar } from '../components/ui'
import { fmtNum } from '../lib/nutrition'
import { todayStr, weekStart, addDays, WEEKDAY_NAMES } from '../lib/dates'

export default function Rachas() {
  const { data: profile } = useProfile()
  const train = useTrainingStreak()
  const nut = useNutritionStreak()

  if (!profile) return <div className="page"><Spinner /></div>

  return (
    <div className="page">
      <div className="page-head"><p className="eyebrow">Rachas</p><h1>Constancia</h1></div>

      {/* Nutrición: días */}
      <NutritionStreakCard streak={nut} kcalGoal={profile.target_kcal || 2050} />

      {/* Entrenamiento: semanas por frecuencia */}
      <TrainingStreakCard streak={train} />
    </div>
  )
}

function StreakHead({ icon: Icon, on, value, unit, sub }) {
  return (
    <div className="row gap-12" style={{ marginBottom: 18 }}>
      <span className="lead" style={{ width: 44, height: 44, background: on ? 'var(--accent-soft)' : 'var(--surface-2)', color: on ? 'var(--accent)' : 'var(--text-faint)' }}>
        <Icon size={21} />
      </span>
      <div className="col" style={{ gap: 2 }}>
        <span className="num" style={{ fontSize: '1.9rem', fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1 }}>
          {value} <span className="faint" style={{ fontSize: '0.95rem', fontWeight: 500, letterSpacing: 0 }}>{unit}</span>
        </span>
        <span className="faint" style={{ fontSize: '0.8rem' }}>{sub}</span>
      </div>
    </div>
  )
}

function NutritionStreakCard({ streak, kcalGoal }) {
  const today = todayStr()
  const byDate = new Map((streak.days || []).map((d) => [d.date, d.status]))
  // Últimas 4 semanas (lun–dom), alineadas por día de semana.
  const start = addDays(weekStart(today), -21)
  const cells = Array.from({ length: 28 }, (_, i) => {
    const date = addDays(start, i)
    return { date, status: date > today ? 'future' : byDate.get(date) || 'skip' }
  })
  return (
    <Card title="Nutrición">
      <StreakHead icon={Flame} on={streak.current > 0} value={streak.current} unit={streak.current === 1 ? 'día' : 'días'}
        sub={`Récord: ${streak.longest} ${streak.longest === 1 ? 'día' : 'días'}`} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {WEEKDAY_NAMES.slice(1).map((n, i) => (
          <span key={i} className="faint center" style={{ fontSize: '0.68rem', fontWeight: 600 }}>{n[0]}</span>
        ))}
        {cells.map((c) => <Dot key={c.date} status={c.status} date={c.date} isToday={c.date === today} />)}
      </div>
      <div className="legend mt-16">
        <span><Dot status="good" mini /> Bajo el techo</span>
        <span><Dot status="bad" mini /> Sobre el techo</span>
        <span><Dot status="skip" mini /> Sin registro</span>
      </div>
      <p className="faint mt-12" style={{ fontSize: '0.78rem' }}>
        Cuenta los días en los que quedaste bajo tu techo de {fmtNum(kcalGoal)} kcal. Podés pasarte hasta 2 días por semana sin cortarla.
      </p>
    </Card>
  )
}

function TrainingStreakCard({ streak }) {
  const weeks = [...(streak.weeks || [])].reverse() // cronológico
  return (
    <Card title="Entrenamiento">
      <StreakHead icon={Dumbbell} on={streak.current > 0} value={streak.current} unit={streak.current === 1 ? 'semana' : 'semanas'}
        sub={`Récord: ${streak.longest}. Esta semana ${streak.thisWeek} de ${streak.goal}`} />

      <div className="col gap-12">
        {weeks.map((w) => (
          <div key={w.weekStart} className="col gap-6">
            <div className="row between" style={{ fontSize: '0.8rem' }}>
              <span className="row gap-6 muted">
                Semana del {Number(w.weekStart.slice(8))}/{Number(w.weekStart.slice(5, 7))}
                {w.met && <Check size={13} color="var(--success)" />}
              </span>
              <span className="faint num">{w.count} de {streak.goal}</span>
            </div>
            <ProgressBar value={w.count} max={streak.goal} variant={w.met ? 'success' : ''} />
          </div>
        ))}
      </div>
      <p className="faint mt-16" style={{ fontSize: '0.78rem' }}>
        Rutina rotativa: entrenás cualquier día y seguís la secuencia. La racha cuenta semanas seguidas con {streak.goal} entrenos o más.
      </p>
    </Card>
  )
}

const DOT = {
  good: { background: 'var(--success-soft)', color: 'var(--success)' },
  bad: { background: 'var(--danger-soft)', color: 'var(--danger)' },
  skip: { background: 'var(--surface-2)', color: 'var(--text-faint)' },
  future: { background: 'transparent', color: 'var(--surface-3)' },
}

function Dot({ status, date, mini, isToday }) {
  const st = DOT[status] || DOT.skip
  if (mini) return <span style={{ width: 11, height: 11, borderRadius: 4, background: st.color, opacity: status === 'skip' ? 0.5 : 1, display: 'inline-block' }} />
  return (
    <span title={`${date}: ${status}`} className="num" style={{
      ...st, aspectRatio: '1', borderRadius: 10, display: 'grid', placeItems: 'center', fontSize: '0.8rem', fontWeight: 600,
      border: `1px solid ${isToday ? 'var(--text-muted)' : 'transparent'}`,
    }}>
      {Number(date.slice(8))}
    </span>
  )
}
