export type TariffPeriod = 'valle' | 'llano' | 'punta'

export type ThemeMode = 'auto' | 'light' | 'dark'

export type GeoZone = 'peninsula' | 'baleares' | 'canarias' | 'ceuta-melilla'

export interface GeoZoneConfig {
  readonly id: GeoZone
  readonly label: string
  readonly timeZone: 'Europe/Madrid' | 'Atlantic/Canary'
}

export type WindowDuration = 1 | 2 | 3

export interface REE {
  readonly included: readonly Included[]
}

export interface Included {
  readonly type: string
  readonly id: string
  readonly groupId: unknown
  readonly attributes: Attributes
}

export interface Attributes {
  readonly title: string
  readonly description: unknown
  readonly color: string
  readonly icon: unknown
  readonly type: unknown
  readonly magnitude: string
  readonly composite: boolean
  readonly 'last-update': string
  readonly values: readonly Value[]
}

export interface Value {
  readonly value: number
  readonly percentage: number
  readonly datetime: string
}

export interface HourlyPrice {
  readonly price: number
  readonly datetime: string
  readonly timestamp: number
  readonly hour: number
  readonly label: string
  readonly rangeLabel: string
  readonly occurrence?: 1 | 2
}

export interface PriceByHour extends HourlyPrice {
  readonly isMax: boolean
  readonly isMin: boolean
}

export type AdviceLevel = 'good' | 'moderate' | 'high'

export interface PriceAdvice {
  readonly level: AdviceLevel
  readonly badge: string
  readonly headline: string
  readonly detail: string
}

export interface BestWindow {
  readonly startIndex: number
  readonly endIndex: number
  readonly startHour: number
  readonly endHour: number
  readonly rangeLabel: string
  readonly avgPrice: number
  readonly indices: readonly number[]
}

export interface SocialMedia {
  readonly github: string
  readonly linkedin: string
  readonly cv: string
}

export interface ChartData {
  readonly pricesByHour: readonly PriceByHour[]
  readonly series: readonly number[]
  readonly categories: readonly string[]
  readonly min: number
  readonly max: number
  readonly avgPrice: number
  readonly tick: number
}

export interface Colors {
  readonly maxColor: string
  readonly medColor: string
  readonly minColor: string
  readonly textColor: string
  readonly mutedColor: string
  readonly gridColor: string
  readonly annotationsColor: string
  readonly currentHourBgColor: string
  readonly bestWindowBgColor: string
  readonly darkMode: boolean
}

export type FetchResult<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: Error }
