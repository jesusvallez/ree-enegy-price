import type { FetchResult, HourlyPrice, Included, REE, Value } from '~/@types'
import { DEFAULT_TIME_ZONE, extractPricesForDate, generateURL, generateURLForRange } from '~/helpers'

const REQUEST_TIMEOUT_MS = 10_000

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isREEValue = (value: unknown): value is Value =>
  isRecord(value) && typeof value.value === 'number' && typeof value.datetime === 'string'

const isREEIncluded = (value: unknown): value is Included =>
  isRecord(value) &&
  typeof value.type === 'string' &&
  isRecord(value.attributes) &&
  Array.isArray(value.attributes.values) &&
  value.attributes.values.every(isREEValue)

/**
 * Runtime type guard validating that an unknown JSON payload matches the REE API schema
 */
export const isREEResponse = (data: unknown): data is REE =>
  isRecord(data) && Array.isArray(data.included) && data.included.every(isREEIncluded)

const fetchREEFromURL = async (url: string, signal?: AbortSignal): Promise<FetchResult<REE>> => {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(new Error('Request timed out')), REQUEST_TIMEOUT_MS)

  const onExternalAbort = (): void => controller.abort(signal?.reason)
  signal?.addEventListener('abort', onExternalAbort, { once: true })

  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      return { ok: false, error: new Error(`REE API responded with HTTP ${response.status}`) }
    }

    const payload: unknown = await response.json()
    if (!isREEResponse(payload)) {
      return { ok: false, error: new Error('Unexpected REE API response shape') }
    }

    return { ok: true, data: payload }
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error('Unknown error fetching REE prices')
    return { ok: false, error: err }
  } finally {
    window.clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

/**
 * Fetches today and tomorrow's PVPC electricity prices from REE
 */
export const fetchREEPrices = (signal?: AbortSignal, timeZone = DEFAULT_TIME_ZONE): Promise<FetchResult<REE>> =>
  fetchREEFromURL(generateURL(timeZone), signal)

/**
 * Fetches hourly PVPC prices for a single historical or future YYYY-MM-DD key
 */
export const fetchREEPricesForDate = async (
  dateKey: string,
  signal?: AbortSignal,
  timeZone = DEFAULT_TIME_ZONE,
): Promise<FetchResult<readonly HourlyPrice[]>> => {
  const result = await fetchREEFromURL(generateURLForRange(dateKey, dateKey, timeZone), signal)
  if (!result.ok) return result

  return {
    ok: true,
    data: extractPricesForDate(dateKey, result.data, timeZone),
  }
}
