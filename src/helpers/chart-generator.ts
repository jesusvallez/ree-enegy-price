import type { ApexOptions } from 'apexcharts'

import type { ChartData, Colors, HourlyPrice } from '~/@types'
import { adjustMinMax, generateHourlyPriceData, getCurrentHour, getTickAmount } from '~/helpers'

export const generateChartData = (slots: readonly HourlyPrice[]): ChartData => {
  if (!slots.length) {
    return {
      pricesByHour: [],
      series: [],
      categories: [],
      min: 0,
      max: 100,
      avgPrice: 0,
      tick: 5,
    }
  }

  const pricesByHour = generateHourlyPriceData(slots)
  const series = pricesByHour.map(({ price }) => price)
  const categories = pricesByHour.map(({ label }) => label)

  const maxPrice = Math.max(...series)
  const minPrice = Math.min(...series)
  const avgPrice = series.reduce((acc, price) => acc + price, 0) / series.length

  const { min, max } = adjustMinMax(minPrice, maxPrice)
  const tick = getTickAmount(min, max)

  return {
    pricesByHour,
    series,
    categories,
    min,
    max,
    avgPrice,
    tick,
  }
}

export const getColors = ({ darkMode }: { readonly darkMode: boolean }): Colors => ({
  maxColor: 'var(--color-tariff-punta)',
  medColor: 'var(--color-tariff-llano)',
  minColor: 'var(--color-tariff-valle)',
  textColor: 'var(--color-ink)',
  mutedColor: 'var(--color-muted)',
  gridColor: 'var(--color-chart-grid)',
  annotationsColor: 'var(--color-chart-annotation)',
  currentHourBgColor: 'var(--color-chart-current-bg)',
  bestWindowBgColor: 'var(--color-chart-best-bg)',
  darkMode,
})

export const generateChartConfig = ({
  pricesByHour,
  categories,
  max,
  min,
  series,
  tick,
  colors,
}: ChartData & { readonly colors: Colors }): ApexOptions => {
  const { gridColor, maxColor, medColor, minColor, mutedColor, darkMode } = colors
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return {
    series: [
      {
        name: 'PVPC',
        type: 'column',
        data: [...series],
      },
    ],
    chart: {
      type: 'bar',
      height: 320,
      parentHeightOffset: 0,
      background: 'transparent',
      toolbar: {
        show: false,
      },
      animations: {
        enabled: !prefersReducedMotion,
        speed: 260,
      },
    },
    plotOptions: {
      bar: {
        borderRadius: 0,
        columnWidth: '72%',
      },
    },
    dataLabels: {
      enabled: false,
    },
    colors: [
      ({ dataPointIndex }: { dataPointIndex: number }): string => {
        const point = pricesByHour[dataPointIndex]
        if (!point) return medColor
        if (point.isMax) return maxColor
        if (point.isMin) return minColor

        return medColor
      },
    ],
    stroke: {
      width: 0,
    },
    xaxis: {
      axisTicks: {
        show: true,
        color: gridColor,
      },
      axisBorder: {
        show: true,
        color: gridColor,
      },
      labels: {
        style: {
          colors: mutedColor,
          fontSize: '12px',
          fontFamily: 'var(--font-outlier)',
          fontWeight: 400,
        },
      },
      categories: [...categories],
    },
    yaxis: {
      max,
      min,
      tickAmount: Math.min(tick, 6),
      labels: {
        style: {
          colors: mutedColor,
          fontSize: '12px',
          fontFamily: 'var(--font-outlier)',
          fontWeight: 400,
        },
        formatter: (val: number): string => `${(val / 1000).toFixed(3)} €`,
      },
    },
    grid: {
      show: true,
      borderColor: gridColor,
      strokeDashArray: 0,
      padding: {
        top: 4,
        right: 8,
        bottom: 0,
        left: 4,
      },
      xaxis: {
        lines: {
          show: false,
        },
      },
      yaxis: {
        lines: {
          show: true,
        },
      },
    },
    fill: {
      opacity: 1,
    },
    tooltip: {
      theme: darkMode ? 'dark' : 'light',
      y: {
        formatter: (val: number): string => `${(val / 1000).toFixed(3)} €/kWh`,
      },
    },
    responsive: [
      {
        breakpoint: 768,
        options: {
          chart: {
            height: 250,
            parentHeightOffset: 0,
          },
          grid: {
            padding: {
              top: 4,
              right: 4,
              bottom: -8,
              left: 0,
            },
          },
          yaxis: {
            show: true,
            max,
            min,
            tickAmount: Math.min(tick, 5),
            labels: {
              offsetX: -6,
              style: {
                colors: mutedColor,
                fontSize: '11px',
                fontFamily: 'var(--font-outlier)',
                fontWeight: 400,
              },
              formatter: (val: number): string => `${(val / 1000).toFixed(3)}`,
            },
          },
          xaxis: {
            labels: {
              rotate: -45,
              rotateAlways: true,
              hideOverlappingLabels: false,
              maxHeight: 34,
              offsetY: -2,
              style: {
                colors: mutedColor,
                fontSize: '10px',
                fontFamily: 'var(--font-outlier)',
                fontWeight: 400,
              },
            },
          },
        },
      },
    ],
  }
}

