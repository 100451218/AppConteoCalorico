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

type NutritionField = 'kcal' | 'protein' | 'fiber' | 'salt' | 'carbohydrates' | 'fat'

type FoodEntry = {
  id: string
  name: string
  quantity: number
  unit: string
  eatenAt?: string
  templateId?: string
  overriddenNutrition?: Partial<Record<NutritionField, number>>
  nutrition: NutritionValues
}

const STORAGE_KEY = 'conteo-calorico-foods'
const TEMPLATE_KEY = 'conteo-calorico-food-templates'
const GOAL_KEY = 'conteo-calorico-goal'
const NUTRIENT_GOALS_KEY = 'conteo-calorico-nutrient-goals'
const WATER_KEY = 'conteo-calorico-water'

type NutrientGoals = {
  protein: number
  carbohydrates: number
  fat: number
  water: number
}

const defaultNutrientGoals: NutrientGoals = {
  protein: 100,
  carbohydrates: 250,
  fat: 70,
  water: 2000,
}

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
    const templates = loadTemplates()
    const today = toDateKey(new Date())
    return parsed.map((food) => {
      const linkedTemplate = templates.find((template) =>
        template.normalizedName === normalizeName(food.name)
        && normalizeName(template.baseUnit) === normalizeName(food.unit),
      )
      return {
        ...food,
        eatenAt: food.eatenAt ?? today,
        templateId: food.templateId ?? linkedTemplate?.id,
      }
    })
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

function loadNutrientGoals(): NutrientGoals {
  const savedGoals = localStorage.getItem(NUTRIENT_GOALS_KEY)
  if (!savedGoals) return defaultNutrientGoals

  try {
    return { ...defaultNutrientGoals, ...(JSON.parse(savedGoals) as Partial<NutrientGoals>) }
  } catch {
    localStorage.removeItem(NUTRIENT_GOALS_KEY)
    return defaultNutrientGoals
  }
}

function loadWaterByDate(): Record<string, number> {
  const savedWater = localStorage.getItem(WATER_KEY)
  if (!savedWater) return {}

  try {
    return JSON.parse(savedWater) as Record<string, number>
  } catch {
    localStorage.removeItem(WATER_KEY)
    return {}
  }
}

