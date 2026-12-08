export type TabId = 'create' | 'cover' | 'history' | 'voice';

export type PlatformId =
  | 'instagram-reels'
  | 'instagram-photo'
  | 'youtube-shorts'
  | 'youtube-video'
  | 'facebook-reels';

export type GoalId =
  | 'maximize-reach'
  | 'drive-comments'
  | 'get-saves'
  | 'dm-shares';

export type PresetNiche =
  | 'Fitness'
  | 'Tech'
  | 'Vlog'
  | 'Education'
  | 'Finance'
  | 'Comedy'
  | 'Lifestyle'
  | 'Custom';

export type LanguageId = 'Natural Hinglish' | 'Hindi (Devanagari)' | 'Simple English';

export type ToneId = 'Raw & Direct' | 'Storytelling' | 'High-Energy' | 'Educational';

export type RegionalLanguage =
  | 'Hindi'
  | 'Marathi'
  | 'Tamil'
  | 'Telugu'
  | 'Bengali'
  | 'Kannada';

export const REGIONAL_LANGUAGES: readonly RegionalLanguage[] = [
  'Hindi',
  'Marathi',
  'Tamil',
  'Telugu',
  'Bengali',
  'Kannada',
] as const;

export interface CreatorVoiceProfile {
  niche: PresetNiche;
  customNiche: string;
  language: LanguageId;
  tone: ToneId;
  defaultCta: string;
  updatedAt: string;
}

export interface CompressedImageAsset {
  id: string;
  fileName: string;
  mimeType: string;
  /** Original full-resolution object URL kept in memory only for Cover Studio Canvas export. */
  originalUrl: string;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  /** Compressed JPEG (max 512px width, 0.70 quality) kept in memory only for fast Gemini calls. */
  compressedDataUrl: string;
  /** Raw base64 payload (no data URI prefix) ready for Gemini inlineData parts. */
  compressedBase64: string;
  compressedBlob: Blob;
  compressedWidth: number;
  compressedHeight: number;
  compressedBytes: number;
}

export const MAX_UPLOAD_FRAMES = 4;

export const FRAME_SLOT_LABELS: readonly string[] = [
  'Frame 1 (Hook)',
  'Frame 2',
  'Frame 3',
  'Frame 4 (Result)',
] as const;

export interface UploadTiming {
  uploadNowScore: number;
  uploadNowVerdict: string;
  recommendedSlotISO: string;
  displayTimeIST: string;
  reason: string;
  backupSlotIST: string;
}

export interface ISTTimeContext {
  currentDate: string;
  currentDayOfWeek: string;
  currentTime12h: string;
  currentTime24h: string;
  currentISO: string;
  timezone: 'Asia/Kolkata';
}

export interface PackCaptions {
  shortHook: string;
  story: string;
  questionHook: string;
}

export interface DMFunnel {
  triggerKeyword: string;
  captionCTA: string;
  dmReplyTemplate: string;
}

export interface AudioSuggestions {
  mood: string;
  bpmRange: string;
  searchTerms: string[];
}

export interface TrialReelHook {
  angle: 'Result-First' | 'Provocative' | 'Relatable';
  openingLine: string;
  onScreenText: string;
}

export interface YouTubeABVariant {
  angle: 'Experiment' | 'Warning' | 'Transformation';
  title: string;
  thumbnailText: string;
  visualConcept: string;
}

export interface RegionalAdaptation {
  language: RegionalLanguage;
  localizedHook: string;
  localizedCaption: string;
  localizedCoverText: string;
  shortHook: string;
  story: string;
  questionHook: string;
  thumbnailHook: string;
}

export interface UploadPack {
  id: string;
  platform: PlatformId;
  topic: string;
  goal: GoalId;
  createdAt: string;
  voiceSnapshot: {
    nicheLabel: string;
    language: LanguageId;
    tone: ToneId;
  };
  uploadTiming: UploadTiming;
  captions: PackCaptions;
  seoKeywords: string[];
  hashtags: string[];
  thumbnailHooks: string[];
  pinnedComment: string;
  dmTriggerKeyword: string;
  dmCaptionCTA: string;
  dmReplyTemplate: string;
  dmFunnel?: DMFunnel;
  audioSuggestions: AudioSuggestions;
  audioSummary?: string;
  autoCoverPlan?: {
    bestFrameIndex: number;
    recommendedTemplate: CoverTemplateId;
    recommendedAccentColor: CoverAccentHex;
    aiImagePrompt: string;
  };
  bestTimeIST?: string;
  trialHooks: string[];
  trialReelHooks?: string[];
  youtubeABMatrix?: YouTubeABVariant[];
  prePostChecklist: string[];
  regionalAdapt?: RegionalAdaptation;
}

export type CoverAspectRatio = '9:16' | '16:9';

export type CoverTemplateId =
  | 'dark-bottom-fade'
  | 'raw-bw-studio'
  | 'top-signal-pill'
  | 'cinematic-center'
  | 'editorial-minimal';

