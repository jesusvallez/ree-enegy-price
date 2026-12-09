import type { AdviceLevel, ChartData, Colors, GeoZone, ThemeMode, WindowDuration } from '~/@types'
import {
  addDaysToDateKey,
  computePriceAdvice,
  findBestWindow,
  findCurrentSlotIndex,
  formatHumanDate,
  formatPriceEurKwh,
  getGeoZoneConfig,
  getMsUntilNextHour,
  getTariffLabel,
  getTariffPeriod,
  getTimezoneLabel,
  getTodayKey,
  isAfterTomorrowPublishWindow,
  isDarkModeActive,
  isGeoZone,
  isThemeMode,
  isWindowDuration,
  MIN_DATE_KEY,
  parseDateKey,
} from '~/helpers'
import { fetchREEPricesForDate } from '~/helpers/api'

import {
  generateAnnotations,
  generateBestWindowAnnotation,
  generateChartConfig,
  generateChartData,
  getChartGridWidth,
  getColors,
} from './chart-generator'
import {
  createReminderTarget,
  downloadReminderIcs,
  isNotificationSupported,
  isSameReminder,
  playReminderChime,
  readStoredReminder,
  saveStoredReminder,
  triggerBrowserReminderNotification,
  type WindowReminderTarget,
} from './reminders'
import { buildPriceTableFragment } from './table-generator'

export interface AppElements {
  readonly table: HTMLTableSectionElement | null
  readonly statusLive: HTMLElement | null
  readonly tzBadge: HTMLElement | null
  readonly geoZoneSelect: HTMLSelectElement | null
  readonly dateNavigator: HTMLElement | null
  readonly datePrev: HTMLButtonElement | null
  readonly dateNext: HTMLButtonElement | null
  readonly dateToday: HTMLButtonElement | null
  readonly datePicker: HTMLInputElement | null
  readonly dateHint: HTMLElement | null
  readonly summaryCurrentLabel: HTMLElement | null
  readonly summaryCurrentPrice: HTMLElement | null
  readonly summaryCurrentMeta: HTMLElement | null
  readonly summaryMinPrice: HTMLElement | null
  readonly summaryMinMeta: HTMLElement | null
  readonly summaryMaxPrice: HTMLElement | null
  readonly summaryMaxMeta: HTMLElement | null
  readonly summaryAvgPrice: HTMLElement | null
  readonly summaryAvgMeta: HTMLElement | null
  readonly adviceBanner: HTMLElement | null
  readonly adviceSwatch: HTMLElement | null
  readonly adviceBadge: HTMLElement | null
  readonly adviceHeadline: HTMLElement | null
  readonly adviceDetail: HTMLElement | null
  readonly adviceActions: HTMLElement | null
  readonly reminderNotifyBtn: HTMLButtonElement | null
  readonly reminderNotifyLabel: HTMLElement | null
  readonly reminderIcsBtn: HTMLButtonElement | null
  readonly reminderFeedback: HTMLElement | null
  readonly bestWindowRange: HTMLElement | null
  readonly bestWindowPrice: HTMLElement | null
  readonly bestWindowButtons: NodeListOf<HTMLButtonElement>
  readonly allHoursToggle: HTMLButtonElement | null
}

export interface AppState {
  selectedDateKey: string
  readonly todayKey: string
  readonly maxDateKey: string
  readonly hasTomorrowPrices: boolean
  readonly geoZone: GeoZone
  readonly timeZone: string
  windowDuration: WindowDuration
  showAllHours: boolean
}

const syncUrlDate = (dateKey: string, todayKey: string): void => {
  try {
    const url = new URL(window.location.href)
    if (dateKey === todayKey) {
      url.searchParams.delete('date')
    } else {
      url.searchParams.set('date', dateKey)
    }
    window.history.replaceState({}, '', url.toString())
  } catch {
    // Ignore history API restrictions
  }
}

