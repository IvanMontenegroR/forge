import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, X, Check, Camera, Sparkles, AlertCircle, SlidersHorizontal } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useProfile, useUserFoods, useNutritionByDate, useNutritionRange, qk } from '../data/hooks'
import { supabase, MEAL_FUNCTION } from '../lib/supabase'
import * as db from '../data/db'
import { todayStr, weekStart, addDays, WEEKDAY_NAMES, prettyDate } from '../lib/dates'
import { Card, Spinner } from '../components/ui'
import { DayMacros, LogItem } from '../components/nutrition'
import { aggregateByDate, dayStatus, fmtNum, sumLogs } from '../lib/nutrition'

const MEAL_MODELS = [
  { id: 'claude-opus-4-8', label: 'Opus 4.8 (más preciso)' },
  { id: 'claude-sonnet-5', label: 'Sonnet 5 (rápido)' },
  { id: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5 (económico)' },
]
const MEAL_MODEL_KEY = 'forge.meal.model'

// Redimensiona la imagen a un máximo razonable y devuelve { base64, media_type }
// para que el payload de la Edge Function quede liviano y confiable.
function fileToResizedBase64(file, maxSide = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const reader = new FileReader()
    reader.onload = () => { img.src = reader.result }
    reader.onerror = reject
    img.onerror = reject
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w; canvas.height = h
      canvas.getContext('2d').drawImage(img, 0, 0, w, h)
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      resolve({ base64: dataUrl.split(',')[1], media_type: 'image/jpeg' })
    }
    reader.readAsDataURL(file)
  })
}

