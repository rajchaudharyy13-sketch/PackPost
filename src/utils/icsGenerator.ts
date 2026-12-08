import type { UploadTiming } from '../types/packpost.ts';

function pad2(value: number): string {
  return String(Math.floor(Math.abs(value))).padStart(2, '0');
}

export function formatUTCForICS(date: Date): string {
  return (
    date.getUTCFullYear().toString() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    'T' +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeICSValue(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function resolveEventWindow(
  timing: UploadTiming,
  meta: { platformLabel: string; topic?: string }
): {
  safeStart: Date;
  endDate: Date;
  summary: string;
  description: string;
} {
  const startDate = new Date(timing.recommendedSlotISO);
  const safeStart = Number.isNaN(startDate.getTime())
    ? new Date(Date.now() + 30 * 60 * 1000)
    : startDate;
  const endDate = new Date(safeStart.getTime() + 15 * 60 * 1000);

  const titleTopic = meta.topic?.trim() ? ` — ${meta.topic.trim().slice(0, 60)}` : '';
  const summary = `PackPost Upload: ${meta.platformLabel}${titleTopic}`;
  const description = [
    `Best Upload Slot: ${timing.displayTimeIST}`,
    `Why: ${timing.reason}`,
    `Backup Slot: ${timing.backupSlotIST}`,
  ].join('\n');

  return { safeStart, endDate, summary, description };
}

/**
 * Generates a strictly RFC-5545 valid .ics calendar event at recommendedSlotISO
 * (15-minute event duration, UTC YYYYMMDDTHHMMSSZ timestamps, CRLF line endings)
 * with 5-minute warning and on-time VALARM triggers.
 */
export function buildUploadReminderICS(
  timing: UploadTiming,
  meta: { platformLabel: string; topic?: string }
): string {
  const { safeStart, endDate, summary, description } = resolveEventWindow(timing, meta);
  const nowStamp = formatUTCForICS(new Date());
  const uid = `packpost-${safeStart.getTime()}@packpost.app`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PackPost//UploadTimer//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatUTCForICS(safeStart)}`,
    `DTEND:${formatUTCForICS(endDate)}`,
    `SUMMARY:${escapeICSValue(summary)}`,
    `DESCRIPTION:${escapeICSValue(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT5M',
    'ACTION:DISPLAY',
    'DESCRIPTION:PackPost upload window opens in 5 minutes',
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:UPLOAD NOW — Your PackPost window is live!',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/**
 * Builds a 1-tap Google Calendar template URL that works reliably on every Android & iOS device
 * without requiring file downloads.
 */
export function buildGoogleCalendarUrl(
  timing: UploadTiming,
  meta: { platformLabel: string; topic?: string }
): string {
  const { safeStart, endDate, summary, description } = resolveEventWindow(timing, meta);
  const dates = `${formatUTCForICS(safeStart)}/${formatUTCForICS(endDate)}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: summary,
    dates,
    details: description,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Triggers a reliable .ics calendar download using Blob + URL.createObjectURL,
 * falling back cleanly to a data:text/calendar URI if Blob downloads are blocked.
 */
export function downloadUploadReminderICS(
  timing: UploadTiming,
  meta: { platformLabel: string; topic?: string }
): boolean {
  const icsContent = buildUploadReminderICS(timing, meta);
  const fileName = 'packpost-upload-reminder.ics';

  try {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore revoke errors
        }
      }, 1500);
      return true;
    }
  } catch {
    // Fall through to data URI fallback
  }

  try {
    const dataUri = `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = fileName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}