export const syncDateControls = (elements: AppElements, state: Readonly<AppState>, customHint?: string): void => {
  const isToday = state.selectedDateKey === state.todayKey
  const isTomorrow = state.selectedDateKey > state.todayKey
  const isAtMin = state.selectedDateKey <= MIN_DATE_KEY
  const isAtMax = state.selectedDateKey >= state.maxDateKey

  if (elements.datePicker) {
    elements.datePicker.min = MIN_DATE_KEY
    elements.datePicker.max = state.maxDateKey
    elements.datePicker.value = state.selectedDateKey
  }

  if (elements.datePrev) {
    elements.datePrev.disabled = isAtMin
  }

  if (elements.dateNext) {
    elements.dateNext.disabled = isAtMax
  }

  if (elements.dateToday) {
    elements.dateToday.disabled = isToday
  }

  if (elements.dateHint) {
    if (customHint) {
      elements.dateHint.textContent = customHint
      return
    }

    if (isToday) {
      const tomorrowTimeHint = state.timeZone === 'Atlantic/Canary' ? '19:30 h (hora canaria)' : '20:30 h'
      elements.dateHint.textContent = state.hasTomorrowPrices
        ? 'Precios de mañana ya disponibles.'
        : `Precios de mañana disponibles a partir de las ${tomorrowTimeHint}.`
    } else if (isTomorrow) {
      elements.dateHint.textContent = `Consultando precios de mañana (${formatHumanDate(state.selectedDateKey)}).`
    } else {
      elements.dateHint.textContent = `Consultando histórico del ${formatHumanDate(state.selectedDateKey)}.`
    }
  }
}

const getActiveReminderTarget = (activeData: ChartData, state: Readonly<AppState>): WindowReminderTarget | null => {
  const slots = activeData.pricesByHour
  if (!slots.length) return null

  const isToday = state.selectedDateKey === state.todayKey
  const isTomorrow = state.selectedDateKey > state.todayKey
  if (!isToday && !isTomorrow) return null

  const currentSlotIndex = isToday ? findCurrentSlotIndex(slots, Date.now(), state.timeZone) : 0
  const bestWindow = findBestWindow(slots, state.windowDuration, isToday ? currentSlotIndex : 0)
  if (!bestWindow) return null

  const startSlot = slots[bestWindow.startIndex]
  const endSlot = slots[bestWindow.endIndex]
  if (!startSlot || !endSlot) return null

  // Only offer reminders for windows that haven't started yet
  if (startSlot.timestamp <= Date.now()) return null

  return createReminderTarget({
    dateKey: state.selectedDateKey,
    startTimestamp: startSlot.timestamp,
    endSlotTimestamp: endSlot.timestamp,
    rangeLabel: bestWindow.rangeLabel,
    startHour: bestWindow.startHour,
    avgPrice: bestWindow.avgPrice,
    durationHours: state.windowDuration,
    tzLabel: getTimezoneLabel(state.timeZone),
    timeZone: state.timeZone,
  })
}

const syncReminderControls = (
  elements: AppElements,
  target: WindowReminderTarget | null,
  armedReminder: WindowReminderTarget | null,
): void => {
  if (!elements.adviceActions) return

  if (!target) {
    elements.adviceActions.setAttribute('hidden', '')
    return
  }

  elements.adviceActions.removeAttribute('hidden')

  const isArmed = isSameReminder(target, armedReminder)
  if (elements.reminderNotifyBtn) {
    elements.reminderNotifyBtn.setAttribute('aria-pressed', String(isArmed))
    elements.reminderNotifyBtn.title = isArmed
      ? 'Cancelar aviso del navegador'
      : `Activar notificación del navegador a las ${target.notifyTimeLabel}${target.isEarlyLead ? ' (5 min antes)' : ''}`
  }
  if (elements.reminderNotifyLabel) {
    elements.reminderNotifyLabel.textContent = isArmed
      ? `Aviso activo · ${target.notifyTimeLabel}`
      : `Avísame a las ${target.notifyTimeLabel}`
  }
}