export default function Nutrition() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [params] = useSearchParams()
  const { data: profile } = useProfile()
  const { data: foods } = useUserFoods()
  const today = todayStr()
  const from = weekStart()
  // Se puede llegar con ?date=YYYY-MM-DD (un día de la semana actual) desde Hoy.
  const [logDate, setLogDate] = useState(() => {
    const d = params.get('date')
    return d && d >= from && d <= addDays(from, 6) && d <= today ? d : today
  })
  const { data: logs } = useNutritionByDate(logDate)
  const { data: weekRows } = useNutritionRange(from, addDays(from, 6))
  const [custom, setCustom] = useState({ name: '', protein_g: '', kcal: '' })
  const [showCustom, setShowCustom] = useState(false)
  const fileRef = useRef(null)
  const [photoFiles, setPhotoFiles] = useState([])
  const [photoNote, setPhotoNote] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoErr, setPhotoErr] = useState(null)
  const [review, setReview] = useState(null) // { items:[{name,kcal,protein_g}] }
  const [photoModel, setPhotoModel] = useState(localStorage.getItem(MEAL_MODEL_KEY) || MEAL_MODELS[0].id)

  const byDay = useMemo(() => aggregateByDate(weekRows), [weekRows])

  if (!profile) return <div className="page"><Spinner /></div>

  const goal = profile.protein_goal_g || 145
  const kcalGoal = profile.target_kcal || 2050
  const { kcal: kcalTotal, protein: total } = sumLogs(logs)
  const status = dayStatus({ kcal: kcalTotal, kcalGoal, protein: total, proteinGoal: goal, hasData: (logs || []).length > 0, isPast: logDate < today })

  // Días de la semana actual (lun–dom) para elegir a qué día se registra.
  const weekDays = Array.from({ length: 7 }, (_, i) => ({ date: addDays(from, i), wd: i + 1 }))
  const isToday = logDate === today
  const dayTitle = isToday ? 'Hoy' : prettyDate(logDate).replace(/^\w/, (c) => c.toUpperCase())

  function invalidate() {
    qc.invalidateQueries({ queryKey: qk.nutrition(user.id, logDate) })
    qc.invalidateQueries({ queryKey: qk.nutritionWeek(user.id, weekStart()) })
    qc.invalidateQueries({ queryKey: ['nutritionRange'] }) // Progreso + rachas
  }

  async function add(food, qty = 1) {
    const row = await db.addNutrition(user.id, {
      food_id: food.id || null, name: food.name,
      protein_g: Number(food.protein_g) || 0, kcal: food.kcal ? Number(food.kcal) : null, qty,
      date: logDate,
    })
    invalidate()
    return row
  }

  // Alta de un toque con opción de deshacer.
  async function quickAdd(food) {
    const row = await add(food)
    toast.toast({
      type: 'success', title: `${food.name} agregado`, ttl: 5000,
      body: `${fmtNum(food.kcal)} kcal, ${fmtNum(food.protein_g)} g de proteína`,
      action: { label: 'Deshacer', onClick: async () => { await db.deleteNutrition(row.id); invalidate() } },
    })
  }

  async function saveLog(id, patch) {
    await db.updateNutrition(id, patch)
    invalidate()
  }

  async function addCustom() {
    if (!custom.name) return
    await quickAdd({ name: custom.name, protein_g: custom.protein_g || 0, kcal: custom.kcal || null })
    setCustom({ name: '', protein_g: '', kcal: '' })
    setShowCustom(false)
  }

  async function remove(id) {
    await db.deleteNutrition(id)
    invalidate()
  }

  async function duplicate(l) {
    await db.addNutrition(user.id, {
      food_id: l.food_id || null, name: l.name,
      protein_g: Number(l.protein_g) || 0, kcal: l.kcal ?? null, qty: Number(l.qty) || 1,
      date: logDate,
    })
    invalidate()
  }

  function resetMealInputs() {
    setPhotoFiles([]); setPhotoNote('')
  }

  function onFilesSelected(e) {
    setPhotoFiles(Array.from(e.target.files || []))
    e.target.value = '' // permite re-elegir las mismas
    setPhotoErr(null)
  }

  async function analyzeMeal(mode) {
    const files = photoFiles
    const note = photoNote.trim()
    if (!files.length && !note) { setPhotoErr('Agregá una foto o una descripción.'); return }
    setPhotoBusy(true); setPhotoErr(null)
    const allItems = []
    const notes = []
    let failed = 0
    // Con fotos: una llamada por foto (la descripción va como contexto en cada una).
    // Sin fotos: una sola llamada de texto.
    const calls = files.length
      ? files.map((file) => async () => {
          const { base64, media_type } = await fileToResizedBase64(file)
          return supabase.functions.invoke(MEAL_FUNCTION, { body: { image: base64, media_type, note, model: photoModel } })
        })
      : [async () => supabase.functions.invoke(MEAL_FUNCTION, { body: { note, model: photoModel } })]
    try {
      for (const call of calls) {
        try {
          const { data, error } = await call()
          if (error) throw error
          if (data?.error) throw new Error(data.error)
          const items = (data.items || []).map((it) => ({
            name: it.name || 'Comida',
            kcal: Math.round(Number(it.kcal) || 0),
            protein_g: Math.round(Number(it.protein_g) || 0),
          }))
          allItems.push(...items)
          if (data.note) notes.push(data.note)
        } catch { failed++ }
      }
      if (!allItems.length) throw new Error('No pude identificar comida. Probá con otra foto o descripción.')
      if (mode === 'save') {
        for (const it of allItems) await add(it)
        resetMealInputs()
        toast.success(`${allItems.length} ${allItems.length === 1 ? 'comida guardada' : 'comidas guardadas'}`)
      } else {
        setReview({ items: allItems, note: notes.join(' ') })
      }
      if (failed && files.length) setPhotoErr(`${failed} de ${files.length} foto(s) no se pudieron analizar; el resto sí.`)
    } catch (err) {
      setPhotoErr(err.message || 'No se pudo analizar.')
    } finally {
      setPhotoBusy(false)
    }
  }

  async function saveReview() {
    for (const it of review.items) {
      if (!it.name) continue
      await add({ name: it.name, protein_g: Number(it.protein_g) || 0, kcal: Number(it.kcal) || null })
    }
    setReview(null)
    resetMealInputs()
  }

  function editItem(i, patch) {
    setReview((r) => ({ ...r, items: r.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) }))
  }
  function removeItem(i) {
    setReview((r) => ({ ...r, items: r.items.filter((_, idx) => idx !== i) }))
  }

  const reviewKcal = review?.items.reduce((s, it) => s + (Number(it.kcal) || 0), 0) || 0
  const reviewProt = review?.items.reduce((s, it) => s + (Number(it.protein_g) || 0), 0) || 0

  return (
    <div className="page">
      <div className="page-head"><p className="eyebrow">Registrar comida</p><h1>{dayTitle}</h1></div>

      {/* Selector de día (semana lun–dom): se registra en el día elegido */}
      <div className="daystrip">
        {weekDays.map((d) => {
          const agg = byDay.get(d.date)
          return (
            <button key={d.date} aria-pressed={d.date === logDate} onClick={() => setLogDate(d.date)}
              aria-label={`${WEEKDAY_NAMES[d.wd]} ${d.date.slice(8)}${d.date === today ? ', hoy' : ''}`}>
              <span className="wd">{d.date === today ? 'Hoy' : WEEKDAY_NAMES[d.wd]}</span>
              <span className="dn">{Number(d.date.slice(8))}</span>
              <span className={`st ${agg ? (agg.kcal > kcalGoal ? 'over' : 'ok') : ''}`} />
            </button>
          )
        })}
      </div>

      <Card>
        <div className="row between" style={{ marginBottom: 16 }}>
          <span className="label-caps">{isToday ? 'Hoy' : 'Resumen del día'}</span>
          <span className={`pill ${status.tone}`}>{status.label}</span>
        </div>
        <DayMacros kcal={kcalTotal} kcalGoal={kcalGoal} protein={total} proteinGoal={goal} compact />
      </Card>

      <Card title="Agregar rápido">
        <div className="food-grid">
          {(foods || []).map((f) => (
            <button key={f.id} className="food-tile" onClick={() => quickAdd(f)} title={f.serving || ''}>
              <span className="name">{f.name}</span>
              <span className="meta">
                <span className="g">{Number(f.protein_g) > 0 ? `+${fmtNum(f.protein_g)} g` : ''}</span>
                <span className="k">{f.kcal != null ? `${fmtNum(f.kcal)} kcal` : ''}</span>
              </span>
            </button>
          ))}
          <button className="food-tile dashed" onClick={() => setShowCustom((v) => !v)} aria-expanded={showCustom}>
            <Plus size={16} /> Otro
          </button>
        </div>
        {showCustom && (
          <div className="col gap-8 mt-12">
            <input className="input" placeholder="Nombre" aria-label="Nombre" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
            <div className="row gap-8">
              <input className="input num grow" placeholder="kcal" aria-label="kcal" inputMode="numeric" value={custom.kcal} onChange={(e) => setCustom({ ...custom, kcal: e.target.value })} />
              <input className="input num grow" placeholder="g prot" aria-label="gramos de proteína" inputMode="decimal" value={custom.protein_g} onChange={(e) => setCustom({ ...custom, protein_g: e.target.value })} />
              <button className="btn btn-primary btn-icon" onClick={addCustom} aria-label="agregar"><Check size={18} /></button>
            </div>
          </div>
        )}
      </Card>

      <Card title="Foto o descripción">
        <textarea className="input" rows={2} placeholder="Ej: milanesa con puré y un vaso de coca" aria-label="Descripción de la comida"
          value={photoNote} onChange={(e) => setPhotoNote(e.target.value)} />

        <div className="row gap-8 mt-12">
          <button className="btn btn-ghost" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
            <Camera size={16} /> {photoFiles.length ? `${photoFiles.length} foto${photoFiles.length > 1 ? 's' : ''}` : 'Fotos'}
          </button>
          {photoFiles.length > 0 && (
            <button className="btn btn-ghost btn-icon" onClick={() => setPhotoFiles([])} aria-label="quitar fotos"><X size={16} /></button>
          )}
          <button className="btn btn-light grow" onClick={() => analyzeMeal('review')} disabled={photoBusy}>
            <Sparkles size={16} /> Analizar
          </button>
        </div>
        <button className="link-btn mt-12" onClick={() => analyzeMeal('save')} disabled={photoBusy}>
          <Check size={14} /> Analizar y guardar sin revisar
        </button>

        <details className="opts mt-8">
          <summary><SlidersHorizontal size={13} /> Modelo: {MEAL_MODELS.find((m) => m.id === photoModel)?.label || photoModel}</summary>
          <select className="select input mt-8" aria-label="Modelo de análisis" value={photoModel}
            onChange={(e) => { setPhotoModel(e.target.value); localStorage.setItem(MEAL_MODEL_KEY, e.target.value) }}>
            {MEAL_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </details>

        <input ref={fileRef} type="file" accept="image/*" multiple onChange={onFilesSelected} style={{ display: 'none' }} />
        {photoBusy && <div className="mt-12"><Spinner label="Analizando…" /></div>}
        {photoErr && (
          <div className="pill danger" style={{ width: '100%', justifyContent: 'flex-start', marginTop: 12, borderRadius: 12, padding: '8px 12px' }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} /> {photoErr}
          </div>
        )}
      </Card>

      {review && (
        <Card title="Revisar estimación" action={<button className="btn btn-ghost btn-icon btn-sm" onClick={() => setReview(null)} aria-label="cerrar"><X size={16} /></button>}>
          <p className="faint" style={{ fontSize: '0.8rem', marginBottom: 10 }}>Es una estimación. Ajustá lo que haga falta antes de guardar.</p>
          <div className="col gap-8">
            {review.items.map((it, i) => (
              <div key={i} className="col gap-8" style={{ paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                <div className="row gap-8">
                  <input className="input grow" value={it.name} aria-label="Nombre" onChange={(e) => editItem(i, { name: e.target.value })} />
                  <button className="btn btn-ghost btn-icon" onClick={() => removeItem(i)} aria-label="quitar"><X size={16} /></button>
                </div>
                <div className="row gap-8">
                  <label className="row gap-6 grow faint" style={{ fontSize: '0.8rem' }}>
                    <input className="input num" inputMode="numeric" value={it.kcal} onChange={(e) => editItem(i, { kcal: e.target.value })} /> <span style={{ whiteSpace: 'nowrap' }}>kcal</span>
                  </label>
                  <label className="row gap-6 grow faint" style={{ fontSize: '0.8rem' }}>
                    <input className="input num" inputMode="numeric" value={it.protein_g} onChange={(e) => editItem(i, { protein_g: e.target.value })} /> <span style={{ whiteSpace: 'nowrap' }}>g prot</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
          {review.note && <p className="faint mt-12" style={{ fontSize: '0.78rem' }}>{review.note}</p>}
          <div className="row between mt-12">
            <span className="label-caps">Total</span>
            <span className="num" style={{ fontWeight: 600 }}>{fmtNum(reviewKcal)} kcal <span style={{ color: 'var(--prot)', marginLeft: 8 }}>{fmtNum(reviewProt)} g prot</span></span>
          </div>
          <button className="btn btn-primary btn-block btn-lg mt-12" onClick={saveReview} disabled={!review.items.length}>
            <Check size={18} /> Guardar {review.items.length} {review.items.length === 1 ? 'comida' : 'comidas'}
          </button>
        </Card>
      )}

      <Card>
        <div className="row between" style={{ marginBottom: 4 }}>
          <span className="label-caps">{isToday ? 'Comidas de hoy' : 'Comidas del día'}</span>
          <span className="faint num" style={{ fontSize: '0.78rem' }}>{logs?.length || 0} {logs?.length === 1 ? 'registro' : 'registros'}</span>
        </div>
        {logs?.length ? (
          logs.map((l) => <LogItem key={l.id} log={l} onSave={saveLog} onDuplicate={duplicate} onRemove={remove} />)
        ) : <p className="faint center" style={{ padding: '18px 0 8px' }}>Nada registrado {isToday ? 'todavía' : 'ese día'}.</p>}
      </Card>

      <p className="faint center mt-16" style={{ fontSize: '0.78rem' }}>
        Techo de {fmtNum(kcalGoal)} kcal y meta de {goal} g de proteína. Las estimaciones por foto son aproximadas.
      </p>
    </div>
  )
}
