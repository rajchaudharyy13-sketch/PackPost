import {
  CreatorVoiceProfile,
  DailyUsageQuota,
  UploadPack,
} from '../types/packpost';
import { getISTDateKey } from './istTime';
import { normalizeTrialReelHooks } from './trialReels';

export const VOICE_STORAGE_KEY = 'packpost_voice_profile_v1';
export const HISTORY_STORAGE_KEY = 'packpost_history_v1';
export const QUOTA_STORAGE_KEY = 'packpost_daily_quota_v1';
export const MAX_HISTORY_ITEMS = 15;
export const FREE_DAILY_LIMIT = 3;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_VOICE_PROFILE: CreatorVoiceProfile = {
  niche: 'Tech',
  customNiche: '',
  language: 'Natural Hinglish',
  tone: 'Raw & Direct',
  defaultCta: 'Follow for daily creator breakdowns',
  updatedAt: '2026-12-05T10:00:00.000Z',
};

export const SEED_HISTORY_PACKS: UploadPack[] = [
  {
    id: 'seed-pack-1',
    platform: 'instagram-reels',
    topic: '3 lighting tweaks under ₹999 for crisp talking-head reels',
    goal: 'get-saves',
    createdAt: '2026-12-05T18:30:00.000Z',
    voiceSnapshot: {
      nicheLabel: 'Tech',
      language: 'Natural Hinglish',
      tone: 'Raw & Direct',
    },
    uploadTiming: {
      uploadNowScore: 8,
      uploadNowVerdict: 'Evening prime slot chal raha hai, upload ready rakho.',
      recommendedSlotISO: '2026-12-06T19:30:00+05:30',
      displayTimeIST: 'Today, 7:30 PM IST',
      reason: 'Tech and creator-tip Reels see peak saves during evening mobile scrolling.',
      backupSlotIST: 'Tomorrow, 8:30 AM IST',
    },
    captions: {
      shortHook: 'Bhai camera nahi, ye 3 lighting galtiyan aapki reel kharab kar rahi hain.',
      story:
        'Sach batau toh zyada log naye phone pe paisa uda dete hain.\n\n1. Ceiling tubelight band karo — overhead shadows face flat kar deti hain.\n2. Key light 45-degree side pe rakho, thoda eye-level se upar.\n3. Peeche ek warm bulb add karo depth ke liye.\n\nFollow for daily creator breakdowns',
      questionHook: 'Aap abhi ring light use karte ho ya softbox? Neeche batao.',
    },
    seoKeywords: [
      'budget lighting setup reels',
      'how to light talking head video',
      'under 999 youtube lighting india',
      'mobile video lighting tips',
      'clean reels background setup',
    ],
    hashtags: ['#ReelsLighting', '#IndianCreators', '#BudgetSetup', '#VideoTips'],
    thumbnailHooks: ['FIX YOUR LIGHTING', 'STOP BLAMING CAMERA', '₹999 STUDIO LOOK'],
    pinnedComment: 'Aap abhi kaunsa light setup use kar rahe ho? Comment mein likho!',
    dmTriggerKeyword: 'LIGHT',
    dmCaptionCTA: 'Comment "LIGHT" aur main budget gear list DM mein bhej dunga.',
    dmReplyTemplate:
      'Bhai yahan hai mera ₹999 lighting breakdown: 1) Warm desk lamp (₹349) 2) Soft diffuser bulb (₹299) 3) Clamp holder (₹350). Try karke batana!',
    dmFunnel: {
      triggerKeyword: 'LIGHT',
      captionCTA: 'Comment "LIGHT" aur main budget gear list DM mein bhej dunga.',
      dmReplyTemplate:
        'Bhai yahan hai mera ₹999 lighting breakdown: 1) Warm desk lamp (₹349) 2) Soft diffuser bulb (₹299) 3) Clamp holder (₹350). Try karke batana!',
    },
    trialHooks: [],
    audioSuggestions: {
      mood: 'Clean lo-fi tech beat',
      bpmRange: '92–104 BPM',
      searchTerms: [
        'minimal tech lo-fi beat',
        'clean talking head background music',
        'subtle trap percussion instrumental',
      ],
    },
    prePostChecklist: [
      'Keep cover text inside the 4:5 Instagram profile grid safe zone',
      'Hook motion starts inside the first 1.2 seconds',
      'Enable Upload at Highest Quality in Instagram settings',
    ],
  },
  {
    id: 'seed-pack-2',
    platform: 'youtube-shorts',
    topic: '50kg bodyweight 135kg deadlift PR, raw gym clip',
    goal: 'dm-shares',
    createdAt: '2026-12-04T14:15:00.000Z',
    voiceSnapshot: {
      nicheLabel: 'Fitness',
      language: 'Natural Hinglish',
      tone: 'Raw & Direct',
    },
    uploadTiming: {
      uploadNowScore: 7,
      uploadNowVerdict: 'Gym crowd sham ko active hota hai, 7 PM window solid hai.',
      recommendedSlotISO: '2026-12-06T19:00:00+05:30',
      displayTimeIST: 'Today, 7:00 PM IST',
      reason: 'Post-workout evening scrolling drives high fitness Shorts completion and shares.',
      backupSlotIST: 'Tomorrow, 7:30 AM IST',
    },
    captions: {
      shortHook: '50kg bodyweight pe 135kg deadlift — koi belt nahi, sirf grip.',
      story:
        'Log bolte hain patle ladke heavy pull nahi kar sakte.\n\n11 mahine ka consistent progressive overload aur aaj 2.7x bodyweight lock ho gaya.\n\nForm pe focus rakho, ego lifting nahi.\n\nFollow for daily creator breakdowns',
      questionHook: 'Apne gym partner ko bhejo jo abhi tak deadlift skip karta hai.',
    },
    seoKeywords: [
      '50kg bodyweight deadlift pr',
      'natural deadlift strength india',
      'raw gym deadlift motivation',
      'heavy deadlift skinny lifter',
      'bodyweight ratio deadlift shorts',
    ],
    hashtags: ['#DeadliftPR', '#IndianFitness', '#RawStrength', '#GymShorts'],
    thumbnailHooks: ['2.7X BODYWEIGHT', '50KG VS 135KG', 'NO BELT PR'],
    pinnedComment: 'Aapka current bodyweight aur deadlift PR kya hai? Drop karo!',
    dmTriggerKeyword: 'PULL',
    dmCaptionCTA: 'Comment "PULL" for my 8-week deadlift progression sheet.',
    dmReplyTemplate:
      'Yeh raha 8-week deadlift progression plan: Week 1–3 volume 4x5 @75%, Week 4–6 heavy triples @85%, Week 7 deload, Week 8 PR attempt.',
    dmFunnel: {
      triggerKeyword: 'PULL',
      captionCTA: 'Comment "PULL" for my 8-week deadlift progression sheet.',
      dmReplyTemplate:
        'Yeh raha 8-week deadlift progression plan: Week 1–3 volume 4x5 @75%, Week 4–6 heavy triples @85%, Week 7 deload, Week 8 PR attempt.',
    },
    trialHooks: [],
    audioSuggestions: {
      mood: 'Raw phonk / gritty bass drop',
      bpmRange: '125–138 BPM',
      searchTerms: [
        'dark gym phonk bass drop',
        'raw barbell clank beat sync',
        'heavy workout instrumental slow reverb',
      ],
    },
    prePostChecklist: [
      'Keep raw plate sound audible right before the lockout beat drop',
      'Title stays under 60 characters for Shorts shelf visibility',
      'Add loop cut from lockout back to chalk-up setup',
    ],
  },
];

function resolveStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function getEffectiveNicheLabel(profile: CreatorVoiceProfile): string {
  if (profile.niche === 'Custom') {
    const trimmed = profile.customNiche.trim();
    return trimmed.length > 0 ? trimmed : 'Custom Creator';
  }
  return profile.niche;
}

/**
 * Ensures strictly lightweight text-only JSON is persisted for a pack (upgrading legacy shapes safely).
 * NEVER stores base64 or heavy image strings.
 */
export function sanitizePackForStorage(raw: Partial<UploadPack> & Record<string, unknown>): UploadPack {
  const legacyCaption = typeof raw.caption === 'string' ? raw.caption : '';
  const legacyHooks = Array.isArray(raw.hooks) ? raw.hooks.map(String) : [];

  const captionsObj = raw.captions as Partial<UploadPack['captions']> | undefined;
  const captions = {
    shortHook: String(captionsObj?.shortHook || legacyHooks[0] || raw.topic || '').slice(0, 220),
    story: String(captionsObj?.story || legacyCaption || '').slice(0, 3000),
    questionHook: String(captionsObj?.questionHook || raw.pinnedComment || '').slice(0, 300),
  };

  const timingRaw = raw.uploadTiming as Partial<UploadPack['uploadTiming']> | undefined;
  const uploadTiming = {
    uploadNowScore: Math.max(1, Math.min(10, Math.round(Number(timingRaw?.uploadNowScore) || 7))),
    uploadNowVerdict: String(timingRaw?.uploadNowVerdict || 'Upcoming peak IST window ready.').slice(0, 220),
    recommendedSlotISO: String(timingRaw?.recommendedSlotISO || '2026-12-06T19:30:00+05:30').slice(0, 40),
    displayTimeIST: String(timingRaw?.displayTimeIST || 'Today, 7:30 PM IST').slice(0, 80),
    reason: String(timingRaw?.reason || 'Fits peak Indian audience scrolling hours.').slice(0, 260),
    backupSlotIST: String(timingRaw?.backupSlotIST || 'Tomorrow, 8:30 AM IST').slice(0, 100),
  };

  const dmRaw = raw.dmFunnel as Partial<UploadPack['dmFunnel']> | undefined;
  const audioRaw = raw.audioSuggestions as Partial<UploadPack['audioSuggestions']> | undefined;

  const thumbnailHooksRaw = Array.isArray(raw.thumbnailHooks)
    ? raw.thumbnailHooks.map((h) => String(h).slice(0, 60))
    : typeof raw.coverHeadline === 'string' && raw.coverHeadline
      ? [raw.coverHeadline.slice(0, 60)]
      : ['STOP SCROLLING'];

  const checklistRaw = Array.isArray(raw.prePostChecklist)
    ? raw.prePostChecklist
    : Array.isArray(raw.checklist)
      ? raw.checklist
      : [];

  return {
    id: String(raw.id || `pack-${Date.now()}`),
    platform: (raw.platform as UploadPack['platform']) || 'instagram-reels',
    topic: String(raw.topic || '').slice(0, 300),
    goal: (raw.goal as UploadPack['goal']) || 'maximize-reach',
    createdAt: String(raw.createdAt || new Date().toISOString()),
    voiceSnapshot: {
      nicheLabel: String(raw.voiceSnapshot?.nicheLabel || 'Tech').slice(0, 80),
      language: raw.voiceSnapshot?.language || 'Natural Hinglish',
      tone: raw.voiceSnapshot?.tone || 'Raw & Direct',
    },
    uploadTiming,
    captions,
    seoKeywords: Array.isArray(raw.seoKeywords)
      ? raw.seoKeywords.slice(0, 6).map((k) => String(k).slice(0, 80))
      : [],
    hashtags: Array.isArray(raw.hashtags)
      ? raw.hashtags.slice(0, 5).map((t) => String(t).slice(0, 60))
      : [],
    thumbnailHooks: thumbnailHooksRaw.slice(0, 3),
    pinnedComment: String(raw.pinnedComment || '').slice(0, 400),
    dmTriggerKeyword: String(raw.dmTriggerKeyword || dmRaw?.triggerKeyword || 'GUIDE').slice(0, 30),
    dmCaptionCTA: String(raw.dmCaptionCTA || dmRaw?.captionCTA || '').slice(0, 240),
    dmReplyTemplate: String(raw.dmReplyTemplate || dmRaw?.dmReplyTemplate || '').slice(0, 500),
    dmFunnel: {
      triggerKeyword: String(raw.dmTriggerKeyword || dmRaw?.triggerKeyword || 'GUIDE').slice(0, 30),
      captionCTA: String(raw.dmCaptionCTA || dmRaw?.captionCTA || '').slice(0, 240),
      dmReplyTemplate: String(raw.dmReplyTemplate || dmRaw?.dmReplyTemplate || '').slice(0, 500),
    },
    audioSuggestions: {
      mood: String(audioRaw?.mood || 'Clean rhythmic beat').slice(0, 100),
      bpmRange: String(audioRaw?.bpmRange || '95–115 BPM').slice(0, 40),
      searchTerms: Array.isArray(audioRaw?.searchTerms)
        ? audioRaw.searchTerms.slice(0, 3).map((s) => String(s).slice(0, 90))
        : [],
    },
    bestTimeIST: String(raw.bestTimeIST || uploadTiming.displayTimeIST).slice(0, 100),
    trialHooks: normalizeTrialReelHooks(raw.trialHooks ?? raw.trialReelHooks).map((hook) =>
      hook.slice(0, 320)
    ),
    ...(Array.isArray(raw.youtubeABMatrix) && raw.youtubeABMatrix.length > 0
      ? {
          youtubeABMatrix: raw.youtubeABMatrix.slice(0, 3).map((item) => ({
            angle: item.angle,
            title: String(item.title || '').slice(0, 120),
            thumbnailText: String(item.thumbnailText || '').slice(0, 60),
            visualConcept: String(item.visualConcept || '').slice(0, 220),
          })),
        }
      : {}),
    prePostChecklist: checklistRaw.slice(0, 4).map((c) => String(c).slice(0, 200)),
    ...(raw.regionalAdapt
      ? (() => {
          const localizedHook = String(
            raw.regionalAdapt.localizedHook || raw.regionalAdapt.shortHook || ''
          ).slice(0, 240);
          const localizedCaption = String(
            raw.regionalAdapt.localizedCaption || raw.regionalAdapt.story || ''
          ).slice(0, 3000);
          const localizedCoverText = String(
            raw.regionalAdapt.localizedCoverText || raw.regionalAdapt.thumbnailHook || ''
          ).slice(0, 80);
          return {
            regionalAdapt: {
              language: raw.regionalAdapt.language,
              localizedHook,
              localizedCaption,
              localizedCoverText,
              shortHook: localizedHook,
              story: localizedCaption,
              questionHook: String(raw.regionalAdapt.questionHook || '').slice(0, 300),
              thumbnailHook: localizedCoverText,
            },
          };
        })()
      : {}),
  };
}