export const updateSummaryAndWindow = (
  elements: AppElements,
  activeData: ChartData,
  state: Readonly<AppState>,
  armedReminder: WindowReminderTarget | null = readStoredReminder(),
): readonly number[] => {
  const slots = activeData.pricesByHour
  if (!slots.length) return []

  const tz = getTimezoneLabel(state.timeZone)
  const isToday = state.selectedDateKey === state.todayKey
  const isTomorrow = state.selectedDateKey > state.todayKey
  const targetDate = parseDateKey(state.selectedDateKey) ?? new Date()
  const currentSlotIndex = findCurrentSlotIndex(slots, Date.now(), state.timeZone)

  const minSlot = slots.reduce((best, slot) => (slot.price < best.price ? slot : best), slots[0]!)
  const maxSlot = slots.reduce((best, slot) => (slot.price > best.price ? slot : best), slots[0]!)

  const referenceIndex = isToday ? currentSlotIndex : 0
  const referenceSlot = slots[referenceIndex] ?? slots[0]!
  const currentPrice = referenceSlot.price
  const currentPeriod = getTariffPeriod(referenceSlot.hour, targetDate)

  if (elements.summaryCurrentLabel) {
    elements.summaryCurrentLabel.textContent = isToday ? 'Precio actual' : 'Primer tramo (00h)'
  }

  if (elements.summaryCurrentPrice) {
    elements.summaryCurrentPrice.textContent = formatPriceEurKwh(currentPrice)
  }

  if (elements.summaryCurrentMeta) {
    const dayPrefix = isToday ? '' : `${formatHumanDate(state.selectedDateKey)} `
    const label = `${dayPrefix}${referenceSlot.rangeLabel} ${tz}`

    const swatch = document.createElement('span')
    swatch.className = `tariff-swatch tariff-swatch--${currentPeriod}`
    swatch.setAttribute('aria-hidden', 'true')

    const periodSpan = document.createElement('span')
    periodSpan.textContent = getTariffLabel(currentPeriod)

    const timeSpan = document.createElement('span')
    timeSpan.className = 'measure text-muted'
    timeSpan.textContent = label

    elements.summaryCurrentMeta.replaceChildren(swatch, periodSpan, timeSpan)
  }

  if (elements.summaryMinPrice) {
    elements.summaryMinPrice.textContent = formatPriceEurKwh(minSlot.price)
  }
  if (elements.summaryMinMeta) {
    elements.summaryMinMeta.textContent = `${minSlot.rangeLabel} ${tz}`
  }

  if (elements.summaryMaxPrice) {
    elements.summaryMaxPrice.textContent = formatPriceEurKwh(maxSlot.price)
  }
  if (elements.summaryMaxMeta) {
    elements.summaryMaxMeta.textContent = `${maxSlot.rangeLabel} ${tz}`
  }

  if (elements.summaryAvgPrice) {
    elements.summaryAvgPrice.textContent = formatPriceEurKwh(activeData.avgPrice)
  }
  if (elements.summaryAvgMeta) {
    const hoursLabel = `${slots.length} h`
    if (isToday) {
      elements.summaryAvgMeta.textContent = `Promedio hoy (${hoursLabel})`
    } else if (isTomorrow) {
      elements.summaryAvgMeta.textContent = `Promedio mañana (${hoursLabel})`
    } else {
      const dstSuffix = slots.length !== 24 ? ` (${hoursLabel})` : ''
      elements.summaryAvgMeta.textContent = `Promedio ${formatHumanDate(state.selectedDateKey)}${dstSuffix}`
    }
  }

  const startFromIndex = isToday ? currentSlotIndex : 0
  const bestWindow = findBestWindow(slots, state.windowDuration, startFromIndex)

  const advice = computePriceAdvice({
    slots,
    avgPrice: activeData.avgPrice,
    bestWindow,
    currentSlotIndex,
    windowDuration: state.windowDuration,
    isToday,
    isTomorrow,
    tzLabel: tz,
  })

  if (elements.adviceBanner) {
    if (!advice) {
      elements.adviceBanner.setAttribute('hidden', '')
    } else {
      const swatchByLevel: Record<AdviceLevel, string> = {
        good: 'tariff-swatch--valle',
        moderate: 'tariff-swatch--llano',
        high: 'tariff-swatch--punta',
      }

      elements.adviceBanner.removeAttribute('hidden')
      elements.adviceBanner.classList.remove('advice-banner--good', 'advice-banner--moderate', 'advice-banner--high')
      elements.adviceBanner.classList.add(`advice-banner--${advice.level}`)

      if (elements.adviceSwatch) {
        elements.adviceSwatch.className = `tariff-swatch ${swatchByLevel[advice.level]} mt-1.5`
      }
      if (elements.adviceBadge) {
        elements.adviceBadge.textContent = advice.badge
      }
      if (elements.adviceHeadline) {
        elements.adviceHeadline.textContent = advice.headline
      }
      if (elements.adviceDetail) {
        elements.adviceDetail.textContent = advice.detail
      }
      elements.reminderFeedback?.setAttribute('hidden', '')
    }
  }

  syncReminderControls(elements, getActiveReminderTarget(activeData, state), armedReminder)

  if (bestWindow) {
    if (elements.bestWindowRange) {
      elements.bestWindowRange.textContent = `${bestWindow.rangeLabel} ${tz}`
    }
    if (elements.bestWindowPrice) {
      elements.bestWindowPrice.textContent = `${formatPriceEurKwh(bestWindow.avgPrice)} media`
    }

    return bestWindow.indices
  }

  return []
}

