import { FormEvent, useEffect, useState } from 'react'
import './App.css'

type FoodEntry = {
  id: string
  name: string
  quantity: number
  unit: string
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

function App() {
  const [foods, setFoods] = useState<FoodEntry[]>([])
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    const savedFoods = localStorage.getItem(STORAGE_KEY)
    if (!savedFoods) return

    try {
      setFoods(JSON.parse(savedFoods) as FoodEntry[])
    } catch {
      localStorage.removeItem(STORAGE_KEY)
    }
  }, [])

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

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>Mis alimentos</h1>
        <p>{foods.length === 0 ? 'Aún no has añadido ningún alimento' : `${foods.length} ${foods.length === 1 ? 'alimento añadido' : 'alimentos añadidos'}`}</p>
      </header>

      <section className="food-list" aria-label="Lista de alimentos">
        {foods.map((food) => (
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
