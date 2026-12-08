import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_JPEG_QUALITY,
  DEFAULT_MAX_WIDTH,
  calculateCompressedDimensions,
  extractBase64FromDataUrl,
  formatByteSize,
} from './imageCompress';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_VOICE_PROFILE,
  FREE_DAILY_LIMIT,
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ITEMS,
  SEED_HISTORY_PACKS,
  StorageLike,
  activateLocalCreatorPass,
  deletePackFromHistory,
  incrementDailyUsage,
  isInstallBannerDismissed,
  loadDailyUsage,
  loadHistory,
  loadVoiceProfile,
  markInstallBannerDismissed,
  resetLocalCreatorPass,
  sanitizePackForStorage,
  savePackToHistory,
  saveVoiceProfile,
  shouldShowInstallBanner,
} from './storage';
import {
  normalizeTrialReelHooks,
  parseJSONSafely,
  parseTrialReelHookParts,
} from './trialReels';
import {
  isMissingOrTestEnv,
  resolveIntegrationConfig,
} from './previewMode';
import {
  ensureFutureISTSlot,
  formatDateToISTISO,
  getCountdownParts,
  getCurrentISTContext,
} from './istTime';
import {
  buildGoogleCalendarUrl,
  buildUploadReminderICS,
} from './icsGenerator';
import {
  computeFallbackISTScore,
  normalizeUploadTiming,
} from './istTimerHelper';
import {
  get45SafeZoneRect,
  getCoverCanvasDimensions,
} from './canvasRenderer';
import {
  formatFullCaptionAndTags,
  validateTopicInput,
} from '../services/packGenerator';
import { CreatorVoiceProfile, UploadPack, UploadTiming } from '../types/packpost';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test('imageCompress defaults to 512px max width and 0.70 JPEG quality', () => {
  assert.equal(DEFAULT_MAX_WIDTH, 512);
  assert.equal(DEFAULT_JPEG_QUALITY, 0.7);

  assert.deepEqual(calculateCompressedDimensions(1920, 1080), {
    width: 512,
    height: 288,
  });
  assert.deepEqual(calculateCompressedDimensions(1080, 1920), {
    width: 512,
    height: 910,
  });
  // Does not upscale smaller images
  assert.deepEqual(calculateCompressedDimensions(400, 500), {
    width: 400,
    height: 500,
  });

  assert.equal(
    extractBase64FromDataUrl('data:image/jpeg;base64,ABC123=='),
    'ABC123=='
  );
  assert.equal(formatByteSize(512), '512 B');
  assert.equal(formatByteSize(128 * 1024), '128 KB');
  assert.equal(formatByteSize(2.5 * 1024 * 1024), '2.50 MB');
});

