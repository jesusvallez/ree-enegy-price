import type {
  BestWindow,
  GeoZone,
  GeoZoneConfig,
  HourlyPrice,
  Included,
  PriceAdvice,
  PriceByHour,
  REE,
  TariffPeriod,
  ThemeMode,
  WindowDuration,
} from '~/@types'

const INTERVAL = 20
const NUM_HIGHLIGHT = 4

export const MIN_DATE_KEY = '2021-06-01'
export const DEFAULT_TIME_ZONE = 'Europe/Madrid'

export const GEO_ZONES = [
  { id: 'peninsula', label: 'Península', timeZone: 'Europe/Madrid' },
  { id: 'baleares', label: 'Baleares', timeZone: 'Europe/Madrid' },
  { id: 'canarias', label: 'Canarias', timeZone: 'Atlantic/Canary' },
  { id: 'ceuta-melilla', label: 'Ceuta y Melilla', timeZone: 'Europe/Madrid' },
] as const satisfies readonly GeoZoneConfig[]

export const isGeoZone = (value: unknown): value is GeoZone =>
  typeof value === 'string' && GEO_ZONES.some((zone) => zone.id === value)

export const getGeoZoneConfig = (zone: GeoZone): GeoZoneConfig =>
  GEO_ZONES.find((item) => item.id === zone) ?? GEO_ZONES[0]

export const detectDefaultGeoZone = (): GeoZone => {
  try {
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (browserTz === 'Atlantic/Canary') return 'canarias'
  } catch {
    // Fallback to peninsula
  }

  return 'peninsula'
}

export const readInitialGeoZone = (): GeoZone => {
  try {
    const saved = localStorage.getItem('geo-zone')
    if (isGeoZone(saved)) return saved
  } catch {
    // Ignore storage restrictions
  }

  return detectDefaultGeoZone()
}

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
 * Formats a Date as a YYYY-MM-DD key in the given IANA timeZone
 */
