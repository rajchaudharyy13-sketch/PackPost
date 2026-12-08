import type { UploadTiming } from '../types/packpost.ts';
import {
  formatDateToISTISO,
  formatFriendlyISTDisplay,
  getISTDateKey,
} from './istTime.ts';

export interface RawUploadTimingInput {
  uploadNowScore?: unknown;
  uploadNowVerdict?: unknown;
  recommendedSlotISO?: unknown;
  displayTimeIST?: unknown;
  reason?: unknown;
  timingReason?: unknown;
  backupSlotIST?: unknown;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MIN_FUTURE_LEAD_MS = 5 * 60 * 1000;

/**
 * Standard Indian creator peak slots in IST (Asia/Kolkata, +05:30).
 */
const IST_PEAK_SLOTS_HHMM: readonly string[] = [
  '08:30:00',
  '13:00:00',
  '17:30:00',
  '19:30:00',
  '21:00:00',
] as const;

/**
 * Returns fractional IST hour (0.0 to 23.98) for a given epoch timestamp.
 */
export function getISTDecimalHour(nowMs: number): number {
  const istDate = new Date(nowMs + IST_OFFSET_MS);
  return istDate.getUTCHours() + istDate.getUTCMinutes() / 60;
}

/**
 * Computes a realistic fallback Upload Now Score (1–10) from the current IST hour:
 * - Peak hours 18:00–21:30 IST => 8 or 9
 * - Midday 12:00–14:00 IST => 7
 * - Late night 01:00–06:00 IST => 3
 * - Otherwise => 6
 */
export function computeFallbackISTScore(nowMs: number): number {
  const hour = getISTDecimalHour(nowMs);
  if (hour >= 19 && hour <= 21) return 9;
  if (hour >= 18 && hour <= 21.5) return 8;
  if (hour >= 12 && hour <= 14) return 7;
  if (hour >= 1 && hour <= 6) return 3;
  return 6;
}

/**
 * Finds the next strictly future upcoming IST peak slot (> currentNowMs + 5 minutes).
 * Examples: Today 1:00 PM IST, Today 5:30 PM IST, Today 7:30 PM IST, or Tomorrow 8:30 AM IST.
 */
export function getNextUpcomingISTSlotISO(currentNowMs: number = Date.now()): string {
  const nowDate = new Date(currentNowMs);
  const minTargetMs = currentNowMs + MIN_FUTURE_LEAD_MS;
  const todayISTKey = getISTDateKey(nowDate);

  for (const hhmmss of IST_PEAK_SLOTS_HHMM) {
    const candidateISO = `${todayISTKey}T${hhmmss}+05:30`;
    const candidateMs = new Date(candidateISO).getTime();
    if (!Number.isNaN(candidateMs) && candidateMs > minTargetMs) {
      return candidateISO;
    }
  }

  // All of today's peak windows have passed (or are < 5 mins away) -> tomorrow 8:30 AM IST
  const tomorrowISTKey = getISTDateKey(new Date(currentNowMs + 24 * 60 * 60 * 1000));
  return `${tomorrowISTKey}T08:30:00+05:30`;
}

/**
 * Computes the next sensible backup slot strictly after the chosen primary slot.
 */
function getBackupSlotDisplayIST(primaryISO: string, nowDate: Date): string {
  const primaryMs = new Date(primaryISO).getTime();
  if (Number.isNaN(primaryMs)) {
    return 'Tomorrow, 8:30 AM IST';
  }
  const nextSlotAfterPrimary = getNextUpcomingISTSlotISO(primaryMs + 60 * 1000);
  return formatFriendlyISTDisplay(nextSlotAfterPrimary, nowDate);
}

/**
 * Bulletproof normalizer that runs immediately after Gemini responds so the UI
 * NEVER receives NaN scores, invalid timestamps, or past/expired countdown slots.
 */
export function normalizeUploadTiming(
  rawTiming: RawUploadTimingInput | null | undefined,
  currentNowMs: number = Date.now()
): UploadTiming {
  const safeNowMs = Number.isFinite(currentNowMs) ? currentNowMs : Date.now();
  const nowDate = new Date(safeNowMs);
  const raw = rawTiming ?? {};

  // 1. Safe uploadNowScore clamped 1..10, with realistic IST-hour fallback when missing/NaN
  let uploadNowScore: number;
  const rawScoreValue = raw.uploadNowScore;
  const parsedScore =
    rawScoreValue === null || rawScoreValue === undefined || String(rawScoreValue).trim() === ''
      ? Number.NaN
      : Number(rawScoreValue);

  if (Number.isFinite(parsedScore) && parsedScore > 0) {
    uploadNowScore = Math.max(1, Math.min(10, Math.round(parsedScore)));
  } else {
    uploadNowScore = computeFallbackISTScore(safeNowMs);
  }

  // 2. Safe recommendedSlotISO strictly > currentNowMs + 5 minutes
  const rawISO = typeof raw.recommendedSlotISO === 'string' ? raw.recommendedSlotISO.trim() : '';
  const parsedTargetMs = rawISO ? new Date(rawISO).getTime() : Number.NaN;
  const isValidFutureSlot =
    !Number.isNaN(parsedTargetMs) && parsedTargetMs > safeNowMs + MIN_FUTURE_LEAD_MS;

  const recommendedSlotISO = isValidFutureSlot
    ? formatDateToISTISO(new Date(parsedTargetMs))
    : getNextUpcomingISTSlotISO(safeNowMs);

  const rawDisplay = typeof raw.displayTimeIST === 'string' ? raw.displayTimeIST.trim() : '';
  const displayTimeIST =
    isValidFutureSlot && rawDisplay.length > 0
      ? rawDisplay
      : formatFriendlyISTDisplay(recommendedSlotISO, nowDate);

  // 3. Clean text fallbacks
  const rawVerdict =
    typeof raw.uploadNowVerdict === 'string' ? raw.uploadNowVerdict.trim() : '';
  const uploadNowVerdict =
    rawVerdict.length > 0
      ? rawVerdict
      : uploadNowScore >= 8
        ? 'Peak IST window chal raha hai — abhi upload ready rakho.'
        : uploadNowScore >= 6
          ? 'Decent window hai, par agla peak slot zyada reach dega.'
          : 'Abhi low-traffic hours hain — agle IST peak slot ka wait karo.';

  const rawReason =
    typeof raw.reason === 'string' && raw.reason.trim().length > 0
      ? raw.reason.trim()
      : typeof raw.timingReason === 'string' && raw.timingReason.trim().length > 0
        ? raw.timingReason.trim()
        : '';
  const reason =
    rawReason.length > 0
      ? rawReason
      : 'Matches peak Indian mobile scrolling hours in IST (Asia/Kolkata).';

  const rawBackup = typeof raw.backupSlotIST === 'string' ? raw.backupSlotIST.trim() : '';
  const backupSlotIST =
    rawBackup.length > 0 && rawBackup !== displayTimeIST
      ? rawBackup
      : getBackupSlotDisplayIST(recommendedSlotISO, nowDate);

  return {
    uploadNowScore,
    uploadNowVerdict,
    recommendedSlotISO,
    displayTimeIST,
    reason,
    backupSlotIST,
  };
}