test('IST timezone context, 24h clock, future slot enforcement, countdown, and .ics export', () => {
  // 2026-12-06T08:00:00Z = 2026-12-06T13:30:00+05:30 (Sunday, 1:30 PM IST / 13:30)
  const fixedNow = new Date('2026-12-06T08:00:00.000Z');
  const ctx = getCurrentISTContext(fixedNow);

  assert.equal(ctx.timezone, 'Asia/Kolkata');
  assert.equal(ctx.currentDayOfWeek, 'Sunday');
  assert.equal(ctx.currentTime24h, '13:30');
  assert.equal(ctx.currentISO, '2026-12-06T13:30:00+05:30');
  assert.equal(formatDateToISTISO(fixedNow), '2026-12-06T13:30:00+05:30');

  // Past slot is automatically snapped into the future with +05:30 offset
  const adjustedPast = ensureFutureISTSlot('2026-12-06T12:00:00+05:30', fixedNow);
  assert.equal(adjustedPast.adjusted, true);
  assert.ok(adjustedPast.iso.endsWith('+05:30'));
  assert.ok(new Date(adjustedPast.iso).getTime() > fixedNow.getTime());

  // Valid future slot is preserved verbatim in +05:30
  const validFuture = ensureFutureISTSlot('2026-12-06T19:30:00+05:30', fixedNow);
  assert.equal(validFuture.adjusted, false);
  assert.equal(validFuture.iso, '2026-12-06T19:30:00+05:30');

  // Countdown math: 6 hours later
  const countdown = getCountdownParts('2026-12-06T19:30:00+05:30', fixedNow.getTime());
  assert.equal(countdown.isLive, false);
  assert.equal(countdown.formatted, '06 : 00 : 00');

  // At or past target -> Window Live
  const liveCountdown = getCountdownParts(
    '2026-12-06T13:30:00+05:30',
    fixedNow.getTime()
  );
  assert.equal(liveCountdown.isLive, true);
  assert.equal(liveCountdown.formatted, '00 : 00 : 00');

  // .ics calendar reminder payload from utils/icsGenerator.ts
  const timing: UploadTiming = {
    uploadNowScore: 5,
    uploadNowVerdict: 'Wait for evening peak',
    recommendedSlotISO: '2026-12-06T19:30:00+05:30',
    displayTimeIST: 'Today, 7:30 PM IST',
    reason: 'Sunday evening browsing peaks for Indian Reels viewers.',
    backupSlotIST: 'Tomorrow, 8:30 AM IST',
  };
  const ics = buildUploadReminderICS(timing, {
    platformLabel: 'Instagram Reels',
    topic: 'Lighting hacks',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('DTSTART:20261206T140000Z'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('Cover Studio Canvas dimensions & 4:5 Profile Grid Safe Zone math', () => {
  assert.deepEqual(getCoverCanvasDimensions('9:16'), { width: 1080, height: 1920 });
  assert.deepEqual(getCoverCanvasDimensions('16:9'), { width: 1280, height: 720 });

  const safeZone = get45SafeZoneRect(1080, 1920);
  assert.equal(safeZone.x, 0);
  assert.equal(safeZone.w, 1080);
  assert.equal(safeZone.h, 1350);
  assert.equal(safeZone.y, 285);
});

test('Voice profile saves and restores cleanly including Custom niche', () => {
  const storage = createMemoryStorage();
  const profile: CreatorVoiceProfile = {
    niche: 'Custom',
    customNiche: 'Coffee Brewing',
    language: 'Hindi (Devanagari)',
    tone: 'Storytelling',
    defaultCta: 'Follow @brewcraft for daily recipes',
    updatedAt: '',
  };

  saveVoiceProfile(profile, storage);
  const loaded = loadVoiceProfile(storage);

  assert.equal(loaded.niche, 'Custom');
  assert.equal(loaded.customNiche, 'Coffee Brewing');
  assert.equal(loaded.language, 'Hindi (Devanagari)');
  assert.equal(loaded.tone, 'Storytelling');
  assert.equal(loaded.defaultCta, 'Follow @brewcraft for daily recipes');
});

test('History caps at 15 text packs, preserves uploadTiming, and strips base64 images', () => {
  const storage = createMemoryStorage();
  storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([]));
  assert.equal(MAX_HISTORY_ITEMS, 15);

  const templatePack = SEED_HISTORY_PACKS[0];

  for (let i = 1; i <= 18; i++) {
    const pollutedPack = {
      ...templatePack,
      id: `pack-${i}`,
      topic: `Creator breakdown episode ${i}`,
      base64Image: 'data:image/jpeg;base64,' + 'A'.repeat(5000),
    } as UploadPack;

    savePackToHistory(pollutedPack, storage);
  }

  const saved = loadHistory(storage);
  assert.equal(saved.length, 15);
  assert.equal(saved[0].id, 'pack-18');
  assert.equal(saved[0].uploadTiming.displayTimeIST, 'Today, 7:30 PM IST');
  assert.equal(saved[14].id, 'pack-4');

  const rawJson = storage.getItem(HISTORY_STORAGE_KEY) ?? '';
  assert.equal(rawJson.includes('data:image'), false);
  assert.equal(rawJson.includes('base64Image'), false);

  const afterDelete = deletePackFromHistory('pack-18', storage);
  assert.equal(afterDelete.length, 14);
  assert.equal(afterDelete[0].id, 'pack-17');
});

test('Daily free quota increments and resets cleanly at next IST calendar day', () => {
  const storage = createMemoryStorage();
  const day1 = new Date('2026-12-06T08:00:00.000Z'); // 2026-12-06 IST
  const day2 = new Date('2026-12-07T08:00:00.000Z'); // 2026-12-07 IST

  const initial = loadDailyUsage(day1, storage);
  assert.equal(initial.used, 0);
  assert.equal(initial.limit, FREE_DAILY_LIMIT);

  incrementDailyUsage(day1, storage);
  const afterTwo = incrementDailyUsage(day1, storage);
  assert.equal(afterTwo.used, 2);

  // Next IST day resets usage back to 0 automatically
  const nextDay = loadDailyUsage(day2, storage);
  assert.equal(nextDay.used, 0);
  assert.equal(nextDay.dateKeyIST, '2026-12-07');
});

test('validateTopicInput and formatFullCaptionAndTags format clean copy payloads', () => {
  assert.notEqual(validateTopicInput('   '), null);
  assert.equal(validateTopicInput('50kg bodyweight 135kg deadlift PR'), null);

  const formatted = formatFullCaptionAndTags(SEED_HISTORY_PACKS[0]);
  assert.ok(formatted.includes(SEED_HISTORY_PACKS[0].captions.shortHook));
  assert.ok(formatted.includes(SEED_HISTORY_PACKS[0].captions.story));
  assert.ok(formatted.includes('#ReelsLighting'));
  assert.ok(formatted.includes(DEFAULT_VOICE_PROFILE.defaultCta));
});

test('previewMode bypasses Firebase Auth and Razorpay when env vars are missing or set to "test"', () => {
  assert.equal(isMissingOrTestEnv(undefined), true);
  assert.equal(isMissingOrTestEnv(''), true);
  assert.equal(isMissingOrTestEnv('   '), true);
  assert.equal(isMissingOrTestEnv('test'), true);
  assert.equal(isMissingOrTestEnv('TEST'), true);
  assert.equal(isMissingOrTestEnv('packpost-prod-123'), false);

  const missingCfg = resolveIntegrationConfig({});
  assert.equal(missingCfg.firebaseEnabled, false);
  assert.equal(missingCfg.razorpayEnabled, false);
  assert.equal(missingCfg.bypassAuth, true);
  assert.equal(missingCfg.bypassPayments, true);
  assert.equal(missingCfg.isPreviewMode, true);

  const testCfg = resolveIntegrationConfig({
    FIREBASE_PROJECT_ID: 'test',
    FIREBASE_CLIENT_EMAIL: 'svc@test.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: 'key',
    RAZORPAY_KEY_ID: 'TEST',
    RAZORPAY_KEY_SECRET: 'real_secret',
  });
  assert.equal(testCfg.firebaseEnabled, false);
  assert.equal(testCfg.razorpayEnabled, false);
  assert.equal(testCfg.bypassAuth, true);
  assert.equal(testCfg.bypassPayments, true);

  const prodCfg = resolveIntegrationConfig({
    FIREBASE_PROJECT_ID: 'packpost-prod',
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@packpost-prod.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n',
    RAZORPAY_KEY_ID: 'rzp_live_123456',
    RAZORPAY_KEY_SECRET: 'secret_live_123456',
  });
  assert.equal(prodCfg.firebaseEnabled, true);
  assert.equal(prodCfg.razorpayEnabled, true);
  assert.equal(prodCfg.bypassAuth, false);
  assert.equal(prodCfg.bypassPayments, false);
  assert.equal(prodCfg.isPreviewMode, false);
});

test('localStorage Creator Pass persists across IST days, resets cleanly, and auto-expires', () => {
  const storage = createMemoryStorage();
  const day1 = new Date('2026-12-06T08:00:00.000Z');
  const day2 = new Date('2026-12-07T08:00:00.000Z');
  const after31Days = new Date('2027-01-06T09:00:00.000Z');

  const unlocked = activateLocalCreatorPass('30-day', day1, storage);
  assert.equal(unlocked.plan, 'creator-pass-30d');
  assert.equal(unlocked.planTier, '30-day');
  assert.ok(typeof unlocked.proExpiresAt === 'number' && unlocked.proExpiresAt > day1.getTime());

  // Persists across next IST calendar day while resetting daily usage counter
  incrementDailyUsage(day1, storage);
  const nextDay = loadDailyUsage(day2, storage);
  assert.equal(nextDay.plan, 'creator-pass-30d');
  assert.equal(nextDay.used, 0);

  // Automatically reverts to free tier after expiry
  const expired = loadDailyUsage(after31Days, storage);
  assert.equal(expired.plan, 'free');

  // Yearly pass and explicit reset back to free
  const yearly = activateLocalCreatorPass('yearly', day1, storage);
  assert.equal(yearly.planTier, 'yearly');
  const reset = resetLocalCreatorPass(day1, storage);
  assert.equal(reset.plan, 'free');
  assert.equal(reset.used, 0);
});

test('PWA install banner shows once after first Upload Pack and stays hidden after dismissal or install', () => {
  const storage = createMemoryStorage();
  assert.equal(isInstallBannerDismissed(storage), false);

  // Hidden before first pack completes
  assert.equal(
    shouldShowInstallBanner({
      hasGeneratedFirstPack: false,
      isInstalled: false,
      dismissed: isInstallBannerDismissed(storage),
    }),
    false
  );

  // Shown once after first pack completes
  assert.equal(
    shouldShowInstallBanner({
      hasGeneratedFirstPack: true,
      isInstalled: false,
      dismissed: isInstallBannerDismissed(storage),
    }),
    true
  );

  // Hidden if already installed in standalone mode
  assert.equal(
    shouldShowInstallBanner({
      hasGeneratedFirstPack: true,
      isInstalled: true,
      dismissed: false,
    }),
    false
  );

  // Permanently dismissed in localStorage once dismissed/installed
  markInstallBannerDismissed(storage);
  assert.equal(isInstallBannerDismissed(storage), true);
  assert.equal(
    shouldShowInstallBanner({
      hasGeneratedFirstPack: true,
      isInstalled: false,
      dismissed: isInstallBannerDismissed(storage),
    }),
    false
  );
});

test('public/manifest.json meets standalone PWA and Play Store TWA requirements', () => {
  const manifestPath = path.resolve(process.cwd(), 'public/manifest.json');
  const raw = fs.readFileSync(manifestPath, 'utf-8');
  const manifest = JSON.parse(raw) as {
    id: string;
    name: string;
    short_name: string;
    theme_color: string;
    background_color: string;
    display: string;
    start_url: string;
    scope: string;
    icons: { src: string; sizes: string; type: string; purpose: string }[];
  };

  assert.equal(manifest.name, 'PackPost');
  assert.equal(manifest.short_name, 'PackPost');
  assert.ok(manifest.short_name.length <= 12);
  assert.equal(manifest.theme_color, '#09090B');
  assert.equal(manifest.background_color, '#09090B');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.id, '/');

  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
});

test('parseJSONSafely strips markdown ```json fences and surfaces exact error message on invalid JSON', () => {
  const fenced = '```json\n{"shortCaption":"50kg pe 135kg pull","trialReelHooks":["Result-First: Line 1 | Text: 135KG PULL"]}\n```';
  const parsed = parseJSONSafely<{ shortCaption: string; trialReelHooks: string[] }>(fenced);
  assert.equal(parsed.shortCaption, '50kg pe 135kg pull');
  assert.deepEqual(parsed.trialReelHooks, ['Result-First: Line 1 | Text: 135KG PULL']);

  assert.throws(
    () => parseJSONSafely('```json\n{"broken": \n```'),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(err.message.includes('Invalid JSON response:'));
      return true;
    }
  );
});

test('Trial Reels hooks normalize flat strings and legacy objects safely and persist cleanly in storage', () => {
  const flatInput = [
    'Result-First: 50kg bodyweight pe 135kg deadlift lock kiya | Text: 2.7X BODYWEIGHT',
    'Provocative: Belt pehenne se strength nahi aati bhai | Text: NO BELT PR',
    'Relatable: Gym mein sab bolte the patla hai mat utha | Text: PROVED THEM WRONG',
  ];
  assert.deepEqual(normalizeTrialReelHooks(flatInput), flatInput);

  // Empty, null, or malformed values never crash
  assert.deepEqual(normalizeTrialReelHooks(undefined), []);
  assert.deepEqual(normalizeTrialReelHooks(null), []);
  assert.deepEqual(normalizeTrialReelHooks(['', '   ']), []);

  // Legacy object shape converts cleanly to flat string format
  const legacyConverted = normalizeTrialReelHooks([
    { angle: 'Result-First', openingLine: '135kg lock hua', onScreenText: '2.7X PULL' },
  ]);
  assert.deepEqual(legacyConverted, ['Result-First: 135kg lock hua | Text: 2.7X PULL']);

  // UI part parser separates label, line, and on-screen text while keeping raw copy payload intact
  const parts = parseTrialReelHookParts(flatInput[0]);
  assert.equal(parts.label, 'Result-First');
  assert.equal(parts.line, '50kg bodyweight pe 135kg deadlift lock kiya');
  assert.equal(parts.onScreenText, '2.7X BODYWEIGHT');
  assert.equal(parts.raw, flatInput[0]);

  // Storage sanitizer preserves flat string[] trialHooks and flat DM Funnel fields
  const sanitized = sanitizePackForStorage({
    ...SEED_HISTORY_PACKS[0],
    dmTriggerKeyword: 'SETUP',
    dmCaptionCTA: 'Comment "SETUP" for the ₹999 lighting list',
    dmReplyTemplate: 'Bhai ye raha exact lighting list!',
    trialHooks: flatInput,
    regionalAdapt: {
      language: 'Hindi',
      localizedHook: 'भाई कैमरा नहीं, ये 3 लाइटिंग गलतियां रील खराब कर रही हैं।',
      localizedCaption: 'सीधी बात, नए फोन पर पैसे मत उड़ाओ।',
      localizedCoverText: 'लाइटिंग ठीक करो',
    },
  } as unknown as Record<string, unknown>);
  assert.deepEqual(sanitized.trialHooks, flatInput);
  assert.equal(sanitized.dmTriggerKeyword, 'SETUP');
  assert.equal(sanitized.dmCaptionCTA, 'Comment "SETUP" for the ₹999 lighting list');
  assert.equal(sanitized.dmReplyTemplate, 'Bhai ye raha exact lighting list!');
  assert.equal(sanitized.regionalAdapt?.localizedCoverText, 'लाइटिंग ठीक करो');
});

test('normalizeUploadTiming clamps/computes IST scores and enforces >5min future IST slots', () => {
  // Peak evening IST: 2026-12-08T19:30:00+05:30 -> score 9
  const peakEveningMs = new Date('2026-12-08T19:30:00+05:30').getTime();
  assert.ok([8, 9].includes(computeFallbackISTScore(peakEveningMs)));

  // Lunch window IST: 2026-12-08T13:00:00+05:30 -> score 7
  const lunchMs = new Date('2026-12-08T13:00:00+05:30').getTime();
  assert.equal(computeFallbackISTScore(lunchMs), 7);

  // Late night IST: 2026-12-08T03:00:00+05:30 -> score 3
  const lateNightMs = new Date('2026-12-08T03:00:00+05:30').getTime();
  assert.equal(computeFallbackISTScore(lateNightMs), 3);

  // Morning non-peak IST: 2026-12-08T10:00:00+05:30 -> score 6
  const morningMs = new Date('2026-12-08T10:00:00+05:30').getTime();
  assert.equal(computeFallbackISTScore(morningMs), 6);

  // Invalid date + NaN score at 10:00 AM IST -> fallback score 6 & Today 1:00 PM IST
  const fromInvalid = normalizeUploadTiming(
    { uploadNowScore: 'not-a-number', recommendedSlotISO: 'invalid-date' },
    morningMs
  );
  assert.equal(fromInvalid.uploadNowScore, 6);
  assert.equal(fromInvalid.recommendedSlotISO, '2026-12-08T13:00:00+05:30');
  assert.match(fromInvalid.displayTimeIST, /Today, 1:00 PM IST/i);

  // Slot < 5 mins away (10:03 AM IST when now is 10:00 AM IST) -> snapped to upcoming 1:00 PM IST
  const tooClose = normalizeUploadTiming(
    { uploadNowScore: 14, recommendedSlotISO: '2026-12-08T10:03:00+05:30' },
    morningMs
  );
  assert.equal(tooClose.uploadNowScore, 10);
  assert.equal(tooClose.recommendedSlotISO, '2026-12-08T13:00:00+05:30');

  // After all evening slots (21:15 IST) -> Tomorrow 8:30 AM IST
  const nightMs = new Date('2026-12-08T21:15:00+05:30').getTime();
  const nextMorning = normalizeUploadTiming({ recommendedSlotISO: '' }, nightMs);
  assert.equal(nextMorning.recommendedSlotISO, '2026-12-09T08:30:00+05:30');
  assert.match(nextMorning.displayTimeIST, /Tomorrow, 8:30 AM IST/i);
});

test('icsGenerator builds strict RFC-5545 CRLF .ics and valid Google Calendar URL', () => {
  const timing: UploadTiming = {
    uploadNowScore: 8,
    uploadNowVerdict: 'Evening peak ready',
    recommendedSlotISO: '2026-12-08T19:30:00+05:30',
    displayTimeIST: 'Today, 7:30 PM IST',
    reason: 'Peak Indian scrolling window.',
    backupSlotIST: 'Tomorrow, 8:30 AM IST',
  };

  const ics = buildUploadReminderICS(timing, {
    platformLabel: 'Instagram Reels',
    topic: 'Lighting setup',
  });
  assert.ok(ics.includes('\r\n'));
  assert.ok(ics.includes('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//PackPost//UploadTimer//EN'));
  assert.ok(ics.includes('DTSTART:20261208T140000Z'));
  assert.ok(ics.includes('DTEND:20261208T141500Z'));

  const gcalUrl = buildGoogleCalendarUrl(timing, {
    platformLabel: 'Instagram Reels',
    topic: 'Lighting setup',
  });
  assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?'));
  assert.ok(gcalUrl.includes('action=TEMPLATE'));
  assert.ok(gcalUrl.includes('dates=20261208T140000Z%2F20261208T141500Z'));
});