export function loadVoiceProfile(customStorage?: StorageLike): CreatorVoiceProfile {
  const storage = resolveStorage(customStorage);
  if (!storage) return { ...DEFAULT_VOICE_PROFILE };

  try {
    const raw = storage.getItem(VOICE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PROFILE };
    const parsed = JSON.parse(raw) as Partial<CreatorVoiceProfile>;
    return {
      niche: parsed.niche ?? DEFAULT_VOICE_PROFILE.niche,
      customNiche: typeof parsed.customNiche === 'string' ? parsed.customNiche : '',
      language: parsed.language ?? DEFAULT_VOICE_PROFILE.language,
      tone: parsed.tone ?? DEFAULT_VOICE_PROFILE.tone,
      defaultCta:
        typeof parsed.defaultCta === 'string' ? parsed.defaultCta : DEFAULT_VOICE_PROFILE.defaultCta,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return { ...DEFAULT_VOICE_PROFILE };
  }
}

export function saveVoiceProfile(
  profile: CreatorVoiceProfile,
  customStorage?: StorageLike
): CreatorVoiceProfile {
  const normalized: CreatorVoiceProfile = {
    niche: profile.niche,
    customNiche: profile.customNiche.trim(),
    language: profile.language,
    tone: profile.tone,
    defaultCta: profile.defaultCta.trim(),
    updatedAt: new Date().toISOString(),
  };

  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(VOICE_STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function loadHistory(customStorage?: StorageLike): UploadPack[] {
  const storage = resolveStorage(customStorage);
  if (!storage) return SEED_HISTORY_PACKS.map((p) => sanitizePackForStorage(p as unknown as Record<string, unknown>));

  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (raw === null) {
      return SEED_HISTORY_PACKS.map((p) => sanitizePackForStorage(p as unknown as Record<string, unknown>));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_HISTORY_ITEMS)
      .map((item) => sanitizePackForStorage(item as Record<string, unknown>));
  } catch {
    return [];
  }
}

export function savePackToHistory(
  pack: UploadPack,
  customStorage?: StorageLike
): UploadPack[] {
  const existing = loadHistory(customStorage);
  const cleanPack = sanitizePackForStorage(pack as unknown as Record<string, unknown>);
  const deduped = existing.filter((item) => item.id !== cleanPack.id);
  const next = [cleanPack, ...deduped].slice(0, MAX_HISTORY_ITEMS);

  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function deletePackFromHistory(
  packId: string,
  customStorage?: StorageLike
): UploadPack[] {
  const existing = loadHistory(customStorage);
  const next = existing.filter((item) => item.id !== packId);

  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function clearHistory(customStorage?: StorageLike): UploadPack[] {
  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([]));
  }
  return [];
}

/**
 * Local daily usage quota store — powers full preview mode via localStorage
 * when Firebase Auth / Razorpay are bypassed, and keeps local UI synced in production.
 */
export function loadDailyUsage(
  now: Date = new Date(),
  customStorage?: StorageLike
): DailyUsageQuota {
  const todayIST = getISTDateKey(now);
  const defaultQuota: DailyUsageQuota = {
    dateKeyIST: todayIST,
    used: 0,
    limit: FREE_DAILY_LIMIT,
    plan: 'free',
  };

  const storage = resolveStorage(customStorage);
  if (!storage) return defaultQuota;

  try {
    const raw = storage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) return defaultQuota;
    const parsed = JSON.parse(raw) as Partial<DailyUsageQuota>;
    const proExpiresAt =
      typeof parsed.proExpiresAt === 'number' && Number.isFinite(parsed.proExpiresAt)
        ? parsed.proExpiresAt
        : undefined;
    const hasActivePass =
      parsed.plan === 'creator-pass-30d' &&
      (proExpiresAt === undefined || proExpiresAt > now.getTime());

    const activePlan: DailyUsageQuota['plan'] = hasActivePass ? 'creator-pass-30d' : 'free';
    const planTier: DailyUsageQuota['planTier'] =
      hasActivePass && (parsed.planTier === 'yearly' || parsed.planTier === '30-day')
        ? parsed.planTier
        : hasActivePass
          ? '30-day'
          : undefined;

    const isSameDay = parsed.dateKeyIST === todayIST;

    return {
      dateKeyIST: todayIST,
      used: isSameDay ? Math.max(0, Math.floor(Number(parsed.used) || 0)) : 0,
      limit: Math.max(1, Math.floor(Number(parsed.limit) || FREE_DAILY_LIMIT)),
      plan: activePlan,
      ...(hasActivePass ? { planTier, proExpiresAt } : {}),
    };
  } catch {
    return defaultQuota;
  }
}

export function incrementDailyUsage(
  now: Date = new Date(),
  customStorage?: StorageLike
): DailyUsageQuota {
  const current = loadDailyUsage(now, customStorage);
  const next: DailyUsageQuota = {
    ...current,
    used: current.used + 1,
  };
  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function activateLocalCreatorPass(
  planType: '30-day' | 'yearly',
  now: Date = new Date(),
  customStorage?: StorageLike
): DailyUsageQuota {
  const current = loadDailyUsage(now, customStorage);
  const durationDays = planType === 'yearly' ? 365 : 30;
  const proExpiresAt = now.getTime() + durationDays * 24 * 60 * 60 * 1000;
  const next: DailyUsageQuota = {
    ...current,
    plan: 'creator-pass-30d',
    planTier: planType,
    proExpiresAt,
  };
  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function resetLocalCreatorPass(
  now: Date = new Date(),
  customStorage?: StorageLike
): DailyUsageQuota {
  const todayIST = getISTDateKey(now);
  const next: DailyUsageQuota = {
    dateKeyIST: todayIST,
    used: 0,
    limit: FREE_DAILY_LIMIT,
    plan: 'free',
  };
  const storage = resolveStorage(customStorage);
  if (storage) {
    storage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export const INSTALL_BANNER_DISMISSED_KEY = 'packpost_install_banner_dismissed_v1';

export function isInstallBannerDismissed(customStorage?: StorageLike): boolean {
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    return storage.getItem(INSTALL_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markInstallBannerDismissed(customStorage?: StorageLike): void {
  const storage = resolveStorage(customStorage);
  if (!storage) return;
  try {
    storage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function shouldShowInstallBanner(params: {
  hasGeneratedFirstPack: boolean;
  isInstalled: boolean;
  dismissed: boolean;
}): boolean {
  return params.hasGeneratedFirstPack && !params.isInstalled && !params.dismissed;
}
