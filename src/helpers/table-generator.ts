import {
  formatHourRange,
  formatPriceEurKwh,
  generateHourlyPriceData,
  getCurrentHour,
  getTariffLabel,
  getTariffPeriod,
} from '~/helpers'

export interface TableOptions {
  readonly todayPrices?: boolean
  readonly showAllHours?: boolean
  readonly bestWindowHours?: readonly number[]
  readonly targetDate?: Date
}

const createBadge = (label: string): HTMLSpanElement => {
  const badge = document.createElement('span')
  badge.className = 'tariff-badge'
  badge.textContent = label

  return badge
}

/**
 * Builds table row elements safely using DOM APIs (no innerHTML interpolation)
 */
export const buildPriceTableFragment = (prices: readonly number[], options: TableOptions = {}): DocumentFragment => {
  const { todayPrices = false, showAllHours = false, bestWindowHours = [], targetDate = new Date() } = options
  const pricesByHour = generateHourlyPriceData(prices)
  const fragment = document.createDocumentFragment()

  const currentHour = getCurrentHour()
  const bestSet = new Set(bestWindowHours)

  pricesByHour.forEach(({ price, hour, isMax, isMin }, index) => {
    if (!showAllHours && hour < currentHour && todayPrices) return

    const tr = document.createElement('tr')
    const nextEntry = pricesByHour[index + 1]
    const diffNextHour = nextEntry ? nextEntry.price - price : 0
    const diffValue = diffNextHour / 1000
    const diffFixed = diffValue.toFixed(3)
    const diffWithSign = diffValue > 0 ? `+${diffFixed}` : diffFixed

    const period = getTariffPeriod(hour, targetDate)
    const periodLabel = getTariffLabel(period)

    const priceInkClass = isMax ? 'text-tariff-punta-ink' : isMin ? 'text-tariff-valle-ink' : 'text-tariff-llano-ink'

    const isCurrent = hour === currentHour && todayPrices
    const isInBestWindow = bestSet.has(hour)

    if (isCurrent) {
      tr.setAttribute('aria-current', 'time')
    }
    if (isInBestWindow) {
      tr.dataset.bestWindow = 'true'
    }

    // Hour cell
    const hourTd = document.createElement('td')
    hourTd.className = 'measure text-ink'
    const hourWrap = document.createElement('span')
    hourWrap.className = 'flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2'
    const hourText = document.createElement('span')
    hourText.className = 'whitespace-nowrap'
    hourText.textContent = formatHourRange(hour, hour + 1)
    hourWrap.append(hourText)
    if (isCurrent) {
      hourWrap.append(createBadge('Ahora'))
    } else if (isInBestWindow) {
      hourWrap.append(createBadge('Mejor tramo'))
    }
    hourTd.append(hourWrap)

    // Period cell
    const periodTd = document.createElement('td')
    periodTd.className = 'whitespace-nowrap'
    const periodWrap = document.createElement('span')
    periodWrap.className = 'inline-flex items-center gap-2 text-ink-2'
    const swatch = document.createElement('span')
    swatch.className = `tariff-swatch tariff-swatch--${period}`
    swatch.setAttribute('aria-hidden', 'true')
    const periodText = document.createElement('span')
    periodText.textContent = periodLabel
    periodWrap.append(swatch, periodText)
    periodTd.append(periodWrap)

    // Price cell
    const priceTd = document.createElement('td')
    priceTd.className = `measure whitespace-nowrap font-medium ${priceInkClass}`
    const priceText = document.createElement('span')
    priceText.textContent = formatPriceEurKwh(price)
    priceTd.append(priceText)

    const levelTag = isMin ? 'Mínima' : isMax ? 'Máxima' : ''
    if (levelTag) {
      const sr = document.createElement('span')
      sr.className = 'sr-only'
      sr.textContent = ` (${levelTag})`
      priceTd.append(sr)
    }

    // Diff cell
    const diffTd = document.createElement('td')
    diffTd.className = 'measure whitespace-nowrap text-right text-muted'
    diffTd.textContent = diffWithSign

    tr.append(hourTd, periodTd, priceTd, diffTd)
    fragment.append(tr)
  })

  return fragment
}
