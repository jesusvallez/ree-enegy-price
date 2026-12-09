import type { BestWindow, Included, PriceByHour, REE, TariffPeriod, ThemeMode, WindowDuration } from '~/@types'

const INTERVAL = 20
const NUM_HIGHLIGHT = 4

export const MIN_DATE_KEY = '2021-06-01'

export const TARIFF_LABELS = {
  valle: 'Valle',
  llano: 'Llano',
  punta: 'Punta',
} as const satisfies Record<TariffPeriod, string>

export const THEME_MODES = ['auto', 'light', 'dark'] as const satisfies readonly ThemeMode[]
export const WINDOW_DURATIONS = [1, 2, 3] as const satisfies readonly WindowDuration[]

export const isThemeMode = (value: unknown): value is ThemeMode =>
  typeof value === 'string' && THEME_MODES.some((mode) => mode === value)

export const isWindowDuration = (value: number): value is WindowDuration =>
  WINDOW_DURATIONS.some((duration) => duration === value)

/**
 * Adjusts the minimum and maximum values to multiples of the interval
 */
const adjustMinMax = (min: number, max: number): { readonly min: number; readonly max: number } => ({
  min: Math.max(0, Math.floor(min / INTERVAL) * INTERVAL),
  max: Math.ceil(max / INTERVAL) * INTERVAL,
})

/**
 * Calculates the number of ticks on the Y axis
 */
const getTickAmount = (min: number, max: number): number => Math.max(1, (max - min) / INTERVAL)

/**
 * Formats a Date as a local YYYY-MM-DD key
 */
const formatDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

/**
 * Parses a YYYY-MM-DD string into a local Date without UTC offset shifts
 */
export const parseDateKey = (dateKey: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }

  return date
}

/**
 * Returns today's local YYYY-MM-DD key
 */
export const getTodayKey = (): string => formatDate(new Date())

/**
 * Adds a number of days to a YYYY-MM-DD key and returns the new key
 */
export const addDaysToDateKey = (dateKey: string, deltaDays: number): string => {
  const base = parseDateKey(dateKey) ?? new Date()
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays)

  return formatDate(next)
}

/**
 * Formats a YYYY-MM-DD key into a readable Spanish label (e.g. "9 dic 2026")
 */
