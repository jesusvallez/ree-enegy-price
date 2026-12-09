import type { ChartData, Colors, ThemeMode, WindowDuration } from '~/@types'
import {
  findBestWindow,
  formatHourRange,
  formatPriceEurKwh,
  getCurrentHour,
  getTariffLabel,
  getTariffPeriod,
  getTimezoneLabel,
  isDarkModeActive,
  isThemeMode,
  isWindowDuration,
} from '~/helpers'

import { generateAnnotations, generateChartConfig, getColors } from './chart-generator'
import { buildPriceTableFragment } from './table-generator'

export interface AppElements {
  readonly table: HTMLTableSectionElement | null
  readonly switchControl: HTMLElement | null
  readonly statusLive: HTMLElement | null
  readonly summaryCurrentPrice: HTMLElement | null
  readonly summaryCurrentMeta: HTMLElement | null
  readonly summaryMinPrice: HTMLElement | null
  readonly summaryMinMeta: HTMLElement | null
  readonly summaryMaxPrice: HTMLElement | null
  readonly summaryMaxMeta: HTMLElement | null
  readonly summaryAvgPrice: HTMLElement | null
  readonly summaryAvgMeta: HTMLElement | null
  readonly bestWindowRange: HTMLElement | null
  readonly bestWindowPrice: HTMLElement | null
  readonly bestWindowButtons: NodeListOf<HTMLButtonElement>
  readonly allHoursToggle: HTMLButtonElement | null
}

export interface AppState {
  isTomorrow: boolean
  windowDuration: WindowDuration
  showAllHours: boolean
}

const getTargetDate = (isTomorrow: boolean): Date => {
  const date = new Date()
  if (isTomorrow) {
    date.setDate(date.getDate() + 1)
  }

  return date
}

export const updateSummaryAndWindow = (
  elements: AppElements,
  activeData: ChartData,
  state: Readonly<AppState>,
): readonly number[] => {
  const prices = activeData.series
  if (!prices.length) return []

  const tz = getTimezoneLabel()
  const targetDate = getTargetDate(state.isTomorrow)
  const currentHour = getCurrentHour()

  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)
  const minHour = prices.indexOf(minPrice)
  const maxHour = prices.indexOf(maxPrice)

  const referenceHour = state.isTomorrow ? 0 : Math.min(currentHour, prices.length - 1)
  const currentPrice = prices[referenceHour] ?? 0
  const currentPeriod = getTariffPeriod(referenceHour, targetDate)

  if (elements.summaryCurrentPrice) {
    elements.summaryCurrentPrice.textContent = formatPriceEurKwh(currentPrice)
  }
  if (elements.summaryCurrentMeta) {
    const label = state.isTomorrow
      ? `Mañana ${formatHourRange(0, 1)} ${tz}`
      : `${formatHourRange(referenceHour, referenceHour + 1)} ${tz}`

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
    elements.summaryMinPrice.textContent = formatPriceEurKwh(minPrice)
  }
  if (elements.summaryMinMeta) {
    elements.summaryMinMeta.textContent = `${formatHourRange(minHour, minHour + 1)} ${tz}`
  }

  if (elements.summaryMaxPrice) {
    elements.summaryMaxPrice.textContent = formatPriceEurKwh(maxPrice)
  }
  if (elements.summaryMaxMeta) {
    elements.summaryMaxMeta.textContent = `${formatHourRange(maxHour, maxHour + 1)} ${tz}`
  }

  if (elements.summaryAvgPrice) {
    elements.summaryAvgPrice.textContent = formatPriceEurKwh(activeData.avgPrice)
  }
  if (elements.summaryAvgMeta) {
    elements.summaryAvgMeta.textContent = state.isTomorrow ? 'Promedio mañana (24 h)' : 'Promedio hoy (24 h)'
  }

  const startFrom = state.isTomorrow ? 0 : currentHour
  const bestWindow = findBestWindow(prices, state.windowDuration, startFrom)

  if (bestWindow) {
    if (elements.bestWindowRange) {
      elements.bestWindowRange.textContent = `${formatHourRange(bestWindow.startHour, bestWindow.endHour)} ${tz}`
    }
    if (elements.bestWindowPrice) {
      elements.bestWindowPrice.textContent = `${formatPriceEurKwh(bestWindow.avgPrice)} media`
    }

    return bestWindow.hours
  }

  return []
}

