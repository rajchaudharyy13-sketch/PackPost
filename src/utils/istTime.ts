import type { ISTTimeContext } from '../types/packpost.ts';

const IST_TIMEZONE = 'Asia/Kolkata' as const;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(Math.floor(Math.abs(value))).padStart(2, '0');
}

/**
 * Formats any Date as an exact ISO-8601 timestamp with +05:30 IST offset.
 */
export function formatDateToISTISO(date: Date): string {
  const istMillis = date.getTime() + IST_OFFSET_MS;
  const istDate = new Date(istMillis);
  const year = istDate.getUTCFullYear();
  const month = pad2(istDate.getUTCMonth() + 1);
  const day = pad2(istDate.getUTCDate());
  const hours = pad2(istDate.getUTCHours());
  const minutes = pad2(istDate.getUTCMinutes());
  const seconds = pad2(istDate.getUTCSeconds());
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}+05:30`;
}

export function getISTDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Returns the exact current local IST date, day of week, 12-hour & 24-hour time, and ISO-8601 string.
 */
export function getCurrentISTContext(now: Date = new Date()): ISTTimeContext {
  const dateFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const dayFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'long',
  });

  const time12Formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const time24Formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return {
    currentDate: dateFormatter.format(now),
    currentDayOfWeek: dayFormatter.format(now),
    currentTime12h: time12Formatter.format(now).toUpperCase(),
    currentTime24h: time24Formatter.format(now),
    currentISO: formatDateToISTISO(now),
    timezone: IST_TIMEZONE,
  };
}

/**
 * Ensures recommendedSlotISO is ALWAYS a valid future ISO-8601 timestamp with +05:30 offset
 * strictly after now (at least 1 minute in the future).
 */
export function ensureFutureISTSlot(
  candidateISO: string,
  now: Date = new Date()
): { iso: string; adjusted: boolean } {
  const parsed = new Date(candidateISO);
  const minFutureMs = now.getTime() + 60 * 1000;

  if (!Number.isNaN(parsed.getTime()) && parsed.getTime() >= minFutureMs) {
    return { iso: formatDateToISTISO(parsed), adjusted: false };
  }

  // Snap to next clean 30-minute boundary at least 45 minutes in the future
  const fallbackMs = now.getTime() + 45 * 60 * 1000;
  const halfHourMs = 30 * 60 * 1000;
  const roundedMs = Math.ceil(fallbackMs / halfHourMs) * halfHourMs;
  return { iso: formatDateToISTISO(new Date(roundedMs)), adjusted: true };
}

export function formatFriendlyISTDisplay(isoString: string, now: Date = new Date()): string {
  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return 'Upcoming IST Slot';

  const todayKey = getISTDateKey(now);
  const tomorrowKey = getISTDateKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const targetKey = getISTDateKey(target);

  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(target)
    .toUpperCase();

  if (targetKey === todayKey) return `Today, ${timeStr} IST`;
  if (targetKey === tomorrowKey) return `Tomorrow, ${timeStr} IST`;

  const dayLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(target);

  return `${dayLabel}, ${timeStr} IST`;
}

export interface CountdownParts {
  totalSeconds: number;
  hours: string;
  minutes: string;
  seconds: string;
  isLive: boolean;
  formatted: string;
}

export function getCountdownParts(
  targetISO: string,
  nowMs: number = Date.now()
): CountdownParts {
  const targetMs = new Date(targetISO).getTime();
  if (Number.isNaN(targetMs)) {
    return {
      totalSeconds: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      isLive: true,
      formatted: '00 : 00 : 00',
    };
  }

  const diffSeconds = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSeconds <= 0) {
    return {
      totalSeconds: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
      isLive: true,
      formatted: '00 : 00 : 00',
    };
  }

  const hoursNum = Math.floor(diffSeconds / 3600);
  const minutesNum = Math.floor((diffSeconds % 3600) / 60);
  const secondsNum = diffSeconds % 60;

  const hours = pad2(hoursNum);
  const minutes = pad2(minutesNum);
  const seconds = pad2(secondsNum);

  return {
    totalSeconds: diffSeconds,
    hours,
    minutes,
    seconds,
    isLive: false,
    formatted: `${hours} : ${minutes} : ${seconds}`,
  };
}