const formatDate = (date: Date, timeZone = DEFAULT_TIME_ZONE): string => {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date)

    const year = parts.find((p) => p.type === 'year')?.value
    const month = parts.find((p) => p.type === 'month')?.value
    const day = parts.find((p) => p.type === 'day')?.value
    if (year && month && day) return `${year}-${month}-${day}`
  } catch {
    // Fallback to local Date formatting
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

/**
 * Returns the 0-23 wall-clock hour of a Date in the given IANA timeZone
 */
const getHourInTimeZone = (date: Date, timeZone = DEFAULT_TIME_ZONE): number => {
  try {
    const hourPart = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(date)
    const parsed = Number.parseInt(hourPart, 10)
    if (!Number.isNaN(parsed)) return parsed === 24 ? 0 : parsed
  } catch {
    // Fallback to local hour
  }

  return date.getHours()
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
 * Returns today's YYYY-MM-DD key in the given IANA timeZone
 */
export const getTodayKey = (timeZone = DEFAULT_TIME_ZONE): string => formatDate(new Date(), timeZone)

/**
 * Adds a number of days to a YYYY-MM-DD key and returns the new key
 */
export const addDaysToDateKey = (dateKey: string, deltaDays: number): string => {
  const base = parseDateKey(dateKey) ?? new Date()
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays)
  const year = next.getFullYear()
  const month = String(next.getMonth() + 1).padStart(2, '0')
  const day = String(next.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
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
 * Gets the current hour (0-23) in the given IANA timeZone
 */
const getCurrentHour = (timeZone = DEFAULT_TIME_ZONE): number => getHourInTimeZone(new Date(), timeZone)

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
 * Returns the short timezone abbreviation (e.g. CET / CEST / WET / WEST)
 */
export const getTimezoneLabel = (timeZone = DEFAULT_TIME_ZONE, date = new Date()): string => {
  try {
    const parts = new Intl.DateTimeFormat('es-ES', { timeZone, timeZoneName: 'short' }).formatToParts(date)
    const tz = parts.find((part) => part.type === 'timeZoneName')?.value

    return tz ?? (timeZone === 'Atlantic/Canary' ? 'WET' : 'CET')
  } catch {
    return timeZone === 'Atlantic/Canary' ? 'WET' : 'CET'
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
const HOUR_TICK_BUFFER_MS = 1_000

/**
 * Returns milliseconds until the next top-of-the-hour boundary (+1s safety buffer)
 */
export const getMsUntilNextHour = (nowMs = Date.now()): number =>
  ONE_HOUR_MS - (nowMs % ONE_HOUR_MS) + HOUR_TICK_BUFFER_MS

/**
 * Returns whether tomorrow's PVPC prices should already be published (after 20:30 Europe/Madrid)
 */
export const isAfterTomorrowPublishWindow = (now = new Date()): boolean => {
  const madridHour = getHourInTimeZone(now, DEFAULT_TIME_ZONE)
  if (madridHour > 20) return true
  if (madridHour < 20) return false

  try {
    const minutePart = new Intl.DateTimeFormat('en-GB', {
      timeZone: DEFAULT_TIME_ZONE,
      minute: '2-digit',
    }).format(now)
    const minute = Number.parseInt(minutePart, 10)
    return !Number.isNaN(minute) && minute >= 30
  } catch {
    return now.getMinutes() >= 30
  }
}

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
export const findCurrentSlotIndex = (
  slots: readonly HourlyPrice[],
  nowMs = Date.now(),
  timeZone = DEFAULT_TIME_ZONE,
): number => {
  if (!slots.length) return 0

  const exactIndex = slots.findIndex((slot) => nowMs >= slot.timestamp && nowMs < slot.timestamp + ONE_HOUR_MS)
  if (exactIndex !== -1) return exactIndex

  const currentHour = getHourInTimeZone(new Date(nowMs), timeZone)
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
 * Computes actionable traffic-light status and savings advice for today or tomorrow
 */
export const computePriceAdvice = ({
  slots,
  avgPrice,
  bestWindow,
  currentSlotIndex,
  windowDuration,
  isToday,
  isTomorrow,
  tzLabel,
}: {
  readonly slots: readonly PriceByHour[]
  readonly avgPrice: number
  readonly bestWindow: BestWindow | null
  readonly currentSlotIndex: number
  readonly windowDuration: WindowDuration
  readonly isToday: boolean
  readonly isTomorrow: boolean
  readonly tzLabel: string
}): PriceAdvice | null => {
  if (!slots.length || (!isToday && !isTomorrow)) return null

  if (isTomorrow) {
    if (!bestWindow) return null
    const dropVsAvg = avgPrice > 0 ? Math.round(((avgPrice - bestWindow.avgPrice) / avgPrice) * 100) : 0

    return {
      level: 'good',
      badge: 'Mañana',
      headline: `Mejor tramo (${windowDuration} h): ${bestWindow.rangeLabel} ${tzLabel}`,
      detail:
        dropVsAvg > 3
          ? `${formatPriceEurKwh(bestWindow.avgPrice)} de media, un ${dropVsAvg}% por debajo del promedio de mañana.`
          : `${formatPriceEurKwh(bestWindow.avgPrice)} de media frente a los ${formatPriceEurKwh(avgPrice)} del día.`,
    }
  }

  const currentSlot = slots[currentSlotIndex]
  if (!currentSlot) return null

  const vsAvgPct = avgPrice > 0 ? Math.round(((currentSlot.price - avgPrice) / avgPrice) * 100) : 0
  const hasFutureBest = bestWindow !== null && bestWindow.startIndex > currentSlotIndex
  const hoursToWait = hasFutureBest ? bestWindow.startIndex - currentSlotIndex : 0
  const dropPct =
    hasFutureBest && currentSlot.price > 0
      ? Math.round(((currentSlot.price - bestWindow.avgPrice) / currentSlot.price) * 100)
      : 0
  const bestStartTime = hasFutureBest ? `${String(bestWindow.startHour).padStart(2, '0')}:00` : ''
  const isInsideBest = bestWindow !== null && bestWindow.indices.includes(currentSlotIndex)

  // Green: currently in the best window, at a daily minimum, or significantly cheaper than average with no big drop ahead
  if (isInsideBest || (dropPct < 10 && (currentSlot.isMin || vsAvgPct <= -10))) {
    const headline =
      isInsideBest && bestWindow.indices.length > 1
        ? `Buen momento: estás en el mejor tramo (${bestWindow.rangeLabel})`
        : 'Buen momento para consumir ahora'

    const detail =
      vsAvgPct <= -3
        ? `Ahora está un ${Math.abs(vsAvgPct)}% por debajo de la media del día (${formatPriceEurKwh(avgPrice)}).`
        : `Es la franja más económica disponible en lo que queda de día (${formatPriceEurKwh(currentSlot.price)}).`

    return {
      level: 'good',
      badge: 'Barato',
      headline,
      detail,
    }
  }

  // Red: expensive right now OR a meaningful drop (>= 20%) is coming later today
  if (currentSlot.isMax || vsAvgPct >= 15 || dropPct >= 20) {
    if (hasFutureBest && dropPct >= 10) {
      return {
        level: 'high',
        badge: 'Espera',
        headline: `Espera ${hoursToWait} h: a las ${bestStartTime} baja un ${dropPct}%`,
        detail: `Mejor tramo de ${windowDuration} h (${bestWindow.rangeLabel} ${tzLabel}) a ${formatPriceEurKwh(bestWindow.avgPrice)} de media frente a los ${formatPriceEurKwh(currentSlot.price)} actuales.`,
      }
    }

    return {
      level: 'high',
      badge: 'Caro',
      headline: 'Precio alto en esta franja',
      detail:
        vsAvgPct > 0
          ? `Un ${vsAvgPct}% por encima de la media de hoy (${formatPriceEurKwh(avgPrice)}). Si puedes, aplaza el consumo.`
          : `Conviene limitar consumos intensivos en esta hora (${formatPriceEurKwh(currentSlot.price)}).`,
    }
  }

  // Amber: moderate price, possibly a modest saving later
  if (hasFutureBest && dropPct >= 8) {
    return {
      level: 'moderate',
      badge: 'Moderado',
      headline: `Precio moderado · Espera ${hoursToWait} h para ahorrar un ${dropPct}%`,
      detail: `A las ${bestStartTime} empieza el mejor tramo de ${windowDuration} h (${bestWindow.rangeLabel} ${tzLabel}) a ${formatPriceEurKwh(bestWindow.avgPrice)} de media.`,
    }
  }

  return {
    level: 'moderate',
    badge: 'Normal',
    headline: 'Precio en torno a la media del día',
    detail: `${formatPriceEurKwh(currentSlot.price)} ahora frente a ${formatPriceEurKwh(avgPrice)} de media hoy.`,
  }
}

/**
 * Gets the current date and tomorrow's date in ISO 8601 format
 */
const getDateRange = (timeZone = DEFAULT_TIME_ZONE): { readonly startDate: string; readonly endDate: string } => {
  const todayKey = getTodayKey(timeZone)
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
 * Extracts hourly price slots for a given YYYY-MM-DD key in the target timeZone
 * (preserving real hours on 23h and 25h DST days)
 */
export const extractPricesForDate = (dateKey: string, data: REE, timeZone = DEFAULT_TIME_ZONE): HourlyPrice[] => {
  const pricesData: Included | undefined = data.included.find((item) => item.type === 'PVPC')
  if (!pricesData) return []

  const matching = pricesData.attributes.values
    .map((entry) => {
      const date = new Date(entry.datetime)
      return {
        price: entry.value,
        datetime: entry.datetime,
        timestamp: date.getTime(),
        dateKey: formatDate(date, timeZone),
        hour: getHourInTimeZone(date, timeZone),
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
 * Extracts current and tomorrow's prices from REE data in the target timeZone
 */
export const getPrices = (
  data: REE,
  timeZone = DEFAULT_TIME_ZONE,
): { readonly prices: HourlyPrice[]; readonly tomorrowPrices: HourlyPrice[] } => {
  const todayKey = getTodayKey(timeZone)
  const tomorrowKey = addDaysToDateKey(todayKey, 1)

  return {
    prices: extractPricesForDate(todayKey, data, timeZone),
    tomorrowPrices: extractPricesForDate(tomorrowKey, data, timeZone),
  }
}

/**
 * Generates the REE API URL for a given start and end YYYY-MM-DD key.
 * For Atlantic/Canary (1 h behind CET/CEST), extends end_date into the next day
 * so the 23:00-24:00 WET slot (00:00 CET) is included.
 */
export const generateURLForRange = (startKey: string, endKey = startKey, timeZone = DEFAULT_TIME_ZONE): string => {
  const endDate = timeZone === 'Atlantic/Canary' ? `${addDaysToDateKey(endKey, 1)}T01:59` : `${endKey}T23:59`

  return `https://apidatos.ree.es/es/datos/mercados/precios-mercados-tiempo-real?start_date=${startKey}T00:00&end_date=${endDate}&time_trunc=hour`
}

/**
 * Generates the API URL for today and tomorrow
 */
export const generateURL = (timeZone = DEFAULT_TIME_ZONE): string => {
  const { startDate, endDate } = getDateRange(timeZone)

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