const renderTableOnly = (
  elements: AppElements,
  activeData: ChartData,
  state: Readonly<AppState>,
  bestWindowIndices: readonly number[],
): void => {
  const isToday = state.selectedDateKey === state.todayKey
  const totalHours = activeData.pricesByHour.length

  if (elements.allHoursToggle) {
    elements.allHoursToggle.disabled = !isToday
    elements.allHoursToggle.textContent = state.showAllHours ? 'Ver desde hora actual' : `Ver las ${totalHours} horas`
  }

  if (elements.table) {
    const fragment = buildPriceTableFragment(activeData.pricesByHour, {
      todayPrices: isToday,
      showAllHours: isToday ? state.showAllHours : true,
      bestWindowIndices,
      targetDate: parseDateKey(state.selectedDateKey) ?? new Date(),
      timeZone: state.timeZone,
    })
    elements.table.replaceChildren(fragment)
  }
}

const syncBestWindowChartAnnotation = (
  chart: ApexCharts,
  activeData: ChartData,
  bestWindowIndices: readonly number[],
  colors: Colors,
): void => {
  chart.removeAnnotation('best-window')
  const bestWindowAnnotation = generateBestWindowAnnotation({
    slots: activeData.pricesByHour,
    bestWindowIndices,
    colors,
    gridWidth: getChartGridWidth(chart),
  })
  if (bestWindowAnnotation) {
    // pushToMemory = false prevents ApexCharts from replaying stale px coordinates on resize
    chart.addXaxisAnnotation(bestWindowAnnotation, false)
  }
}

const renderChartOnly = (
  chart: ApexCharts,
  activeData: ChartData,
  isToday: boolean,
  colors: Colors,
  timeZone: string,
  bestWindowIndices: readonly number[],
): void => {
  const config = generateChartConfig({ ...activeData, colors })
  void chart.updateOptions(config).then(() => {
    chart.clearAnnotations()

    syncBestWindowChartAnnotation(chart, activeData, bestWindowIndices, colors)

    const currentSlot = activeData.pricesByHour[findCurrentSlotIndex(activeData.pricesByHour, Date.now(), timeZone)]
    const { xAxis, yAxis } = generateAnnotations({
      avgPrice: activeData.avgPrice,
      colors,
      currentSlotLabel: currentSlot?.label,
    })
    if (isToday) {
      chart.addXaxisAnnotation(xAxis)
    }
    chart.addYaxisAnnotation(yAxis)
  })
}

export interface AppCallbacks {
  readonly onGeoZoneChange?: (zone: GeoZone) => void
  readonly onReloadRequired?: () => void
}

const TOMORROW_RETRY_THROTTLE_MS = 10 * 60 * 1000

/**
 * Binds all interactive UI events with an AbortController to prevent duplicate listeners on retry
 */