type ChartXAxisAnnotation = NonNullable<NonNullable<ApexOptions['annotations']>['xaxis']>[number]
type ChartYAxisAnnotation = NonNullable<NonNullable<ApexOptions['annotations']>['yaxis']>[number]

export interface ChartAnnotations {
  readonly xAxis: ChartXAxisAnnotation
  readonly yAxis: ChartYAxisAnnotation
}

export const generateAnnotations = ({
  colors,
  avgPrice,
  currentSlotLabel,
}: {
  readonly colors: Colors
  readonly avgPrice: ChartData['avgPrice']
  readonly currentSlotLabel?: string
}): ChartAnnotations => {
  const { annotationsColor, currentHourBgColor, textColor } = colors

  const xAxis: ChartXAxisAnnotation = {
    id: 'current-hour',
    x: currentSlotLabel ?? `${String(getCurrentHour()).padStart(2, '0')}h`,
    borderColor: annotationsColor,
    strokeDashArray: 0,
    label: {
      text: 'Ahora',
      borderColor: annotationsColor,
      style: {
        color: textColor,
        background: currentHourBgColor,
        fontFamily: 'var(--font-body)',
        fontSize: '12px',
        fontWeight: 500,
      },
    },
  }

  const yAxis: ChartYAxisAnnotation = {
    id: 'avg-price',
    y: avgPrice,
    borderColor: annotationsColor,
    strokeDashArray: 4,
  }

  return { xAxis, yAxis }
}

export const getChartGridWidth = (chart: ApexCharts): number | null => {
  const layout = (chart as unknown as { readonly w?: { readonly layout?: { readonly gridWidth?: number } } }).w?.layout
  const width = layout?.gridWidth

  return typeof width === 'number' && width > 0 ? width : null
}

export const generateBestWindowAnnotation = ({
  slots,
  bestWindowIndices,
  colors,
  gridWidth,
}: {
  readonly slots: readonly HourlyPrice[]
  readonly bestWindowIndices: readonly number[]
  readonly colors: Colors
  readonly gridWidth?: number | null
}): ChartXAxisAnnotation | null => {
  if (!bestWindowIndices.length || !slots.length) return null

  const firstIndex = bestWindowIndices[0]
  const lastIndex = bestWindowIndices[bestWindowIndices.length - 1]
  if (firstIndex === undefined || lastIndex === undefined) return null

  const startSlot = slots[firstIndex]
  const endSlot = slots[lastIndex]
  if (!startSlot || !endSlot) return null

  let x: string
  let x2: string | undefined

  if (typeof gridWidth === 'number' && gridWidth > 0) {
    const slotWidth = gridWidth / slots.length
    x = `${(firstIndex * slotWidth).toFixed(2)}px`
    x2 = `${((lastIndex + 1) * slotWidth).toFixed(2)}px`
  } else {
    x = startSlot.label
    x2 = startSlot.label !== endSlot.label ? endSlot.label : undefined
  }

  return {
    id: 'best-window',
    x,
    ...(x2 ? { x2 } : {}),
    borderColor: colors.minColor,
    fillColor: colors.bestWindowBgColor,
    opacity: 1,
    strokeDashArray: 0,
  }
}