export const formatHumanDate = (dateKey: string): string => {
  const date = parseDateKey(dateKey)
  if (!date) return dateKey

  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

/**
 * Gets the current hour (0-23)
 */
const getCurrentHour = (): number => new Date().getHours()

/**
 * Formats a price in €/MWh as €/kWh with 3 decimals
 */
export const formatPriceEurKwh = (mwhPrice: number): string => `${(mwhPrice / 1000).toFixed(3)} €/kWh`

/**
 * Formats an hour range like "08:00 - 09:00"
 */
export const formatHourRange = (startHour: number, endHour: number): string => {
  const start = String(startHour).padStart(2, '0')
  const end = String(endHour).padStart(2, '0')

  return `${start}:00 - ${end}:00`
}

/**
 * Returns the short timezone abbreviation (e.g. CET / CEST)
 */
export const getTimezoneLabel = (date = new Date()): string => {
  try {
    const parts = new Intl.DateTimeFormat('es-ES', { timeZoneName: 'short' }).formatToParts(date)
    const tz = parts.find((part) => part.type === 'timeZoneName')?.value

    return tz ?? 'CET'
  } catch {
    return 'CET'
  }
}

/**
 * Returns the Spanish 2.0TD tariff period for a given hour and date
 */
export const getTariffPeriod = (hour: number, date = new Date()): TariffPeriod => {
  const day = date.getDay()
  const isWeekend = day === 0 || day === 6

  if (isWeekend || hour < 8) return 'valle'
  if ((hour >= 10 && hour < 14) || (hour >= 18 && hour < 22)) return 'punta'

  return 'llano'
}

/**
 * Returns the human-readable Spanish label for a tariff period
 */
export const getTariffLabel = (period: TariffPeriod): string => TARIFF_LABELS[period]

/**
 * Finds the cheapest consecutive N-hour window starting from `startFromHour`
 */
export const findBestWindow = (
  prices: readonly number[],
  durationHours: WindowDuration,
  startFromHour = 0,
): BestWindow | null => {
  if (!prices.length) return null

  const safeStart = Math.max(0, Math.min(startFromHour, prices.length - 1))
  const effectiveDuration = Math.min(durationHours, prices.length - safeStart)

  if (effectiveDuration < 1) return null

  let bestStart = safeStart
  let bestAvg = Number.POSITIVE_INFINITY

  for (let i = safeStart; i <= prices.length - effectiveDuration; i++) {
    let sum = 0
    for (let j = 0; j < effectiveDuration; j++) {
      sum += prices[i + j] ?? 0
    }
    const avg = sum / effectiveDuration
    if (avg < bestAvg) {
      bestAvg = avg
      bestStart = i
    }
  }

  const hours = Array.from({ length: effectiveDuration }, (_, idx) => bestStart + idx)

  return {
    startHour: bestStart,
    endHour: bestStart + effectiveDuration,
    avgPrice: bestAvg,
    hours,
  }
}

/**
 * Gets the current date and tomorrow's date in ISO 8601 format
 */
const getDateRange = (): { readonly startDate: string; readonly endDate: string } => {
  const todayKey = getTodayKey()
  const tomorrowKey = addDaysToDateKey(todayKey, 1)

  return {
    startDate: `${todayKey}T00:00`,
    endDate: `${tomorrowKey}T23:59`,
  }
}

/**
 * Generates hourly data with maximum and minimum values
 */
export const generateHourlyPriceData = (prices: readonly number[]): PriceByHour[] => {
  if (!prices.length) return []

  const sortedPrices = [...prices].sort((a, b) => a - b)
  const minValues = sortedPrices.slice(0, NUM_HIGHLIGHT)
  const maxValues = sortedPrices.slice(-NUM_HIGHLIGHT)

  return prices.map<PriceByHour>((price, hour) => ({
    price,
    hour,
    isMax: maxValues.includes(price),
    isMin: minValues.includes(price),
  }))
}

/**
 * Extracts prices for a given YYYY-MM-DD key
 */
export const extractPricesForDate = (dateKey: string, data: REE): number[] => {
  const pricesData: Included | undefined = data.included.find((item) => item.type === 'PVPC')

  return (
    pricesData?.attributes.values
      .filter(({ datetime }) => formatDate(new Date(datetime)) === dateKey)
      .map(({ value }) => value) ?? []
  )
}

/**
 * Extracts current and tomorrow's prices from REE data
 */
export const getPrices = (data: REE): { readonly prices: number[]; readonly tomorrowPrices: number[] } => {
  const todayKey = getTodayKey()
  const tomorrowKey = addDaysToDateKey(todayKey, 1)

  return {
    prices: extractPricesForDate(todayKey, data),
    tomorrowPrices: extractPricesForDate(tomorrowKey, data),
  }
}

/**
 * Generates the REE API URL for a given start and end YYYY-MM-DD key
 */
export const generateURLForRange = (startKey: string, endKey = startKey): string =>
  `https://apidatos.ree.es/es/datos/mercados/precios-mercados-tiempo-real?start_date=${startKey}T00:00&end_date=${endKey}T23:59&time_trunc=hour`

/**
 * Generates the API URL for today and tomorrow
 */
export const generateURL = (): string => {
  const { startDate, endDate } = getDateRange()

  return `https://apidatos.ree.es/es/datos/mercados/precios-mercados-tiempo-real?start_date=${startDate}&end_date=${endDate}&time_trunc=hour`
}

/**
 * Returns whether dark mode is currently active (explicit toggle or OS preference)
 */
export const isDarkModeActive = (): boolean => {
  const explicit = document.documentElement.dataset.mode
  if (explicit === 'dark') return true
  if (explicit === 'light') return false

  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export { adjustMinMax, formatDate, getCurrentHour, getDateRange, getTickAmount, INTERVAL, NUM_HIGHLIGHT }
