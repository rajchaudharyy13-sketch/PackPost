import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
} from 'lucide-react';
import type { UploadTiming } from '../types/packpost';
import { computeFallbackISTScore } from '../utils/istTimerHelper';
import {
  buildGoogleCalendarUrl,
  downloadUploadReminderICS,
} from '../utils/icsGenerator';

interface UploadTimerCardProps {
  timing: UploadTiming;
  platformLabel: string;
  topic?: string;
  onNotify: (message: string, tone?: 'lime' | 'violet') => void;
}

const MAX_SAFE_TIMEOUT_MS = 2_147_483_647;

function formatHHMMSS(diffMs: number): { formatted: string; isLive: boolean } {
  const safeMs = Number.isFinite(diffMs) ? Math.max(0, diffMs) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  if (totalSeconds <= 0) {
    return { formatted: '00 : 00 : 00', isLive: true };
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    formatted: `${String(hours).padStart(2, '0')} : ${String(minutes).padStart(2, '0')} : ${String(seconds).padStart(2, '0')}`,
    isLive: false,
  };
}

function getSafeNotificationAPI(): typeof Notification | null {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && window.Notification) {
      return window.Notification;
    }
  } catch {
    // Accessing window.Notification can throw SecurityError in restricted iframes
  }
  return null;
}

function playGentleChime(sharedCtxRef: { current: AudioContext | null }): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx =
      sharedCtxRef.current && sharedCtxRef.current.state !== 'closed'
        ? sharedCtxRef.current
        : new AudioCtx();
    sharedCtxRef.current = ctx;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  } catch {
    // Ignore autoplay restriction if tab audio is muted or unavailable
  }
}

