import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type NutritionValues = {
  kcal?: number
  protein?: number
  fiber?: number
  salt?: number
  carbohydrates?: number
  fat?: number
}

type FoodTemplate = {
  id: string
  name: string
  normalizedName: string
  baseQuantity: number
  baseUnit: string
  nutrition: NutritionValues
  updatedAt: string
}

type FoodEntry = {
  id: string
  name: string
  quantity: number
  unit: string
  eatenAt?: string
  nutrition: NutritionValues
}

const STORAGE_KEY = 'conteo-calorico-foods'
const TEMPLATE_KEY = 'conteo-calorico-food-templates'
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

function normalizeName(value: string) {
  return value.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function scaleNutrition(nutrition: NutritionValues, ratio: number): NutritionValues {
  const scale = (value?: number) => value === undefined ? undefined : Number((value * ratio).toFixed(2))
  return {
    kcal: scale(nutrition.kcal),
    protein: scale(nutrition.protein),
    fiber: scale(nutrition.fiber),
    salt: scale(nutrition.salt),
    carbohydrates: scale(nutrition.carbohydrates),
    fat: scale(nutrition.fat),
  }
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

function loadTemplates(): FoodTemplate[] {
  const savedTemplates = localStorage.getItem(TEMPLATE_KEY)
  if (!savedTemplates) return []

  try {
    return JSON.parse(savedTemplates) as FoodTemplate[]
  } catch {
    localStorage.removeItem(TEMPLATE_KEY)
    return []
  }
}

function App() {
  const [foods, setFoods] = useState<FoodEntry[]>(loadFoods)
  const [templates, setTemplates] = useState<FoodTemplate[]>(loadTemplates)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null)
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null)
  const [showNameSuggestions, setShowNameSuggestions] = useState(false)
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
    if (field === 'name') {
      setSelectedTemplateId(null)
      setShowNameSuggestions(true)
      setForm((current) => ({ ...current, name: value }))
      return
    }

    if (field === 'unit') {
      setShowNameSuggestions(false)
      const unit = value.trim()
      const matchingTemplate = templates.find((template) =>
        template.normalizedName === normalizeName(form.name)
        && normalizeName(template.baseUnit) === normalizeName(unit),
      )

      if (matchingTemplate) {
        setSelectedTemplateId(matchingTemplate.id)
        setForm((current) => ({
          ...current,
          unit,
          quantity: String(matchingTemplate.baseQuantity),
          kcal: matchingTemplate.nutrition.kcal === undefined ? '' : String(matchingTemplate.nutrition.kcal),
          protein: matchingTemplate.nutrition.protein === undefined ? '' : String(matchingTemplate.nutrition.protein),
          fiber: matchingTemplate.nutrition.fiber === undefined ? '' : String(matchingTemplate.nutrition.fiber),
          salt: matchingTemplate.nutrition.salt === undefined ? '' : String(matchingTemplate.nutrition.salt),
          carbohydrates: matchingTemplate.nutrition.carbohydrates === undefined ? '' : String(matchingTemplate.nutrition.carbohydrates),
          fat: matchingTemplate.nutrition.fat === undefined ? '' : String(matchingTemplate.nutrition.fat),
        }))
      } else {
        setSelectedTemplateId(null)
        setForm((current) => ({
          ...current,
          unit,
          kcal: '',
          protein: '',
          fiber: '',
          salt: '',
          carbohydrates: '',
          fat: '',
        }))
      }
      return
    }

    if (field === 'quantity') {
      setShowNameSuggestions(false)
    }

    if (field === 'quantity' && selectedTemplateId) {
      const template = templates.find((item) => item.id === selectedTemplateId)
      const quantity = Number(value)

      if (template && Number.isFinite(quantity) && quantity > 0) {
        const ratio = quantity / template.baseQuantity
        const scaled = scaleNutrition(template.nutrition, ratio)
        setForm((current) => ({
          ...current,
          quantity: value,
          kcal: scaled.kcal === undefined ? '' : String(scaled.kcal),
          protein: scaled.protein === undefined ? '' : String(scaled.protein),
          fiber: scaled.fiber === undefined ? '' : String(scaled.fiber),
          salt: scaled.salt === undefined ? '' : String(scaled.salt),
          carbohydrates: scaled.carbohydrates === undefined ? '' : String(scaled.carbohydrates),
          fat: scaled.fat === undefined ? '' : String(scaled.fat),
        }))
        return
      }
    }

    setForm((current) => ({ ...current, [field]: value }))
  }

  const openDialog = () => {
    setForm(emptyForm)
    setSelectedTemplateId(null)
    setEditingEntryId(null)
    setIsDialogOpen(true)
  }

  const openEditDialog = (food: FoodEntry) => {
    setEditingEntryId(food.id)
    setSelectedTemplateId(null)
    setForm({
      name: food.name,
      quantity: String(food.quantity),
      unit: food.unit,
      kcal: food.nutrition.kcal === undefined ? '' : String(food.nutrition.kcal),
      protein: food.nutrition.protein === undefined ? '' : String(food.nutrition.protein),
      fiber: food.nutrition.fiber === undefined ? '' : String(food.nutrition.fiber),
      salt: food.nutrition.salt === undefined ? '' : String(food.nutrition.salt),
      carbohydrates: food.nutrition.carbohydrates === undefined ? '' : String(food.nutrition.carbohydrates),
      fat: food.nutrition.fat === undefined ? '' : String(food.nutrition.fat),
    })
    setIsDialogOpen(true)
  }

  const closeDialog = () => {
    setIsDialogOpen(false)
    setEditingEntryId(null)
    setShowNameSuggestions(false)
  }

  const deleteFood = (foodId: string) => {
    saveFoods(foods.filter((food) => food.id !== foodId))
  }

  const optionalNumber = (value: string) => {
    if (value.trim() === '') return undefined
    return Number(value)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const quantity = Number(form.quantity)
    if (!form.name.trim() || !form.quantity.trim() || !Number.isFinite(quantity) || quantity <= 0) return

    const unit = form.unit.trim() || 'Unidad'
    const nutrition: NutritionValues = {
      kcal: optionalNumber(form.kcal),
      protein: optionalNumber(form.protein),
      fiber: optionalNumber(form.fiber),
      salt: optionalNumber(form.salt),
      carbohydrates: optionalNumber(form.carbohydrates),
      fat: optionalNumber(form.fat),
    }

    if (editingEntryId) {
      const updatedFoods = foods.map((food) => food.id === editingEntryId
        ? { ...food, name: form.name.trim(), quantity, unit, nutrition }
        : food,
      )
      saveFoods(updatedFoods)
      closeDialog()
      return
    }

    const newFood: FoodEntry = {
      id: crypto.randomUUID(),
      eatenAt: selectedDate,
      name: form.name.trim(),
      quantity,
      unit,
      nutrition,
    }

    const existingTemplate = templates.find((template) =>
      template.normalizedName === normalizeName(form.name)
      && normalizeName(template.baseUnit) === normalizeName(unit),
    )

    if (!selectedTemplateId && !existingTemplate) {
      const template: FoodTemplate = {
        id: crypto.randomUUID(),
        name: form.name.trim(),
        normalizedName: normalizeName(form.name),
        baseQuantity: quantity,
        baseUnit: unit,
        nutrition,
        updatedAt: new Date().toISOString(),
      }
      const nextTemplates = [template, ...templates]
      setTemplates(nextTemplates)
      localStorage.setItem(TEMPLATE_KEY, JSON.stringify(nextTemplates))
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

  const selectTemplate = (template: FoodTemplate) => {
    setSelectedTemplateId(template.id)
    setShowNameSuggestions(false)

    const quantity = template.baseQuantity
    const scaled = scaleNutrition(template.nutrition, 1)

    setForm((current) => ({
      ...current,
      name: template.name,
      quantity: String(quantity),
      unit: template.baseUnit,
      kcal: scaled.kcal === undefined ? '' : String(scaled.kcal),
      protein: scaled.protein === undefined ? '' : String(scaled.protein),
      fiber: scaled.fiber === undefined ? '' : String(scaled.fiber),
      salt: scaled.salt === undefined ? '' : String(scaled.salt),
      carbohydrates: scaled.carbohydrates === undefined ? '' : String(scaled.carbohydrates),
      fat: scaled.fat === undefined ? '' : String(scaled.fat),
    }))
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
  const nameQuery = normalizeName(form.name)
  const suggestions = nameQuery
    ? templates
        .filter((template) => template.normalizedName.includes(nameQuery))
        .sort((a, b) => {
          const aExact = a.normalizedName === nameQuery
          const bExact = b.normalizedName === nameQuery
          if (aExact !== bExact) return aExact ? -1 : 1
          return b.updatedAt.localeCompare(a.updatedAt)
        })
        .slice(0, 6)
    : []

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
              <div className="food-card-actions">
                {food.nutrition.kcal !== undefined && (
                  <strong className="kcal-badge">{formatNumber(food.nutrition.kcal)} kcal</strong>
                )}
                <button type="button" onClick={() => openEditDialog(food)} aria-label={`Editar ${food.name}`}>Editar</button>
                <button type="button" onClick={() => deleteFood(food.id)} aria-label={`Eliminar ${food.name}`}>Eliminar</button>
              </div>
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
                <p className="eyebrow">{editingEntryId ? 'Modificar entrada' : 'Nueva entrada'}</p>
                <h2 id="dialog-title">{editingEntryId ? 'Editar alimento' : 'Añadir alimento'}</h2>
              </div>
              <button className="close-button" type="button" onClick={closeDialog} aria-label="Cerrar">
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="name-field-wrap">
                <label className="field field-full">
                  <span>Nombre</span>
                  <input
                    className={selectedTemplateId ? 'template-name-input' : ''}
                    autoFocus
                    type="text"
                    value={form.name}
                    onFocus={() => setShowNameSuggestions(true)}
                    onChange={(event) => updateField('name', event.target.value)}
                    placeholder="Ej. Macarrones con tomate"
                    required
                    autoComplete="off"
                  />
                </label>

                {showNameSuggestions && !selectedTemplateId && suggestions.length > 0 && (
                  <div className="name-suggestions" role="listbox" aria-label="Sugerencias de alimentos">
                    {suggestions.map((template) => (
                      <button
                        type="button"
                        role="option"
                        aria-selected="false"
                        key={template.id}
                        onClick={() => selectTemplate(template)}
                      >
                        <strong>{template.name}</strong>
                        <span>{template.baseQuantity} {template.baseUnit}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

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

              <button className="submit-button" type="submit">{editingEntryId ? 'Guardar cambios' : 'Añadir'}</button>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