export type CoverFontId = 'Anton' | 'Bebas Neue' | 'Montserrat';

export type CoverAccentHex = '#FAFAFA' | '#C4F82A' | '#FACC15' | '#EF4444';

export interface CoverStudioSettings {
  headline: string;
  signalLabel: string;
  aspectRatio: CoverAspectRatio;
  template: CoverTemplateId;
  fontFamily: CoverFontId;
  fontSize: number; // 48 to 140 (scaled to canvas)
  yOffset: number; // -35 to +35 (% of height)
  contrast: number; // 70 to 150 (%)
  brightness: number; // 65 to 135 (%)
  gradientOpacity: number; // 15 to 90 (%)
  accentColor: CoverAccentHex;
  show45SafeZone: boolean;
}

export interface DailyUsageQuota {
  dateKeyIST: string;
  used: number;
  limit: number;
  plan: 'free' | 'creator-pass-30d';
  planTier?: '30-day' | 'yearly';
  proExpiresAt?: number;
}

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  shortLabel: string;
  defaultAspect: CoverAspectRatio;
  idealLength: string;
  shortHookCharLimit: number;
}

export const PLATFORMS: PlatformMeta[] = [
  {
    id: 'instagram-reels',
    label: 'Instagram Reels',
    shortLabel: 'IG Reels',
    defaultAspect: '9:16',
    idealLength: '7–30s vertical',
    shortHookCharLimit: 80,
  },
  {
    id: 'instagram-photo',
    label: 'Instagram Photo',
    shortLabel: 'IG Photo',
    defaultAspect: '9:16',
    idealLength: '4:5 portrait feed',
    shortHookCharLimit: 80,
  },
  {
    id: 'youtube-shorts',
    label: 'YouTube Shorts',
    shortLabel: 'YT Shorts',
    defaultAspect: '9:16',
    idealLength: 'Under 60s vertical',
    shortHookCharLimit: 60,
  },
  {
    id: 'youtube-video',
    label: 'YouTube Video',
    shortLabel: 'YT Video',
    defaultAspect: '16:9',
    idealLength: '16:9 widescreen',
    shortHookCharLimit: 60,
  },
  {
    id: 'facebook-reels',
    label: 'Facebook Reels',
    shortLabel: 'FB Reels',
    defaultAspect: '9:16',
    idealLength: '15–45s vertical',
    shortHookCharLimit: 80,
  },
];

export const GOALS: { id: GoalId; label: string; hint: string }[] = [
  { id: 'maximize-reach', label: 'Maximize Reach', hint: 'Broad scroll-stopper' },
  { id: 'drive-comments', label: 'Drive Comments', hint: 'Opinion & debate' },
  { id: 'get-saves', label: 'Get Saves', hint: 'Reference checklist' },
  { id: 'dm-shares', label: 'DM Shares (Sends)', hint: 'Relatable send-to-friend' },
];

export const PRESET_NICHES: PresetNiche[] = [
  'Fitness',
  'Tech',
  'Vlog',
  'Education',
  'Finance',
  'Comedy',
  'Lifestyle',
  'Custom',
];

export const LANGUAGES: { id: LanguageId; sample: string }[] = [
  { id: 'Natural Hinglish', sample: 'Bhai seedhi baat, ye ek setting pura frame badal degi.' },
  { id: 'Hindi (Devanagari)', sample: 'सीधी बात, यह एक बदलाव आपकी रीच बढ़ा देगा।' },
  { id: 'Simple English', sample: 'Simple tweak, noticeable jump in retention.' },
];

export const TONES: { id: ToneId; summary: string }[] = [
  { id: 'Raw & Direct', summary: 'Zero fluff, punchy first-second truth.' },
  { id: 'Storytelling', summary: 'Personal arc with tension and payoff.' },
  { id: 'High-Energy', summary: 'Fast pacing, bold hooks, momentum.' },
  { id: 'Educational', summary: 'Clear steps, frameworks, save-worthy.' },
];

export const COVER_TEMPLATES: { id: CoverTemplateId; label: string }[] = [
  { id: 'dark-bottom-fade', label: 'Dark Bottom Fade' },
  { id: 'raw-bw-studio', label: 'Raw B&W Studio' },
  { id: 'top-signal-pill', label: 'Top Signal Pill' },
  { id: 'cinematic-center', label: 'Cinematic Center' },
  { id: 'editorial-minimal', label: 'Editorial Minimal' },
];

export const COVER_FONTS: readonly CoverFontId[] = ['Anton', 'Bebas Neue', 'Montserrat'] as const;

export const COVER_ACCENTS: { hex: CoverAccentHex; label: string }[] = [
  { hex: '#FAFAFA', label: 'White' },
  { hex: '#C4F82A', label: 'Electric Lime' },
  { hex: '#FACC15', label: 'Signal Yellow' },
  { hex: '#EF4444', label: 'Alert Red' },
];