export function UploadTimerCard({
  timing,
  platformLabel,
  topic,
  onNotify,
}: UploadTimerCardProps) {
  const targetMs = useMemo(() => {
    const parsed = new Date(timing.recommendedSlotISO).getTime();
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }, [timing.recommendedSlotISO]);

  const [diffMs, setDiffMs] = useState<number>(() => Math.max(0, targetMs - Date.now()));
  const [alertArmed, setAlertArmed] = useState(false);
  const [alertHint, setAlertHint] = useState<string | null>(null);
  const firedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Reset alert & countdown cleanly whenever a new pack or timing slot is generated
  useEffect(() => {
    setAlertArmed(false);
    setAlertHint(null);
    firedRef.current = false;
    setDiffMs(Math.max(0, targetMs - Date.now()));

    const intervalId = window.setInterval(() => {
      const nextDiff = Math.max(0, targetMs - Date.now());
      setDiffMs(nextDiff);
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [targetMs]);

  const countdown = formatHHMMSS(diffMs);

  const fireWindowLiveAlert = useCallback(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    setAlertArmed(false);
    setAlertHint(null);
    playGentleChime(audioCtxRef);

    const NotificationAPI = getSafeNotificationAPI();
    if (NotificationAPI) {
      try {
        if (NotificationAPI.permission === 'granted') {
          new NotificationAPI('PackPost — UPLOAD NOW!', {
            body: `Your ${platformLabel} window is live (${timing.displayTimeIST}).`,
          });
        }
      } catch {
        // Ignore Notification constructor errors inside sandboxed iframes
      }
    }

    onNotify('UPLOAD NOW — Window Live!', 'lime');
  }, [onNotify, platformLabel, timing.displayTimeIST]);

  // Dedicated in-app timeout + backup countdown trigger so alert fires cleanly at targetMs
  useEffect(() => {
    if (!alertArmed || firedRef.current) return;

    const remainingMs = Math.max(0, targetMs - Date.now());
    if (remainingMs === 0) {
      fireWindowLiveAlert();
      return;
    }

    const delayMs = Math.min(remainingMs, MAX_SAFE_TIMEOUT_MS);
    const timeoutId = window.setTimeout(() => {
      if (Date.now() >= targetMs) {
        fireWindowLiveAlert();
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [alertArmed, targetMs, fireWindowLiveAlert]);

  // Also fire immediately if live tick reaches 0 while armed
  useEffect(() => {
    if (alertArmed && countdown.isLive && !firedRef.current) {
      fireWindowLiveAlert();
    }
  }, [alertArmed, countdown.isLive, fireWindowLiveAlert]);

  const handleBrowserAlert = async () => {
    if (countdown.isLive) {
      playGentleChime(audioCtxRef);
      onNotify('UPLOAD NOW — Window Live!', 'lime');
      return;
    }

    if (alertArmed) {
      setAlertArmed(false);
      setAlertHint(null);
      onNotify('Browser alert turned off', 'violet');
      return;
    }

    // Pre-warm Web Audio context inside user gesture so chime works reliably at targetMs
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx && !audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
    } catch {
      // Ignore audio init errors
    }

    // Always arm in-app alert + chime first so it works even inside iframes
    firedRef.current = false;
    setAlertArmed(true);

    const fallbackHint =
      'In-app alert active — use Phone Reminder below if tab will be closed';

    const NotificationAPI = getSafeNotificationAPI();
    if (!NotificationAPI) {
      setAlertHint(fallbackHint);
      onNotify(`In-app alert armed for ${timing.displayTimeIST}`, 'lime');
      return;
    }

    try {
      const currentPermission = NotificationAPI.permission;
      if (currentPermission === 'granted') {
        setAlertHint(null);
        onNotify(`Browser alert armed for ${timing.displayTimeIST}`, 'lime');
        return;
      }

      if (currentPermission === 'denied') {
        setAlertHint(fallbackHint);
        onNotify('In-app alert armed — browser notifications blocked', 'violet');
        return;
      }

      const permission = await NotificationAPI.requestPermission();
      if (permission === 'granted') {
        setAlertHint(null);
        onNotify(`Browser alert armed for ${timing.displayTimeIST}`, 'lime');
      } else {
        setAlertHint(fallbackHint);
        onNotify('In-app alert active for your upload window', 'violet');
      }
    } catch {
      setAlertHint(fallbackHint);
      onNotify('In-app alert active for your upload window', 'violet');
    }
  };

  const handleDownloadICS = () => {
    const ok = downloadUploadReminderICS(timing, { platformLabel, topic });
    if (ok) {
      onNotify('Phone reminder (.ics) downloaded!', 'lime');
    } else {
      onNotify('Use Google Calendar button to save reminder', 'violet');
    }
  };

  const googleCalendarUrl = useMemo(
    () => buildGoogleCalendarUrl(timing, { platformLabel, topic }),
    [timing, platformLabel, topic]
  );

  const parsedScore = Number(timing.uploadNowScore);
  const score = Number.isFinite(parsedScore) && parsedScore > 0
    ? Math.max(1, Math.min(10, Math.round(parsedScore)))
    : computeFallbackISTScore(Date.now());

  const scoreTone = countdown.isLive
    ? {
        container: 'border-[#22C55E] bg-[#22C55E]/20 text-[#22C55E]',
        label: 'Window Live',
      }
    : score >= 8
      ? {
          container: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#4ADE80]',
          label: 'Prime Now',
        }
      : score >= 5
        ? {
            container: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
            label: 'Decent Now',
          }
        : {
            container: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
            label: 'Wait for Peak',
          };

  return (
    <section
      aria-label="Best Upload Timer"
      data-testid="upload-timer-card"
      className={`min-w-0 rounded-2xl border p-5 transition-colors duration-200 ${
        countdown.isLive
          ? 'border-[#22C55E] bg-[#22C55E]/15'
          : 'border-[#27272A] bg-[#18181B]'
      }`}
    >
      {/* Top Row: Heading + Upload Now Score */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#C4F82A]" aria-hidden="true" />
            <span>Best Upload Timer · {platformLabel}</span>
          </div>
          <p className="mt-1.5 break-words text-sm font-semibold leading-snug text-[#FAFAFA]">
            {timing.uploadNowVerdict}
          </p>
        </div>

        <div
          data-testid="upload-now-score"
          className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap ${scoreTone.container}`}
        >
          <span className="font-mono text-sm tabular-nums">{score}/10</span>
          <span>{scoreTone.label}</span>
        </div>
      </div>

      {/* Live Countdown Box */}
      <div
        className={`mt-4 rounded-xl border p-4 ${
          countdown.isLive
            ? 'border-[#22C55E]/60 bg-[#09090B]/85'
            : 'border-[#27272A] bg-[#09090B]'
        }`}
      >
        {countdown.isLive ? (
          <div
            data-testid="window-live-badge"
            className="flex items-center gap-2.5 text-[#22C55E]"
          >
            <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-[var(--font-display)] text-lg font-extrabold tracking-tight text-[#22C55E]">
                UPLOAD NOW — Window Live!
              </p>
              <p className="text-xs text-[#A1A1AA]">Target slot: {timing.displayTimeIST}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-xs text-[#A1A1AA]">Next Peak Window</span>
              <p
                data-testid="display-time-ist"
                className="mt-0.5 font-[var(--font-display)] text-lg font-bold text-[#FAFAFA]"
              >
                {timing.displayTimeIST}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="block text-[11px] text-[#A1A1AA]">Starts in</span>
              <p
                data-testid="live-countdown-clock"
                className="font-mono text-2xl font-bold tracking-wider tabular-nums text-[#C4F82A]"
              >
                {countdown.formatted}
              </p>
            </div>
          </div>
        )}

        <p className="mt-3 border-t border-[#27272A] pt-3 text-xs leading-relaxed text-[#FAFAFA]/85">
          {timing.reason}
        </p>

        <p className="mt-1.5 text-xs text-[#A1A1AA]">
          Backup slot: <span className="text-[#FAFAFA]/90">{timing.backupSlotIST}</span>
        </p>
      </div>

      {/* Alert & Calendar Action Buttons */}
      <div className="mt-4 space-y-2.5">
        <button
          type="button"
          onClick={() => void handleBrowserAlert()}
          aria-pressed={alertArmed}
          data-testid="browser-alert-btn"
          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors duration-150 active:scale-[0.98] whitespace-nowrap ${
            alertArmed
              ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#4ADE80]'
              : 'border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#8B5CF6]/60'
          }`}
        >
          {alertArmed ? (
            <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Bell className="h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
          )}
          <span>{alertArmed ? 'Alert Armed (Tap to Cancel)' : 'Browser Alert'}</span>
        </button>

        {alertHint && (
          <p
            data-testid="browser-alert-hint"
            className="rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-2 text-[11px] leading-snug text-[#A1A1AA]"
          >
            {alertHint}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadICS}
            data-testid="ics-download-btn"
            aria-label="Set Phone Reminder (.ics)"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#8B5CF6]/50 bg-[#8B5CF6]/15 px-3 text-xs font-semibold text-[#FAFAFA] transition-colors duration-150 hover:bg-[#8B5CF6]/25 active:scale-[0.98] whitespace-nowrap"
          >
            <CalendarPlus className="h-4 w-4 shrink-0 text-[#C4B5FD]" aria-hidden="true" />
            <span className="sm:hidden">Reminder (.ics)</span>
            <span className="hidden sm:inline">Phone Reminder (.ics)</span>
          </button>

          <a
            href={googleCalendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="google-calendar-link"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#C4F82A]/45 bg-[#C4F82A]/12 px-3 text-xs font-semibold text-[#C4F82A] transition-colors duration-150 hover:bg-[#C4F82A]/20 active:scale-[0.98] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Google Calendar</span>
          </a>
        </div>
      </div>
    </section>
  );
}