function App() {
  const [foods, setFoods] = useState<FoodEntry[]>(loadFoods)
  const [templates, setTemplates] = useState<FoodTemplate[]>(loadTemplates)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null)
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null)
  const [showNameSuggestions, setShowNameSuggestions] = useState(false)
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false)
  const [templateEditingId, setTemplateEditingId] = useState<string | null>(null)
  const [templateSearch, setTemplateSearch] = useState('')
  const [loadedNutritionFields, setLoadedNutritionFields] = useState<Set<NutritionField>>(new Set())
  const [manualNutritionFields, setManualNutritionFields] = useState<Set<NutritionField>>(new Set())
  const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()))
  const [calorieGoal, setCalorieGoal] = useState(() => Number(localStorage.getItem(GOAL_KEY)) || 2000)
  const [nutrientGoals, setNutrientGoals] = useState<NutrientGoals>(loadNutrientGoals)
  const [waterByDate, setWaterByDate] = useState<Record<string, number>>(loadWaterByDate)
  const [areDetailsOpen, setAreDetailsOpen] = useState(false)
  const [isWaterMenuOpen, setIsWaterMenuOpen] = useState(false)
  const [waterAmount, setWaterAmount] = useState('')
  const calendarInputRef = useRef<HTMLInputElement>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [isCalculatorMode, setIsCalculatorMode] = useState(false)
  const [calculatorOriginalForm, setCalculatorOriginalForm] = useState<typeof emptyForm | null>(null)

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
        setLoadedNutritionFields(new Set(Object.entries(matchingTemplate.nutrition)
          .filter(([, value]) => value !== undefined)
          .map(([key]) => key as NutritionField)))
        setManualNutritionFields(new Set())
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
        setLoadedNutritionFields(new Set())
        setManualNutritionFields(new Set())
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

    if (field === 'quantity' && selectedTemplateId && !isCalculatorMode) {
      const template = templates.find((item) => item.id === selectedTemplateId)
      const quantity = Number(value)

      if (template && Number.isFinite(quantity) && quantity > 0) {
        const ratio = quantity / template.baseQuantity
        const scaled = scaleNutrition(template.nutrition, ratio)
        setForm((current) => ({
          ...current,
          quantity: value,
          kcal: manualNutritionFields.has('kcal') ? current.kcal : scaled.kcal === undefined ? '' : String(scaled.kcal),
          protein: manualNutritionFields.has('protein') ? current.protein : scaled.protein === undefined ? '' : String(scaled.protein),
          fiber: manualNutritionFields.has('fiber') ? current.fiber : scaled.fiber === undefined ? '' : String(scaled.fiber),
          salt: manualNutritionFields.has('salt') ? current.salt : scaled.salt === undefined ? '' : String(scaled.salt),
          carbohydrates: manualNutritionFields.has('carbohydrates') ? current.carbohydrates : scaled.carbohydrates === undefined ? '' : String(scaled.carbohydrates),
          fat: manualNutritionFields.has('fat') ? current.fat : scaled.fat === undefined ? '' : String(scaled.fat),
        }))
        return
      }
    }

    setForm((current) => ({ ...current, [field]: value }))
  }

  const openDialog = () => {
    setTemplateEditingId(null)
    setLoadedNutritionFields(new Set())
    setManualNutritionFields(new Set())
    setIsCalculatorMode(false)
    setCalculatorOriginalForm(null)
    setForm(emptyForm)
    setSelectedTemplateId(null)
    setEditingEntryId(null)
    setIsDialogOpen(true)
  }

  const openEditDialog = (food: FoodEntry) => {
    setEditingEntryId(food.id)
    setTemplateEditingId(null)
    setSelectedTemplateId(food.templateId ?? null)
    setManualNutritionFields(new Set(Object.keys(food.overriddenNutrition ?? {}) as NutritionField[]))
    const linkedTemplate = templates.find((template) => template.id === food.templateId)
    setLoadedNutritionFields(linkedTemplate
      ? new Set(Object.entries(linkedTemplate.nutrition)
          .filter(([, value]) => value !== undefined)
          .map(([key]) => key as NutritionField)
          .filter((field) => food.overriddenNutrition?.[field] === undefined))
      : new Set())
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
    if (isCalculatorMode && calculatorOriginalForm) {
      setForm(calculatorOriginalForm)
    }
    setIsDialogOpen(false)
    setIsCalculatorMode(false)
    setCalculatorOriginalForm(null)
    setTemplateEditingId(null)
    setLoadedNutritionFields(new Set())
    setManualNutritionFields(new Set())
  }

  const deleteFood = (foodId: string) => {
    saveFoods(foods.filter((food) => food.id !== foodId))
  }

  const optionalNumber = (value: string) => {
    if (value.trim() === '') return undefined
    return Number(value)
  }

  const startCalculator = () => {
    const quantity = Number(form.quantity)
    const unit = form.unit.trim()
    if (!unit || !Number.isFinite(quantity) || quantity <= 0) return

    setCalculatorOriginalForm({ ...form })
    setIsCalculatorMode(true)
    setLoadedNutritionFields(new Set())
    setManualNutritionFields(new Set())
    setForm((current) => ({
      ...current,
      quantity: '',
      kcal: '',
      protein: '',
      fiber: '',
      salt: '',
      carbohydrates: '',
      fat: '',
    }))
  }

  const cancelCalculator = () => {
    if (calculatorOriginalForm) {
      setForm(calculatorOriginalForm)
    }
    setIsCalculatorMode(false)
    setCalculatorOriginalForm(null)
  }

  const updateNutritionField = (field: NutritionField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setLoadedNutritionFields((current) => {
      const next = new Set(current)
      next.delete(field)
      return next
    })
    setManualNutritionFields((current) => {
      const next = new Set(current)
      next.add(field)
      return next
    })
  }

  const openTemplateEditor = (template: FoodTemplate) => {
    setTemplateEditingId(template.id)
    setEditingEntryId(null)
    setSelectedTemplateId(template.id)
    setLoadedNutritionFields(new Set(Object.entries(template.nutrition)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key as NutritionField)))
    setManualNutritionFields(new Set())
    setShowNameSuggestions(false)
    setIsTemplatesOpen(false)
    setForm({
      name: template.name,
      quantity: String(template.baseQuantity),
      unit: template.baseUnit,
      kcal: template.nutrition.kcal === undefined ? '' : String(template.nutrition.kcal),
      protein: template.nutrition.protein === undefined ? '' : String(template.nutrition.protein),
      fiber: template.nutrition.fiber === undefined ? '' : String(template.nutrition.fiber),
      salt: template.nutrition.salt === undefined ? '' : String(template.nutrition.salt),
      carbohydrates: template.nutrition.carbohydrates === undefined ? '' : String(template.nutrition.carbohydrates),
      fat: template.nutrition.fat === undefined ? '' : String(template.nutrition.fat),
    })
    setIsDialogOpen(true)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const standardQuantity = Number(form.quantity)
    const originalQuantity = calculatorOriginalForm ? Number(calculatorOriginalForm.quantity) : standardQuantity
    const quantity = isCalculatorMode ? originalQuantity : standardQuantity
    const unit = isCalculatorMode && calculatorOriginalForm
      ? calculatorOriginalForm.unit.trim() || 'Unidad'
      : form.unit.trim() || 'Unidad'

    if (!form.name.trim() || !form.quantity.trim() || !Number.isFinite(quantity) || quantity <= 0) return
    if (isCalculatorMode && (!calculatorOriginalForm || !Number.isFinite(standardQuantity) || standardQuantity <= 0)) return

    const standardNutrition: NutritionValues = {
      kcal: optionalNumber(form.kcal),
      protein: optionalNumber(form.protein),
      fiber: optionalNumber(form.fiber),
      salt: optionalNumber(form.salt),
      carbohydrates: optionalNumber(form.carbohydrates),
      fat: optionalNumber(form.fat),
    }
    const nutrition = isCalculatorMode
      ? scaleNutrition(standardNutrition, quantity / standardQuantity)
      : standardNutrition

    if (templateEditingId) {
      const nextTemplate: FoodTemplate = {
        id: templateEditingId,
        name: form.name.trim(),
        normalizedName: normalizeName(form.name),
        baseQuantity: quantity,
        baseUnit: unit,
        nutrition,
        updatedAt: new Date().toISOString(),
      }

      const nextTemplates = templates.map((template) =>
        template.id === templateEditingId ? nextTemplate : template,
      )
      setTemplates(nextTemplates)
      localStorage.setItem(TEMPLATE_KEY, JSON.stringify(nextTemplates))

      const previousTemplate = templates.find((template) => template.id === templateEditingId)

      const updatedFoods = foods.map((food) => {
        const usesTemplate = food.templateId === templateEditingId
          || (previousTemplate
            && normalizeName(food.name) === previousTemplate.normalizedName
            && normalizeName(food.unit) === normalizeName(previousTemplate.baseUnit))
        if (!usesTemplate) return food

        const ratio = food.quantity / quantity
        const scaledTemplate = scaleNutrition(nutrition, ratio)
        const overrides = food.overriddenNutrition ?? {}
        const nextNutrition: NutritionValues = {
          kcal: overrides.kcal !== undefined ? overrides.kcal : scaledTemplate.kcal,
          protein: overrides.protein !== undefined ? overrides.protein : scaledTemplate.protein,
          fiber: overrides.fiber !== undefined ? overrides.fiber : scaledTemplate.fiber,
          salt: overrides.salt !== undefined ? overrides.salt : scaledTemplate.salt,
          carbohydrates: overrides.carbohydrates !== undefined ? overrides.carbohydrates : scaledTemplate.carbohydrates,
          fat: overrides.fat !== undefined ? overrides.fat : scaledTemplate.fat,
        }
        return {
          ...food,
          name: nextTemplate.name,
          unit: nextTemplate.baseUnit,
          templateId: templateEditingId,
          nutrition: nextNutrition,
        }
      })
      saveFoods(updatedFoods)
      closeDialog()
      return
    }

    if (editingEntryId) {
      const updatedFoods = foods.map((food) => {
        if (food.id !== editingEntryId) return food

        const overriddenNutrition = { ...(food.overriddenNutrition ?? {}) }
        manualNutritionFields.forEach((field) => {
          overriddenNutrition[field] = nutrition[field]
        })

        return {
          ...food,
          name: form.name.trim(),
          quantity,
          unit,
          nutrition,
          overriddenNutrition,
        }
      })
      saveFoods(updatedFoods)
      closeDialog()
      return
    }

    const overriddenNutrition: Partial<Record<NutritionField, number>> = {}
    manualNutritionFields.forEach((field) => {
      const value = nutrition[field]
      if (value !== undefined) overriddenNutrition[field] = value
    })

    const existingTemplate = templates.find((template) =>
      template.normalizedName === normalizeName(form.name)
      && normalizeName(template.baseUnit) === normalizeName(unit),
    )

    let linkedTemplateId = selectedTemplateId ?? existingTemplate?.id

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
      linkedTemplateId = template.id
      const nextTemplates = [template, ...templates]
      setTemplates(nextTemplates)
      localStorage.setItem(TEMPLATE_KEY, JSON.stringify(nextTemplates))
    }

    const newFood: FoodEntry = {
      id: crypto.randomUUID(),
      eatenAt: selectedDate,
      name: form.name.trim(),
      quantity,
      unit,
      templateId: linkedTemplateId,
      overriddenNutrition,
      nutrition,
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

  const updateNutrientGoal = (field: keyof NutrientGoals, value: string) => {
    const nextGoal = Number(value)
    if (!Number.isFinite(nextGoal) || nextGoal < 0) return

    const nextGoals = { ...nutrientGoals, [field]: nextGoal }
    setNutrientGoals(nextGoals)
    localStorage.setItem(NUTRIENT_GOALS_KEY, JSON.stringify(nextGoals))
  }

  const updateWater = (amount: number) => {
    const nextWater = Math.max(0, (waterByDate[selectedDate] ?? 0) + amount)
    const nextWaterByDate = { ...waterByDate, [selectedDate]: nextWater }
    setWaterByDate(nextWaterByDate)
    localStorage.setItem(WATER_KEY, JSON.stringify(nextWaterByDate))
  }

  const addWaterFromMenu = () => {
    const amount = Number(waterAmount)
    if (!Number.isFinite(amount) || amount <= 0) return

    updateWater(amount)
    setWaterAmount('')
    setIsWaterMenuOpen(false)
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

  const nutritionFieldClass = (field: NutritionField) => {
    if (manualNutritionFields.has(field)) return ' nutrition-manual'
    if (loadedNutritionFields.has(field)) return ' nutrition-template'
    return ''
  }

  const selectedDateObject = parseDateKey(selectedDate)
  const previousDate = shiftDate(selectedDate, -1)
  const nextDate = shiftDate(selectedDate, 1)
  const dayFoods = foods.filter((food) => food.eatenAt === selectedDate)
  const totalKcal = dayFoods.reduce((total, food) => total + (food.nutrition.kcal ?? 0), 0)
  const totalProtein = dayFoods.reduce((total, food) => total + (food.nutrition.protein ?? 0), 0)
  const totalCarbohydrates = dayFoods.reduce((total, food) => total + (food.nutrition.carbohydrates ?? 0), 0)
  const totalFat = dayFoods.reduce((total, food) => total + (food.nutrition.fat ?? 0), 0)
  const waterMl = waterByDate[selectedDate] ?? 0
  const hasUnknownKcal = dayFoods.some((food) => food.nutrition.kcal === undefined)
  const progressWidth = calorieGoal > 0 ? Math.min(100, (totalKcal / calorieGoal) * 100) : 0
  const isCalorieGoalExceeded = calorieGoal > 0 && totalKcal > calorieGoal
  const progressFor = (current: number, goal: number) => goal > 0 ? Math.min(100, (current / goal) * 100) : 0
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

  const templateSearchQuery = normalizeName(templateSearch)
  const filteredTemplates = templateSearchQuery
    ? templates.filter((template) => template.normalizedName.includes(templateSearchQuery))
    : templates
  const canStartCalculator = Number(form.quantity) > 0
    && Number.isFinite(Number(form.quantity))
    && Boolean(form.unit.trim())

  return (
    <main className="app-shell">

      <section className="calorie-section" aria-label="Conteo calórico del día">
        <div className="calorie-summary">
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
            <div
              className={`progress-fill${isCalorieGoalExceeded ? ' progress-fill-exceeded' : ''}`}
              style={{ width: `${progressWidth}%` }}
            />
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

          <button
            className="details-toggle"
            type="button"
            onClick={() => setAreDetailsOpen((open) => !open)}
            aria-expanded={areDetailsOpen}
            aria-label={areDetailsOpen ? 'Ocultar detalles nutricionales' : 'Ver detalles nutricionales'}
          >
            {areDetailsOpen ? '⌃' : '⌄'}
          </button>
        </div>

        {!areDetailsOpen && (
          <div className="compact-water-counter">
            <span>Agua</span>
            <div
              className="compact-water-progress"
              role="progressbar"
              aria-label="Agua consumida"
              aria-valuenow={waterMl}
              aria-valuemax={nutrientGoals.water}
            >
              <div style={{ width: `${progressFor(waterMl, nutrientGoals.water)}%` }} />
            </div>
            <strong>{formatNumber(waterMl)} / {formatNumber(nutrientGoals.water)} ml</strong>
          </div>
        )}

        {areDetailsOpen && (
          <div className="nutrition-details">
            <div className="detail-row">
              <span>Proteína</span>
              <div className="detail-progress" role="progressbar" aria-label="Proteína consumida" aria-valuenow={Math.round(totalProtein)} aria-valuemax={nutrientGoals.protein}>
                <div style={{ width: `${progressFor(totalProtein, nutrientGoals.protein)}%` }} />
              </div>
              <strong>{formatNumber(totalProtein)} g</strong>
              <input type="number" min="0" value={nutrientGoals.protein} onChange={(event) => updateNutrientGoal('protein', event.target.value)} aria-label="Objetivo de proteína" />
            </div>

            <div className="detail-row">
              <span>Hidratos</span>
              <div className="detail-progress" role="progressbar" aria-label="Hidratos consumidos" aria-valuenow={Math.round(totalCarbohydrates)} aria-valuemax={nutrientGoals.carbohydrates}>
                <div style={{ width: `${progressFor(totalCarbohydrates, nutrientGoals.carbohydrates)}%` }} />
              </div>
              <strong>{formatNumber(totalCarbohydrates)} g</strong>
              <input type="number" min="0" value={nutrientGoals.carbohydrates} onChange={(event) => updateNutrientGoal('carbohydrates', event.target.value)} aria-label="Objetivo de hidratos" />
            </div>

            <div className="detail-row">
              <span>Grasas</span>
              <div className="detail-progress" role="progressbar" aria-label="Grasas consumidas" aria-valuenow={Math.round(totalFat)} aria-valuemax={nutrientGoals.fat}>
                <div style={{ width: `${progressFor(totalFat, nutrientGoals.fat)}%` }} />
              </div>
              <strong>{formatNumber(totalFat)} g</strong>
              <input type="number" min="0" value={nutrientGoals.fat} onChange={(event) => updateNutrientGoal('fat', event.target.value)} aria-label="Objetivo de grasas" />
            </div>

            <div className="detail-row water-row">
              <span>Agua</span>
              <div className="detail-progress water-progress" role="progressbar" aria-label="Agua consumida" aria-valuenow={waterMl} aria-valuemax={nutrientGoals.water}>
                <div style={{ width: `${progressFor(waterMl, nutrientGoals.water)}%` }} />
              </div>
              <strong>{formatNumber(waterMl)} ml</strong>
              <input type="number" min="0" value={nutrientGoals.water} onChange={(event) => updateNutrientGoal('water', event.target.value)} aria-label="Objetivo de agua" />
            </div>
          </div>
        )}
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
        <button
          className="water-add-button"
          type="button"
          onClick={() => {
            setWaterAmount('')
            setIsWaterMenuOpen(true)
          }}
          aria-label="Añadir agua"
        >
          <span aria-hidden="true">+</span>
        </button>

        {isWaterMenuOpen && (
          <input
            className="water-amount-menu"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={waterAmount}
            onChange={(event) => setWaterAmount(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') addWaterFromMenu()
              if (event.key === 'Escape') setIsWaterMenuOpen(false)
            }}
            onBlur={() => setIsWaterMenuOpen(false)}
            placeholder="Cantidad en ml"
            aria-label="Cantidad de agua en mililitros"
            autoFocus
          />
        )}
      </div>

      <button
        className="templates-button"
        type="button"
        onClick={() => {
          setIsTemplatesOpen(true)
          setTemplateSearch('')
        }}
        aria-label="Abrir plantillas de comidas"
      >
        <span aria-hidden="true">🍽️</span>
      </button>

      {isTemplatesOpen && (
        <>
          <button
            className="template-drawer-backdrop"
            type="button"
            aria-label="Cerrar plantillas"
            onClick={() => setIsTemplatesOpen(false)}
          />
          <aside className="template-drawer" aria-label="Plantillas de comidas">
            <div className="template-drawer-heading">
              <h2>Comidas</h2>
              <button type="button" onClick={() => setIsTemplatesOpen(false)} aria-label="Cerrar">×</button>
            </div>
            <div className="template-search">
              <label className="template-search">
                <span>Buscar por nombre</span>
                <input
                  type="search"
                  value={templateSearch}
                  onChange={(event) => setTemplateSearch(event.target.value)}
                  placeholder="Ej. Pizza"
                />
              </label>
            </div>
            <div className="template-list">
              {templates.length === 0 ? (
                <p className="template-empty">Todavía no hay plantillas guardadas</p>
              ) : filteredTemplates.length === 0 ? (
                <p className="template-empty">No se encontraron plantillas</p>
              ) : filteredTemplates.map((template) => (
                <button
                  className="template-card"
                  type="button"
                  key={template.id}
                  onClick={() => openTemplateEditor(template)}
                >
                  <strong>{template.name}</strong>
                  <span>{template.baseQuantity} {template.baseUnit}</span>
                </button>
              ))}
            </div>
          </aside>
        </>
      )}

      {isDialogOpen && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={closeDialog}>
          <section
            className={`food-dialog${isCalculatorMode ? ' calculator-active' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="dialog-heading">
              <div>
                <p className="eyebrow">
                  {templateEditingId ? 'Modificar plantilla' : editingEntryId ? 'Modificar entrada' : 'Nueva entrada'}
                </p>
                <h2 id="dialog-title">
                  {templateEditingId ? 'Editar plantilla' : editingEntryId ? 'Editar alimento' : 'Añadir alimento'}
                </h2>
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
                  <span>{isCalculatorMode ? 'Cantidad estándar' : 'Cantidad'}</span>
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
                    readOnly={isCalculatorMode}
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

              {!templateEditingId && (
                <button
                  className={`calculator-button${isCalculatorMode ? ' calculator-button-active' : ''}`}
                  type="button"
                  disabled={!isCalculatorMode && !canStartCalculator}
                  onClick={isCalculatorMode ? cancelCalculator : startCalculator}
                >
                  {isCalculatorMode ? 'Cancelar cálculo' : 'Calcular'}
                </button>
              )}

              <fieldset className="nutrition-section">
                <legend>Información nutricional <span>Opcional</span></legend>
                <div className="nutrition-grid">
                  <label className="field">
                    <span>Kcal</span>
                    <input className={nutritionFieldClass('kcal')} type="number" inputMode="decimal" min="0" step="any" value={form.kcal} onChange={(event) => updateNutritionField('kcal', event.target.value)} placeholder="0" />
                  </label>
                  <label className="field">
                    <span>Proteína</span>
                    <input className={nutritionFieldClass('protein')} type="number" inputMode="decimal" min="0" step="any" value={form.protein} onChange={(event) => updateNutritionField('protein', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Fibra</span>
                    <input className={nutritionFieldClass('fiber')} type="number" inputMode="decimal" min="0" step="any" value={form.fiber} onChange={(event) => updateNutritionField('fiber', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Sal</span>
                    <input className={nutritionFieldClass('salt')} type="number" inputMode="decimal" min="0" step="any" value={form.salt} onChange={(event) => updateNutritionField('salt', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Hidratos de carbono</span>
                    <input className={nutritionFieldClass('carbohydrates')} type="number" inputMode="decimal" min="0" step="any" value={form.carbohydrates} onChange={(event) => updateNutritionField('carbohydrates', event.target.value)} placeholder="0 g" />
                  </label>
                  <label className="field">
                    <span>Grasas</span>
                    <input className={nutritionFieldClass('fat')} type="number" inputMode="decimal" min="0" step="any" value={form.fat} onChange={(event) => updateNutritionField('fat', event.target.value)} placeholder="0 g" />
                  </label>
                </div>
              </fieldset>

              <button className="submit-button" type="submit">
                {isCalculatorMode ? 'Calcular' : templateEditingId ? 'Actualizar plantilla' : editingEntryId ? 'Guardar cambios' : 'Añadir'}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