export const bindAppEvents = (
  chart: ApexCharts,
  elements: AppElements,
  priceCache: Map<string, ChartData>,
  state: AppState,
  callbacks: AppCallbacks = {},
): AbortController => {
  const controller = new AbortController()
  const { signal } = controller
  let pendingDateFetch: AbortController | null = null
  let hourTimerId: number | null = null
  let reminderTimerId: number | null = null
  let lastTomorrowRetryMs = 0
  let armedReminder: WindowReminderTarget | null = readStoredReminder()
  const baseDocumentTitle = document.title

  const getActiveData = (): ChartData | undefined => priceCache.get(state.selectedDateKey)

  const setReminderFeedback = (message: string | null): void => {
    if (!elements.reminderFeedback) return
    if (!message) {
      elements.reminderFeedback.textContent = ''
      elements.reminderFeedback.setAttribute('hidden', '')
    } else {
      elements.reminderFeedback.textContent = message
      elements.reminderFeedback.removeAttribute('hidden')
    }
  }

  const clearReminderTimer = (): void => {
    if (reminderTimerId !== null) {
      window.clearTimeout(reminderTimerId)
      reminderTimerId = null
    }
  }

  const fireArmedReminder = (target: WindowReminderTarget): void => {
    clearReminderTimer()
    armedReminder = null
    saveStoredReminder(null)

    const message = target.isEarlyLead
      ? `Aviso: en 5 min empieza tu tramo barato (${target.rangeLabel} ${target.tzLabel}).`
      : `Aviso: empieza tu tramo barato (${target.rangeLabel} ${target.tzLabel}).`

    triggerBrowserReminderNotification(target)
    playReminderChime()
    setReminderFeedback(message)
    announce(message)

    if (document.visibilityState !== 'visible') {
      document.title = `Tramo barato (${target.startTimeLabel}) · ${baseDocumentTitle}`
    }

    const currentData = getActiveData()
    if (currentData) {
      syncReminderControls(elements, getActiveReminderTarget(currentData, state), null)
    }
  }

  const scheduleArmedReminder = (target: WindowReminderTarget | null): void => {
    clearReminderTimer()
    armedReminder = target
    saveStoredReminder(target)

    const activeData = getActiveData()
    if (activeData) {
      syncReminderControls(elements, getActiveReminderTarget(activeData, state), armedReminder)
    }

    if (!target || signal.aborted) return

    const delayMs = target.notifyTimestamp - Date.now()
    if (delayMs <= 0) {
      // Fire immediately if we just crossed the threshold (within 5 min grace window)
      if (Date.now() <= target.startTimestamp + 60_000) {
        fireArmedReminder(target)
      } else {
        armedReminder = null
        saveStoredReminder(null)
      }
      return
    }

    reminderTimerId = window.setTimeout(() => {
      reminderTimerId = null
      fireArmedReminder(target)
    }, delayMs)
  }

  if (armedReminder) {
    scheduleArmedReminder(armedReminder)
  }

  const getCurrentTodaySlotIndex = (): number => {
    const todayData = priceCache.get(state.todayKey)
    if (!todayData) return -1

    return findCurrentSlotIndex(todayData.pricesByHour, Date.now(), state.timeZone)
  }

  let lastKnownSlotIndex = getCurrentTodaySlotIndex()

  const announce = (message: string): void => {
    if (elements.statusLive) {
      elements.statusLive.textContent = message
    }
  }

  let lastBestWindowIndices: readonly number[] = []

  const getCurrentBestWindowIndices = (activeData: ChartData): readonly number[] => {
    const isToday = state.selectedDateKey === state.todayKey
    const startFromIndex = isToday ? findCurrentSlotIndex(activeData.pricesByHour, Date.now(), state.timeZone) : 0
    return findBestWindow(activeData.pricesByHour, state.windowDuration, startFromIndex)?.indices ?? []
  }

  const refreshTableAndSummary = (updateChartBand = false): void => {
    const activeData = getActiveData()
    if (!activeData) return

    const bestWindowIndices = updateSummaryAndWindow(elements, activeData, state, armedReminder)
    lastBestWindowIndices = bestWindowIndices
    renderTableOnly(elements, activeData, state, bestWindowIndices)

    if (updateChartBand) {
      syncBestWindowChartAnnotation(chart, activeData, bestWindowIndices, getColors({ darkMode: isDarkModeActive() }))
    }
  }

  const refreshAll = (): void => {
    const activeData = getActiveData()
    if (!activeData) return

    const isToday = state.selectedDateKey === state.todayKey
    const colors = getColors({ darkMode: isDarkModeActive() })
    const bestWindowIndices = updateSummaryAndWindow(elements, activeData, state, armedReminder)
    lastBestWindowIndices = bestWindowIndices
    renderChartOnly(chart, activeData, isToday, colors, state.timeZone, bestWindowIndices)
    renderTableOnly(elements, activeData, state, bestWindowIndices)
    syncDateControls(elements, state)
  }

  const selectDate = async (targetKey: string): Promise<void> => {
    if (!parseDateKey(targetKey)) return
    if (targetKey < MIN_DATE_KEY || targetKey > state.maxDateKey) return
    if (targetKey === state.selectedDateKey && priceCache.has(targetKey)) return

    pendingDateFetch?.abort()

    const cached = priceCache.get(targetKey)
    if (cached) {
      state.selectedDateKey = targetKey
      syncUrlDate(targetKey, state.todayKey)
      refreshAll()
      announce(`Mostrando precios del ${formatHumanDate(targetKey)}.`)
      return
    }

    pendingDateFetch = new AbortController()
    elements.dateNavigator?.setAttribute('aria-busy', 'true')
    syncDateControls(elements, state, `Cargando datos del ${formatHumanDate(targetKey)}…`)

    const result = await fetchREEPricesForDate(targetKey, pendingDateFetch.signal, state.timeZone)
    elements.dateNavigator?.setAttribute('aria-busy', 'false')

    if (pendingDateFetch.signal.aborted) return

    if (!result.ok || result.data.length === 0) {
      syncDateControls(elements, state, `No se encontraron datos de REE para el ${formatHumanDate(targetKey)}.`)
      announce(`No se pudieron cargar los precios del ${formatHumanDate(targetKey)}.`)
      return
    }

    priceCache.set(targetKey, generateChartData(result.data))
    state.selectedDateKey = targetKey
    syncUrlDate(targetKey, state.todayKey)
    refreshAll()
    announce(`Mostrando precios del ${formatHumanDate(targetKey)}.`)
  }

  // Date navigation buttons & native date input
  elements.datePrev?.addEventListener(
    'click',
    () => {
      void selectDate(addDaysToDateKey(state.selectedDateKey, -1))
    },
    { signal },
  )

  elements.dateNext?.addEventListener(
    'click',
    () => {
      void selectDate(addDaysToDateKey(state.selectedDateKey, 1))
    },
    { signal },
  )

  elements.dateToday?.addEventListener(
    'click',
    () => {
      void selectDate(state.todayKey)
    },
    { signal },
  )

  elements.datePicker?.addEventListener(
    'change',
    () => {
      const picked = elements.datePicker?.value
      if (picked) {
        void selectDate(picked)
      }
    },
    { signal },
  )

  // Best consecutive window duration buttons (1h, 2h, 3h) — updates summary, table, and chart band only
  elements.bestWindowButtons.forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        const hours = Number(btn.dataset.windowHours)
        if (!isWindowDuration(hours)) return

        state.windowDuration = hours
        elements.bestWindowButtons.forEach((item) => {
          item.setAttribute('aria-pressed', String(item === btn))
        })
        refreshTableAndSummary(true)
        announce(`Mejor tramo consecutivo de ${hours} h actualizado.`)
      },
      { signal },
    )
  })

  // Toggle all hours vs remaining hours in table — updates table only (instant, no chart flicker)
  elements.allHoursToggle?.addEventListener(
    'click',
    () => {
      state.showAllHours = !state.showAllHours
      elements.allHoursToggle?.setAttribute('aria-pressed', String(state.showAllHours))
      refreshTableAndSummary()
    },
    { signal },
  )

  // Cheap-window reminder: browser notification toggle
  elements.reminderNotifyBtn?.addEventListener(
    'click',
    () => {
      const activeData = getActiveData()
      if (!activeData) return

      const target = getActiveReminderTarget(activeData, state)
      if (!target) return

      // Cancel if already armed for this exact window
      if (isSameReminder(target, armedReminder)) {
        scheduleArmedReminder(null)
        setReminderFeedback(null)
        announce(`Aviso de las ${target.notifyTimeLabel} cancelado.`)
        return
      }

      if (!isNotificationSupported()) {
        setReminderFeedback('Este navegador no admite notificaciones. Usa el botón Calendario (.ics).')
        return
      }

      const arm = (): void => {
        scheduleArmedReminder(target)
        setReminderFeedback(
          `Aviso activado para las ${target.notifyTimeLabel} ${target.tzLabel}${target.isEarlyLead ? ' (5 min antes)' : ''} · mantén la pestaña abierta o usa Calendario.`,
        )
        announce(`Aviso activado para las ${target.notifyTimeLabel}.`)
      }

      if (Notification.permission === 'granted') {
        arm()
        return
      }

      if (Notification.permission === 'denied') {
        setReminderFeedback('Notificaciones bloqueadas en el navegador. Usa el botón Calendario (.ics).')
        return
      }

      void Notification.requestPermission().then((permission) => {
        if (signal.aborted) return
        if (permission === 'granted') {
          arm()
        } else {
          setReminderFeedback('Permiso de notificaciones denegado. Puedes añadir el aviso con el botón Calendario.')
        }
      })
    },
    { signal },
  )

  // Cheap-window reminder: download .ics calendar file
  elements.reminderIcsBtn?.addEventListener(
    'click',
    () => {
      const activeData = getActiveData()
      if (!activeData) return

      const target = getActiveReminderTarget(activeData, state)
      if (!target) return

      downloadReminderIcs(target)
      setReminderFeedback(`Evento .ics descargado para ${target.rangeLabel} ${target.tzLabel} (aviso 5 min antes).`)
      announce(`Recordatorio de calendario descargado para las ${target.startTimeLabel}.`)
    },
    { signal },
  )

  // Geo zone selector change
  elements.geoZoneSelect?.addEventListener(
    'change',
    () => {
      const nextZone = elements.geoZoneSelect?.value
      if (!isGeoZone(nextZone) || nextZone === state.geoZone) return

      try {
        localStorage.setItem('geo-zone', nextZone)
      } catch {
        // Ignore storage restrictions
      }

      const config = getGeoZoneConfig(nextZone)
      if (elements.tzBadge) {
        elements.tzBadge.textContent = getTimezoneLabel(config.timeZone)
      }
      announce(`Zona horaria cambiada a ${config.label} (${getTimezoneLabel(config.timeZone)}).`)
      callbacks.onGeoZoneChange?.(nextZone)
    },
    { signal },
  )

  // Automatic hourly & daily refresh (plus catch-up when returning to a backgrounded tab)
  const checkClockRollover = (): void => {
    const nowMs = Date.now()
    const currentTodayKey = getTodayKey(state.timeZone)

    // Midnight rollover: reload full dataset for the new day
    if (currentTodayKey !== state.todayKey) {
      callbacks.onReloadRequired?.()
      return
    }

    // After 20:30 CET, check once every 10 min if tomorrow's prices have been published
    if (
      !state.hasTomorrowPrices &&
      isAfterTomorrowPublishWindow(new Date(nowMs)) &&
      nowMs - lastTomorrowRetryMs >= TOMORROW_RETRY_THROTTLE_MS
    ) {
      lastTomorrowRetryMs = nowMs
      callbacks.onReloadRequired?.()
      return
    }

    const currentSlotIndex = getCurrentTodaySlotIndex()
    if (currentSlotIndex !== -1 && currentSlotIndex !== lastKnownSlotIndex) {
      lastKnownSlotIndex = currentSlotIndex
      if (state.selectedDateKey === state.todayKey) {
        refreshAll()
        const slot = priceCache.get(state.todayKey)?.pricesByHour[currentSlotIndex]
        if (slot) {
          announce(`Hora actualizada: ${slot.rangeLabel}.`)
        }
      }
    }
  }

  const scheduleNextHourTick = (): void => {
    if (signal.aborted) return
    if (hourTimerId !== null) {
      window.clearTimeout(hourTimerId)
    }

    hourTimerId = window.setTimeout(() => {
      hourTimerId = null
      checkClockRollover()
      scheduleNextHourTick()
    }, getMsUntilNextHour())
  }

  scheduleNextHourTick()

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'visible') {
        if (document.title !== baseDocumentTitle) {
          document.title = baseDocumentTitle
        }
        if (armedReminder && armedReminder.notifyTimestamp <= Date.now()) {
          fireArmedReminder(armedReminder)
        }
        checkClockRollover()
        scheduleNextHourTick()
      }
    },
    { signal },
  )

  // Keep pixel-aligned best-window shading synced after ApexCharts finishes resizing
  let resizeTimerId: number | null = null
  const scheduleBestWindowResync = (): void => {
    chart.removeAnnotation('best-window')
    if (resizeTimerId !== null) {
      window.clearTimeout(resizeTimerId)
    }
    resizeTimerId = window.setTimeout(() => {
      resizeTimerId = null
      if (signal.aborted) return
      window.requestAnimationFrame(() => {
        if (signal.aborted) return
        const activeData = getActiveData()
        if (!activeData) return
        const bestIndices = lastBestWindowIndices.length
          ? lastBestWindowIndices
          : getCurrentBestWindowIndices(activeData)
        syncBestWindowChartAnnotation(chart, activeData, bestIndices, getColors({ darkMode: isDarkModeActive() }))
      })
    }, 260)
  }

  window.addEventListener('resize', scheduleBestWindowResync, { signal })

  let chartResizeObserver: ResizeObserver | null = null
  const chartEl = document.querySelector('#chart')
  if (chartEl && typeof ResizeObserver !== 'undefined') {
    let lastObservedWidth = chartEl.clientWidth
    chartResizeObserver = new ResizeObserver((entries) => {
      const nextWidth = Math.round(entries[0]?.contentRect.width ?? 0)
      if (nextWidth > 0 && nextWidth !== lastObservedWidth) {
        lastObservedWidth = nextWidth
        scheduleBestWindowResync()
      }
    })
    chartResizeObserver.observe(chartEl)
  }

  signal.addEventListener(
    'abort',
    () => {
      if (hourTimerId !== null) {
        window.clearTimeout(hourTimerId)
        hourTimerId = null
      }
      if (resizeTimerId !== null) {
        window.clearTimeout(resizeTimerId)
        resizeTimerId = null
      }
      clearReminderTimer()
      chartResizeObserver?.disconnect()
      chartResizeObserver = null
    },
    { once: true },
  )

  // Keyboard shortcuts: ← / → for prev/next day, H / T for today, 1 / 2 / 3 for best-window duration
  const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
  }

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (isEditableTarget(event.target)) return

      if (event.key === 'ArrowLeft') {
        if (state.selectedDateKey > MIN_DATE_KEY) {
          event.preventDefault()
          void selectDate(addDaysToDateKey(state.selectedDateKey, -1))
        }
        return
      }

      if (event.key === 'ArrowRight') {
        if (state.selectedDateKey < state.maxDateKey) {
          event.preventDefault()
          void selectDate(addDaysToDateKey(state.selectedDateKey, 1))
        }
        return
      }

      const lowerKey = event.key.toLowerCase()
      if (lowerKey === 'h' || lowerKey === 't') {
        if (state.selectedDateKey !== state.todayKey) {
          event.preventDefault()
          void selectDate(state.todayKey)
        }
        return
      }

      if (event.key === '1' || event.key === '2' || event.key === '3') {
        const hours = Number(event.key)
        if (!isWindowDuration(hours) || state.windowDuration === hours) return

        event.preventDefault()
        state.windowDuration = hours
        elements.bestWindowButtons.forEach((item) => {
          item.setAttribute('aria-pressed', String(Number(item.dataset.windowHours) === hours))
        })
        refreshTableAndSummary(true)
        announce(`Mejor tramo consecutivo de ${hours} h actualizado.`)
      }
    },
    { signal },
  )

  // OS color scheme listener (updates chart colors)
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    () => {
      const activeData = getActiveData()
      if (!activeData) return
      const bestIndices = lastBestWindowIndices.length ? lastBestWindowIndices : getCurrentBestWindowIndices(activeData)
      renderChartOnly(
        chart,
        activeData,
        state.selectedDateKey === state.todayKey,
        getColors({ darkMode: isDarkModeActive() }),
        state.timeZone,
        bestIndices,
      )
    },
    { signal },
  )

  // Manual theme switcher listener (updates chart colors)
  window.addEventListener(
    'theme-mode-change',
    () => {
      const activeData = getActiveData()
      if (!activeData) return
      const bestIndices = lastBestWindowIndices.length ? lastBestWindowIndices : getCurrentBestWindowIndices(activeData)
      renderChartOnly(
        chart,
        activeData,
        state.selectedDateKey === state.todayKey,
        getColors({ darkMode: isDarkModeActive() }),
        state.timeZone,
        bestIndices,
      )
    },
    { signal },
  )

  return controller
}

export const setupThemeSwitcher = (buttons: NodeListOf<HTMLButtonElement>): void => {
  const applyMode = (mode: ThemeMode, persist: boolean): void => {
    if (mode === 'auto') {
      delete document.documentElement.dataset.mode
      if (persist) {
        try {
          localStorage.removeItem('theme-mode')
        } catch {
          // Ignore storage restrictions
        }
      }
    } else {
      document.documentElement.dataset.mode = mode
      if (persist) {
        try {
          localStorage.setItem('theme-mode', mode)
        } catch {
          // Ignore storage restrictions
        }
      }
    }

    buttons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeMode === mode))
    })

    if (persist) {
      window.dispatchEvent(new CustomEvent('theme-mode-change', { detail: { mode } }))
    }
  }

  const readStoredThemeMode = (): ThemeMode => {
    try {
      const saved = localStorage.getItem('theme-mode')
      return isThemeMode(saved) ? saved : 'auto'
    } catch {
      return 'auto'
    }
  }

  applyMode(readStoredThemeMode(), false)

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.themeMode
      if (isThemeMode(mode)) {
        applyMode(mode, true)
      }
    })
  })
}
