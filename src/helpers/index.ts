import type {
  BestWindow,
  HourlyPrice,
  Included,
  PriceByHour,
  REE,
  TariffPeriod,
  ThemeMode,
  WindowDuration,
} from '~/@types'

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

const ONE_HOUR_MS = 3_600_000

/**
 * Formats a consecutive slot range like "14:00 - 16:00" or "02:00 (2.ª) - 03:00"
 */
export const formatSlotWindowRange = (startSlot: HourlyPrice, endSlot: HourlyPrice): string => {
  const start = String(startSlot.hour).padStart(2, '0')
  const end = String(endSlot.hour + 1).padStart(2, '0')
  const startSuffix = startSlot.occurrence ? ` (${startSlot.occurrence}.ª)` : ''
  const endSuffix = endSlot.occurrence && startSlot !== endSlot ? ` (${endSlot.occurrence}.ª)` : ''

  return `${start}:00${startSuffix} - ${end}:00${endSuffix}`
}

/**
 * Finds the active slot index for a given timestamp (handles 23h and 25h DST days accurately)
 */
export const findCurrentSlotIndex = (slots: readonly HourlyPrice[], nowMs = Date.now()): number => {
  if (!slots.length) return 0

  const exactIndex = slots.findIndex((slot) => nowMs >= slot.timestamp && nowMs < slot.timestamp + ONE_HOUR_MS)
  if (exactIndex !== -1) return exactIndex

  const currentHour = new Date(nowMs).getHours()
  const hourIndex = slots.findIndex((slot) => slot.hour === currentHour)

  return hourIndex !== -1 ? hourIndex : 0
}

/**
 * Finds the cheapest consecutive N-hour window starting from `startFromIndex`
 */
export const findBestWindow = (
  slots: readonly HourlyPrice[],
  durationHours: WindowDuration,
  startFromIndex = 0,
): BestWindow | null => {
  if (!slots.length) return null

  const safeStart = Math.max(0, Math.min(startFromIndex, slots.length - 1))
  const effectiveDuration = Math.min(durationHours, slots.length - safeStart)

  if (effectiveDuration < 1) return null

  let bestStart = safeStart
  let bestAvg = Number.POSITIVE_INFINITY

  for (let i = safeStart; i <= slots.length - effectiveDuration; i++) {
    let sum = 0
    for (let j = 0; j < effectiveDuration; j++) {
      sum += slots[i + j]?.price ?? 0
    }
    const avg = sum / effectiveDuration
    if (avg < bestAvg) {
      bestAvg = avg
      bestStart = i
    }
  }

  const bestEnd = bestStart + effectiveDuration - 1
  const startSlot = slots[bestStart]
  const endSlot = slots[bestEnd]
  if (!startSlot || !endSlot) return null

  const indices = Array.from({ length: effectiveDuration }, (_, idx) => bestStart + idx)

  return {
    startIndex: bestStart,
    endIndex: bestEnd,
    startHour: startSlot.hour,
    endHour: endSlot.hour + 1,
    rangeLabel: formatSlotWindowRange(startSlot, endSlot),
    avgPrice: bestAvg,
    indices,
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
export const generateHourlyPriceData = (slots: readonly HourlyPrice[]): PriceByHour[] => {
  if (!slots.length) return []

  const sortedPrices = slots.map(({ price }) => price).sort((a, b) => a - b)
  const minValues = sortedPrices.slice(0, NUM_HIGHLIGHT)
  const maxValues = sortedPrices.slice(-NUM_HIGHLIGHT)

  return slots.map<PriceByHour>((slot) => ({
    ...slot,
    isMax: maxValues.includes(slot.price),
    isMin: minValues.includes(slot.price),
  }))
}

/**
 * Extracts hourly price slots for a given YYYY-MM-DD key (preserving real hours on 23h and 25h DST days)
 */
export const extractPricesForDate = (dateKey: string, data: REE): HourlyPrice[] => {
  const pricesData: Included | undefined = data.included.find((item) => item.type === 'PVPC')
  if (!pricesData) return []

  const matching = pricesData.attributes.values
    .map((entry) => {
      const date = new Date(entry.datetime)
      return {
        price: entry.value,
        datetime: entry.datetime,
        timestamp: date.getTime(),
        dateKey: formatDate(date),
        hour: date.getHours(),
      }
    })
    .filter((entry) => !Number.isNaN(entry.timestamp) && entry.dateKey === dateKey)
    .sort((a, b) => a.timestamp - b.timestamp)

  const hourCounts = new Map<number, number>()
  for (const entry of matching) {
    hourCounts.set(entry.hour, (hourCounts.get(entry.hour) ?? 0) + 1)
  }

  const seenCounts = new Map<number, number>()

  return matching.map<HourlyPrice>(({ price, datetime, timestamp, hour }) => {
    const paddedHour = String(hour).padStart(2, '0')
    const baseRange = formatHourRange(hour, hour + 1)
    const isRepeated = (hourCounts.get(hour) ?? 0) > 1

    if (isRepeated) {
      const count = (seenCounts.get(hour) ?? 0) + 1
      seenCounts.set(hour, count)
      const occurrence: 1 | 2 = count === 1 ? 1 : 2
      const superscript = occurrence === 1 ? '¹' : '²'

      return {
        price,
        datetime,
        timestamp,
        hour,
        label: `${paddedHour}h${superscript}`,
        rangeLabel: `${baseRange} (${occurrence}.ª)`,
        occurrence,
      }
    }

    return {
      price,
      datetime,
      timestamp,
      hour,
      label: `${paddedHour}h`,
      rangeLabel: baseRange,
    }
  })
}

/**
 * Extracts current and tomorrow's prices from REE data
 */
export const getPrices = (data: REE): { readonly prices: HourlyPrice[]; readonly tomorrowPrices: HourlyPrice[] } => {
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
