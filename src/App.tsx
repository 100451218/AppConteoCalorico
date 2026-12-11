import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type FoodEntry = {
  id: string
  name: string
  quantity: number
  unit: string
  eatenAt?: string
  nutrition: {
    kcal?: number
    protein?: number
    fiber?: number
    salt?: number
    carbohydrates?: number
    fat?: number
  }
}

const STORAGE_KEY = 'conteo-calorico-foods'
const GOAL_KEY = 'conteo-calorico-goal'

const emptyForm = {
  name: '',
  quantity: '',
  unit: '',
  kcal: '',
  protein: '',
  fiber: '',
  salt: '',
  carbohydrates: '',
  fat: '',
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',')
}

function toDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function shiftDate(dateKey: string, offset: number) {
  const date = parseDateKey(dateKey)
  date.setDate(date.getDate() + offset)
  return toDateKey(date)
}

function loadFoods(): FoodEntry[] {
  const savedFoods = localStorage.getItem(STORAGE_KEY)
  if (!savedFoods) return []

  try {
    const parsed = JSON.parse(savedFoods) as FoodEntry[]
    const today = toDateKey(new Date())
    return parsed.map((food) => ({ ...food, eatenAt: food.eatenAt ?? today }))
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    return []
  }
}

function App() {
  const [foods, setFoods] = useState<FoodEntry[]>(loadFoods)
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()))
  const [calorieGoal, setCalorieGoal] = useState(() => Number(localStorage.getItem(GOAL_KEY)) || 2000)
  const calendarInputRef = useRef<HTMLInputElement>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    if (!isDialogOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsDialogOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isDialogOpen])

  const saveFoods = (nextFoods: FoodEntry[]) => {
    setFoods(nextFoods)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFoods))
  }

  const updateField = (field: keyof typeof emptyForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  const openDialog = () => {
    setForm(emptyForm)
    setIsDialogOpen(true)
  }

  const closeDialog = () => {
    setIsDialogOpen(false)
  }

  const optionalNumber = (value: string) => {
    if (value.trim() === '') return undefined
    return Number(value)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const quantity = Number(form.quantity)
    if (!form.name.trim() || !form.quantity.trim() || !Number.isFinite(quantity) || quantity <= 0) return

    const newFood: FoodEntry = {
      id: crypto.randomUUID(),
      eatenAt: selectedDate,
      name: form.name.trim(),
      quantity,
      unit: form.unit.trim() || 'Unidad',
      nutrition: {
        kcal: optionalNumber(form.kcal),
        protein: optionalNumber(form.protein),
        fiber: optionalNumber(form.fiber),
        salt: optionalNumber(form.salt),
        carbohydrates: optionalNumber(form.carbohydrates),
        fat: optionalNumber(form.fat),
      },
    }

    saveFoods([newFood, ...foods])
    closeDialog()
  }

  const nutritionSummary = (food: FoodEntry) => {
    const values = [
      ['Kcal', food.nutrition.kcal],
      ['Proteína', food.nutrition.protein],
      ['Fibra', food.nutrition.fiber],
      ['Sal', food.nutrition.salt],
      ['Hidratos', food.nutrition.carbohydrates],
      ['Grasas', food.nutrition.fat],
    ] as const

    return values
      .filter(([, value]) => value !== undefined)
      .map(([label, value]) => `${label} ${formatNumber(value!)}`)
      .join(' · ') 
  }

  const updateCalorieGoal = (value: string) => {
    const nextGoal = Number(value)
    if (!Number.isFinite(nextGoal) || nextGoal < 0) return

    setCalorieGoal(nextGoal)
    localStorage.setItem(GOAL_KEY, String(nextGoal))
  }

  const selectedDateObject = parseDateKey(selectedDate)
  const previousDate = shiftDate(selectedDate, -1)
  const nextDate = shiftDate(selectedDate, 1)
  const dayFoods = foods.filter((food) => food.eatenAt === selectedDate)
  const totalKcal = dayFoods.reduce((total, food) => total + (food.nutrition.kcal ?? 0), 0)
  const hasUnknownKcal = dayFoods.some((food) => food.nutrition.kcal === undefined)
  const progressWidth = calorieGoal > 0 ? Math.min(100, (totalKcal / calorieGoal) * 100) : 0
  const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(selectedDateObject)
  const weekdayLabel = new Intl.DateTimeFormat('es-ES', { weekday: 'long' }).format(selectedDateObject)
  const previousLabel = parseDateKey(previousDate)
  const nextLabel = parseDateKey(nextDate)

  const openCalendar = () => {
    const input = calendarInputRef.current
    if (!input) return

    if (typeof input.showPicker === 'function') {
      input.showPicker()
    } else {
      input.click()
    }
  }

  return (
    <main className="app-shell">

      <section className="calorie-section" aria-label="Conteo calórico del día">
        <strong className="calorie-consumed">
          {formatNumber(totalKcal)}{hasUnknownKcal ? ' ?' : ''}
        </strong>

        <div
          className="progress-track"
          role="progressbar"
          aria-label="Calorías consumidas"
          aria-valuemin={0}
          aria-valuemax={calorieGoal > 0 ? calorieGoal : undefined}
          aria-valuenow={Math.round(totalKcal)}
        >
          <div className="progress-fill" style={{ width: `${progressWidth}%` }} />
        </div>

        <input
          className="calorie-goal"
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={calorieGoal}
          onChange={(event) => updateCalorieGoal(event.target.value)}
          aria-label="Cantidad objetivo de calorías"
        />
      </section>

      <section className="date-section" aria-label="Selector de día">
        <p className="month-label">{monthLabel}</p>

        <input
          ref={calendarInputRef}
          className="calendar-input"
          type="date"
          value={selectedDate}
          onChange={(event) => event.target.value && setSelectedDate(event.target.value)}
          aria-label="Seleccionar día en el calendario"
        />

        <div className="day-navigation">
          <button className="day-arrow" type="button" onClick={() => setSelectedDate(previousDate)} aria-label="Día anterior">
            ‹
          </button>

          <button className="side-day previous-day" type="button" onClick={() => setSelectedDate(previousDate)}>
            {previousLabel.getDate()}
          </button>

          <button className="current-day" type="button" onClick={openCalendar}>
            <strong>{selectedDateObject.getDate()}</strong>
            <span>{weekdayLabel}</span>
          </button>

          <button className="side-day next-day" type="button" onClick={() => setSelectedDate(nextDate)}>
            {nextLabel.getDate()}
          </button>

          <button className="day-arrow" type="button" onClick={() => setSelectedDate(nextDate)} aria-label="Día siguiente">
            ›
          </button>
        </div>
      </section>

      <section className="food-list" aria-label="Lista de alimentos">
        {dayFoods.map((food) => (
          <article className="food-card" key={food.id}>
            <div className="food-card-main">
              <div>
                <h2>{food.name}</h2>
                <p className="food-quantity">{formatNumber(food.quantity)} {food.unit}</p>
              </div>
              {food.nutrition.kcal !== undefined && (
                <strong className="kcal-badge">{formatNumber(food.nutrition.kcal)} kcal</strong>
              )}
            </div>
            {nutritionSummary(food) && (
              <p className="nutrition-summary">{nutritionSummary(food)}</p>
            )}
          </article>
        ))}
      </section>

      <div className="bottom-control" aria-label="Controles principales">
        <button className="add-button" type="button" onClick={openDialog} aria-label="Añadir alimento">
          <span aria-hidden="true">+</span>
        </button>
      </div>

      {isDialogOpen && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={closeDialog}>
          <section
            className="food-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="dialog-heading">
              <div>
                <p className="eyebrow">Nueva entrada</p>
                <h2 id="dialog-title">Añadir alimento</h2>
              </div>
              <button className="close-button" type="button" onClick={closeDialog} aria-label="Cerrar">
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label className="field field-full">
                <span>Nombre</span>
                <input
                  autoFocus
                  type="text"
                  value={form.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  placeholder="Ej. Macarrones con tomate"
                  required
                />
              </label>

              <div className="quantity-row">
                <label className="field">
                  <span>Cantidad</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="any"
                    value={form.quantity}
                    onChange={(event) => updateField('quantity', event.target.value)}
                    placeholder="1"
                    required
                  />
                </label>

                <label className="field">
                  <span>Unidad</span>
                  <input
                    className="unit-input"
                    list="common-units"
                    type="text"
                    value={form.unit}
                    onChange={(event) => updateField('unit', event.target.value)}
                    placeholder="Unidades"
                  />
                  <datalist id="common-units">
                    <option value="Unidades" />
                    <option value="Plato" />
                    <option value="Tupper" />
                    <option value="Gramos" />
                    <option value="Litro" />
                    <option value="Vaso" />
                  </datalist>
                </label>
              </div>

              <fieldset className="nutrition-section">
                <legend>Información nutricional <span>Opcional</span></legend>
                <div className="nutrition-grid">
                  <label className="field">
                    <span>Kcal</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.kcal} onChange={(event) => updateField('kcal', event.target.value)} placeholder="0" />
                  </label>
                  <label className="field">
                    <span>Proteína</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.protein} onChange={(event) => updateField('protein', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Fibra</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.fiber} onChange={(event) => updateField('fiber', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Sal</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.salt} onChange={(event) => updateField('salt', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Hidratos de carbono</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.carbohydrates} onChange={(event) => updateField('carbohydrates', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Grasas</span>
                    <input type="number" inputMode="decimal" min="0" step="any" value={form.fat} onChange={(event) => updateField('fat', event.target.value)} placeholder="0 g" />
                  </label>
                </div>
              </fieldset>

              <button className="submit-button" type="submit">Añadir</button>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