const renderTableOnly = (
  elements: AppElements,
  activeData: ChartData,
  shouldShowTomorrow: boolean,
  showAllHours: boolean,
  bestWindowHours: readonly number[],
): void => {
  if (elements.allHoursToggle) {
    elements.allHoursToggle.disabled = shouldShowTomorrow
  }

  if (elements.table) {
    const fragment = buildPriceTableFragment(activeData.series, {
      todayPrices: !shouldShowTomorrow,
      showAllHours,
      bestWindowHours,
      targetDate: getTargetDate(shouldShowTomorrow),
    })
    elements.table.replaceChildren(fragment)
  }
}

const renderChartOnly = (
  chart: ApexCharts,
  activeData: ChartData,
  shouldShowTomorrow: boolean,
  colors: Colors,
): void => {
  const config = generateChartConfig({ ...activeData, colors })
  chart.updateOptions(config)
  chart.clearAnnotations()

  const { xAxis, yAxis } = generateAnnotations({ avgPrice: activeData.avgPrice, colors })
  if (!shouldShowTomorrow) {
    chart.addXaxisAnnotation(xAxis)
  }
  chart.addYaxisAnnotation(yAxis)
}

/**
 * Binds all interactive UI events with an AbortController to prevent duplicate listeners on retry
 */
export const bindAppEvents = (
  chart: ApexCharts,
  elements: AppElements,
  todayData: ChartData,
  tomorrowData: ChartData,
  state: AppState,
): AbortController => {
  const controller = new AbortController()
  const { signal } = controller

  const getActiveContext = (): { readonly activeData: ChartData; readonly shouldShowTomorrow: boolean } => {
    const shouldShowTomorrow = state.isTomorrow && tomorrowData.series.length > 0
    return {
      activeData: shouldShowTomorrow ? tomorrowData : todayData,
      shouldShowTomorrow,
    }
  }

  const announce = (message: string): void => {
    if (elements.statusLive) {
      elements.statusLive.textContent = message
    }
  }

  const refreshTableAndSummary = (): void => {
    const { activeData, shouldShowTomorrow } = getActiveContext()
    const bestWindowHours = updateSummaryAndWindow(elements, activeData, {
      ...state,
      isTomorrow: shouldShowTomorrow,
    })
    renderTableOnly(elements, activeData, shouldShowTomorrow, state.showAllHours, bestWindowHours)
  }

  const refreshAll = (): void => {
    const { activeData, shouldShowTomorrow } = getActiveContext()
    const colors = getColors({ darkMode: isDarkModeActive() })
    const bestWindowHours = updateSummaryAndWindow(elements, activeData, {
      ...state,
      isTomorrow: shouldShowTomorrow,
    })
    renderChartOnly(chart, activeData, shouldShowTomorrow, colors)
    renderTableOnly(elements, activeData, shouldShowTomorrow, state.showAllHours, bestWindowHours)
  }

  // Tomorrow switch (updates chart + summary + table)
  const switchInput = elements.switchControl?.querySelector<HTMLInputElement>('input[type="checkbox"]')
  if (switchInput) {
    switchInput.addEventListener(
      'change',
      () => {
        state.isTomorrow = switchInput.checked
        switchInput.setAttribute('aria-checked', String(switchInput.checked))
        refreshAll()
        announce(`Mostrando precios de ${state.isTomorrow ? 'mañana' : 'hoy'}.`)
      },
      { signal },
    )
  }

  // Best consecutive window duration buttons (1h, 2h, 3h) — updates summary + table without redrawing chart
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
        refreshTableAndSummary()
        announce(`Mejor tramo consecutivo de ${hours} h actualizado.`)
      },
      { signal },
    )
  })

  // Toggle all 24h vs remaining hours in table — updates table only (instant, no chart flicker)
  if (elements.allHoursToggle) {
    elements.allHoursToggle.addEventListener(
      'click',
      () => {
        state.showAllHours = !state.showAllHours
        elements.allHoursToggle?.setAttribute('aria-pressed', String(state.showAllHours))
        if (elements.allHoursToggle) {
          elements.allHoursToggle.textContent = state.showAllHours ? 'Ver desde hora actual' : 'Ver las 24 horas'
        }
        refreshTableAndSummary()
      },
      { signal },
    )
  }

  // OS color scheme listener (updates chart colors)
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    () => {
      const { activeData, shouldShowTomorrow } = getActiveContext()
      renderChartOnly(chart, activeData, shouldShowTomorrow, getColors({ darkMode: isDarkModeActive() }))
    },
    { signal },
  )

  // Manual theme switcher listener (updates chart colors)
  window.addEventListener(
    'theme-mode-change',
    () => {
      const { activeData, shouldShowTomorrow } = getActiveContext()
      renderChartOnly(chart, activeData, shouldShowTomorrow, getColors({ darkMode: isDarkModeActive() }))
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
