import { formatPriceEurKwh } from '~/helpers'

const STORAGE_KEY = 'energy-window-reminder'
const ONE_HOUR_MS = 3_600_000
export const REMINDER_LEAD_MS = 5 * 60 * 1_000

export interface WindowReminderTarget {
  readonly dateKey: string
  readonly startTimestamp: number
  readonly endTimestamp: number
  readonly notifyTimestamp: number
  readonly rangeLabel: string
  readonly startTimeLabel: string
  readonly notifyTimeLabel: string
  readonly isEarlyLead: boolean
  readonly avgPrice: number
  readonly durationHours: number
  readonly tzLabel: string
}

const formatTimeInTimeZone = (ms: number, timeZone: string): string => {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(ms))
  } catch {
    const d = new Date(ms)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
}

const formatIcsUtcDate = (ms: number): string => {
  const date = new Date(ms)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  const hh = String(date.getUTCHours()).padStart(2, '0')
  const mm = String(date.getUTCMinutes()).padStart(2, '0')
  const ss = String(date.getUTCSeconds()).padStart(2, '0')

  return `${y}${m}${d}T${hh}${mm}${ss}Z`
}

const escapeIcsText = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/**
 * Generates an RFC 5545 .ics calendar event for the selected best window
 */
export const buildReminderIcs = (target: WindowReminderTarget): string => {
  const nowStamp = formatIcsUtcDate(Date.now())
  const startStamp = formatIcsUtcDate(target.startTimestamp)
  const endStamp = formatIcsUtcDate(target.endTimestamp)
  const uid = `pvpc-${target.dateKey}-${target.startTimestamp}@energia.jesusvallez.com`
  const summary = escapeIcsText(`Tramo barato luz (${target.rangeLabel} ${target.tzLabel})`)
  const description = escapeIcsText(
    `Mejor tramo consecutivo de ${target.durationHours} h (${formatPriceEurKwh(target.avgPrice)} media). Datos PVPC en https://energia.jesusvallez.com`,
  )

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PVPC Espana//energia.jesusvallez.com//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT5M',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}

/**
 * Triggers browser download of a .ics calendar reminder file
 */
export const downloadReminderIcs = (target: WindowReminderTarget): void => {
  const icsContent = buildReminderIcs(target)
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = `tramo-barato-${target.dateKey}-${target.startTimeLabel.replace(':', '')}.ics`
  document.body.append(link)
  link.click()
  link.remove()

  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

const isStoredReminder = (value: unknown): value is WindowReminderTarget => {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>

  return (
    typeof record.dateKey === 'string' &&
    typeof record.startTimestamp === 'number' &&
    typeof record.endTimestamp === 'number' &&
    typeof record.notifyTimestamp === 'number' &&
    typeof record.rangeLabel === 'string' &&
    typeof record.startTimeLabel === 'string' &&
    typeof record.notifyTimeLabel === 'string' &&
    typeof record.isEarlyLead === 'boolean' &&
    typeof record.avgPrice === 'number' &&
    typeof record.durationHours === 'number' &&
    typeof record.tzLabel === 'string'
  )
}

export const readStoredReminder = (): WindowReminderTarget | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isStoredReminder(parsed)) return null

    // Discard expired reminders
    if (parsed.notifyTimestamp <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }

    return parsed
  } catch {
    return null
  }
}

export const saveStoredReminder = (target: WindowReminderTarget | null): void => {
  try {
    if (!target) {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(target))
    }
  } catch {
    // Ignore storage restrictions
  }
}

export const isSameReminder = (a: WindowReminderTarget | null, b: WindowReminderTarget | null): boolean =>
  Boolean(a && b && a.startTimestamp === b.startTimestamp && a.endTimestamp === b.endTimestamp)

export const createReminderTarget = ({
  dateKey,
  startTimestamp,
  endSlotTimestamp,
  rangeLabel,
  startHour,
  avgPrice,
  durationHours,
  tzLabel,
  timeZone,
}: {
  readonly dateKey: string
  readonly startTimestamp: number
  readonly endSlotTimestamp: number
  readonly rangeLabel: string
  readonly startHour: number
  readonly avgPrice: number
  readonly durationHours: number
  readonly tzLabel: string
  readonly timeZone: string
}): WindowReminderTarget => {
  const earlyTimestamp = startTimestamp - REMINDER_LEAD_MS
  const isEarlyLead = earlyTimestamp > Date.now()
  const notifyTimestamp = isEarlyLead ? earlyTimestamp : startTimestamp
  const startTimeLabel = `${String(startHour).padStart(2, '0')}:00`
  const notifyTimeLabel = isEarlyLead ? formatTimeInTimeZone(notifyTimestamp, timeZone) : startTimeLabel

  return {
    dateKey,
    startTimestamp,
    endTimestamp: endSlotTimestamp + ONE_HOUR_MS,
    notifyTimestamp,
    rangeLabel,
    startTimeLabel,
    notifyTimeLabel,
    isEarlyLead,
    avgPrice,
    durationHours,
    tzLabel,
  }
}

export const isNotificationSupported = (): boolean => typeof window !== 'undefined' && 'Notification' in window

/**
 * Plays a gentle two-tone chime via Web Audio API as an audible fallback
 * in case OS notifications are muted or suppressed (e.g. macOS Focus mode)
 */
export const playReminderChime = (): void => {
  try {
    const AudioCtx = window.AudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    const now = ctx.currentTime
    const notes = [880, 1174.66] // A5 -> D6 soft chime

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = now + idx * 0.14

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, start)

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(start)
      osc.stop(start + 0.34)
    })

    window.setTimeout(() => {
      void ctx.close()
    }, 800)
  } catch {
    // Ignore autoplay or AudioContext restrictions
  }
}

export const triggerBrowserReminderNotification = (target: WindowReminderTarget): boolean => {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return false

  const title = target.isEarlyLead
    ? `En 5 min empieza tu tramo barato (${target.rangeLabel})`
    : `Empieza tu tramo barato (${target.rangeLabel})`

  try {
    new Notification(title, {
      body: `Media de ${formatPriceEurKwh(target.avgPrice)} (${target.durationHours} h). Buen momento para consumir.`,
      icon: '/favicon.svg',
      tag: `pvpc-reminder-${target.startTimestamp}`,
    })
    return true
  } catch {
    return false
  }
}
