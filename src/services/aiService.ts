import {
  CompressedImageAsset,
  CoverAspectRatio,
  CreatorVoiceProfile,
  FRAME_SLOT_LABELS,
  GOALS,
  GoalId,
  PLATFORMS,
  PlatformId,
  RegionalAdaptation,
  RegionalLanguage,
  UploadPack,
  UploadTiming,
} from '../types/packpost';
import { getEffectiveNicheLabel } from '../utils/storage';
import { getCurrentISTContext } from '../utils/istTime';
import { normalizeUploadTiming } from '../utils/istTimerHelper';
import { normalizeTrialReelHooks, parseJSONSafely } from '../utils/trialReels';
import { generateProceduralStudioBackdrop } from '../utils/studioBackdrop';

export interface GeneratePackAIInput {
  platform: PlatformId;
  topic: string;
  goal: GoalId;
  voice: CreatorVoiceProfile;
  frames: (CompressedImageAsset | null)[];
  videoAudioBase64?: string | null;
  videoAudioMimeType?: string | null;
  enableTrialReelsAB?: boolean;
  enableYouTubeAB?: boolean;
}

export interface TimingCheckAIInput {
  platform: PlatformId;
  topic?: string;
  voice: CreatorVoiceProfile;
}

export interface RegionalAdaptInput {
  targetLanguage: RegionalLanguage;
  pack: UploadPack;
}

export interface CoverBackgroundResult {
  imageUrl: string;
  isFallback: boolean;
  notice?: string;
}

interface GenerateAPIResponse {
  audioSummary?: string;
  uploadNowScore?: number;
  uploadNowVerdict?: string;
  recommendedSlotISO?: string;
  displayTimeIST?: string;
  timingReason?: string;
  backupSlotIST?: string;
  shortCaption?: string;
  storyCaption?: string;
  pinnedComment?: string;
  seoKeywords?: string[];
  hashtags?: string[];
  thumbnailHooks?: string[];
  audioSearchTerms?: string[];
  bestFrameIndex?: number;
  recommendedTemplate?: string;
  dmTriggerKeyword?: string;
  dmCaptionCTA?: string;
  dmReplyTemplate?: string;
  trialHooks?: string[];
  trialReelHooks?: string[];
  prePostChecklist?: string[];
  error?: string;
}

interface TimingAPIResponse {
  uploadTiming: UploadTiming;
  error?: string;
}

interface RegionalAPIResponse {
  localizedHook?: string;
  localizedCaption?: string;
  localizedCoverText?: string;
  adaptation?: RegionalAdaptation;
  error?: string;
}

interface GenerateImageAPIResponse {
  imageUrl?: string;
  error?: string;
}

const STUDIO_FALLBACK_NOTICE =
  'AI image quota unavailable on free key — applied Studio Backdrop instead.';

/**
 * Calls server-side /api/generate proxy (gemini-3.5-flash-lite) with compressed 512px frames,
 * flat Comment-to-DM Funnel fields, DM Shares goal handling, and flat trialHooks array.
 */
export async function generateUploadPackWithAI(
  input: GeneratePackAIInput
): Promise<UploadPack> {
  const topic = input.topic.trim();
  const nicheLabel = getEffectiveNicheLabel(input.voice);
  const platformMeta = PLATFORMS.find((p) => p.id === input.platform) ?? PLATFORMS[0];
  const goalMeta = GOALS.find((g) => g.id === input.goal) ?? GOALS[0];
  const istContext = getCurrentISTContext(new Date());

  const framePayloads = input.frames
    .map((asset, idx) =>
      asset
        ? {
            slotLabel: FRAME_SLOT_LABELS[idx] ?? `Frame ${idx + 1}`,
            mimeType: 'image/jpeg',
            base64: asset.compressedBase64,
          }
        : null
    )
    .filter(
      (item): item is { slotLabel: string; mimeType: string; base64: string } =>
        item !== null
    );

  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: input.platform,
      platformLabel: platformMeta.label,
      topic,
      goal: input.goal,
      goalLabel: goalMeta.label,
      voice: {
        nicheLabel,
        language: input.voice.language,
        tone: input.voice.tone,
        defaultCta: input.voice.defaultCta.trim() || 'Follow for daily creator breakdowns',
      },
      frames: framePayloads,
      videoAudioBase64: input.videoAudioBase64 || null,
      videoAudioMimeType: input.videoAudioMimeType || null,
      istContext,
      enableTrialReelsAB: Boolean(input.enableTrialReelsAB),
      enableYouTubeAB: Boolean(input.enableYouTubeAB),
    }),
  });

  const rawBody = await response.text();
  let data: Partial<GenerateAPIResponse> = {};

  try {
    data = parseJSONSafely<Partial<GenerateAPIResponse>>(rawBody);
  } catch (parseErr) {
    const parseMessage =
      parseErr instanceof Error ? parseErr.message : 'Failed to parse AI response JSON.';
    console.error('[PackPost] generateUploadPackWithAI parse error:', parseMessage);
    if (!response.ok) {
      throw new Error(rawBody.trim() || `Failed to generate Upload Pack (HTTP ${response.status}).`);
    }
    throw new Error(parseMessage);
  }

  if (!response.ok || !data.shortCaption) {
    throw new Error(data.error || `Failed to generate Upload Pack (HTTP ${response.status}).`);
  }

  const uploadTiming = normalizeUploadTiming(
    {
      uploadNowScore: data.uploadNowScore,
      uploadNowVerdict: data.uploadNowVerdict,
      recommendedSlotISO: data.recommendedSlotISO,
      displayTimeIST: data.displayTimeIST,
      reason: data.timingReason,
      backupSlotIST: data.backupSlotIST,
    },
    Date.now()
  );

  const captions = {
    shortHook: data.shortCaption ?? topic,
    story: data.storyCaption ?? '',
    questionHook: '',
  };

  const autoCoverPlan = {
    bestFrameIndex:
      typeof data.bestFrameIndex === 'number'
        ? Math.max(0, Math.min(3, data.bestFrameIndex))
        : 0,
    recommendedTemplate: (data.recommendedTemplate as any) || 'dark-bottom-fade',
    recommendedAccentColor: '#C4F82A' as const,
    aiImagePrompt: `Cinematic professional cover background for ${topic}`,
  };

  const dmTriggerKeyword =
    String(data.dmTriggerKeyword || 'GUIDE')
      .trim()
      .toUpperCase() || 'GUIDE';
  const dmCaptionCTA =
    String(data.dmCaptionCTA || '').trim() ||
    `Comment "${dmTriggerKeyword}" and I'll DM you the exact breakdown.`;
  const dmReplyTemplate =
    String(data.dmReplyTemplate || '').trim() ||
    `Hey! Thanks for commenting ${dmTriggerKeyword} — here is the full breakdown for ${topic.slice(0, 60)}.`;

  const trialHooks = input.enableTrialReelsAB
    ? normalizeTrialReelHooks(data.trialHooks ?? data.trialReelHooks)
    : [];

  return {
    id: `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    platform: input.platform,
    topic,
    goal: input.goal,
    createdAt: new Date().toISOString(),
    voiceSnapshot: {
      nicheLabel,
      language: input.voice.language,
      tone: input.voice.tone,
    },
    uploadTiming,
    captions,
    seoKeywords: Array.isArray(data.seoKeywords) ? data.seoKeywords : [],
    hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
    thumbnailHooks:
      Array.isArray(data.thumbnailHooks) && data.thumbnailHooks.length > 0
        ? data.thumbnailHooks
        : [topic.slice(0, 28).toUpperCase()],
    pinnedComment: data.pinnedComment || '',
    dmTriggerKeyword,
    dmCaptionCTA,
    dmReplyTemplate,
    dmFunnel: {
      triggerKeyword: dmTriggerKeyword,
      captionCTA: dmCaptionCTA,
      dmReplyTemplate,
    },
    audioSuggestions: {
      mood: data.audioSummary || 'Clean rhythmic beat',
      bpmRange: '95–115 BPM',
      searchTerms: Array.isArray(data.audioSearchTerms) ? data.audioSearchTerms : [],
    },
    audioSummary: data.audioSummary,
    autoCoverPlan,
    bestTimeIST: uploadTiming.displayTimeIST,
    trialHooks,
    prePostChecklist:
      Array.isArray(data.prePostChecklist) && data.prePostChecklist.length > 0
        ? data.prePostChecklist
        : [
            'Keep cover text inside the 4:5 Instagram profile grid safe zone',
            'Hook motion starts inside the first 1.2 seconds',
            'Enable Upload at Highest Quality in platform settings',
          ],
  };
}

/**
 * Generates a clean, photorealistic, text-free AI cover background via server-side /api/generate-image
 * (gemini-3.1-flash-image-preview). Falls back gracefully to a sleek procedural HTML5 Canvas
 * studio backdrop if image quota is unavailable on a free key or any API error occurs.
 */
export async function generateCoverBackground(
  topic: string,
  niche: string,
  aspectRatio: CoverAspectRatio
): Promise<CoverBackgroundResult> {
  try {
    const response = await fetch('/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: topic.trim() || 'modern creator studio backdrop',
        niche: niche.trim() || 'Creator',
        aspectRatio,
      }),
    });

    const rawBody = await response.text();
    let data: Partial<GenerateImageAPIResponse> = {};
    try {
      data = parseJSONSafely<Partial<GenerateImageAPIResponse>>(rawBody);
    } catch {
      data = {};
    }

    if (response.ok && typeof data.imageUrl === 'string' && data.imageUrl.startsWith('data:image/')) {
      return {
        imageUrl: data.imageUrl,
        isFallback: false,
      };
    }
  } catch {
    // Gracefully fall through to procedural studio backdrop
  }

  const fallbackDataUrl = generateProceduralStudioBackdrop(topic, niche, aspectRatio);
  return {
    imageUrl: fallbackDataUrl,
    isFallback: true,
    notice: STUDIO_FALLBACK_NOTICE,
  };
}

/**
 * Backwards-compatible wrapper returning a cover background URL directly.
 */
export async function generateFreshAICoverImage(prompt: string): Promise<string> {
  const res = await generateCoverBackground(prompt, 'Creator', '9:16');
  return res.imageUrl;
}

/**
 * Fast text-only "Kab Upload Karun?" timing check via server-side /api/timing-check.
 */
export async function checkBestUploadTimingWithAI(
  input: TimingCheckAIInput
): Promise<UploadTiming> {
  const nicheLabel = getEffectiveNicheLabel(input.voice);
  const platformMeta = PLATFORMS.find((p) => p.id === input.platform) ?? PLATFORMS[0];
  const istContext = getCurrentISTContext(new Date());

  const response = await fetch('/api/timing-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: input.platform,
      platformLabel: platformMeta.label,
      topic: input.topic?.trim() || '',
      voice: {
        nicheLabel,
        language: input.voice.language,
        tone: input.voice.tone,
        defaultCta: input.voice.defaultCta,
      },
      istContext,
    }),
  });

  const rawBody = await response.text();
  let data: Partial<TimingAPIResponse> = {};
  try {
    data = parseJSONSafely<Partial<TimingAPIResponse>>(rawBody);
  } catch (parseErr) {
    if (!response.ok) {
      throw new Error(rawBody.trim() || `Failed to check upload timing (HTTP ${response.status}).`);
    }
    throw new Error(
      parseErr instanceof Error ? parseErr.message : 'Failed to parse upload timing response.'
    );
  }

  if (!response.ok || !data.uploadTiming) {
    throw new Error(data.error || `Failed to check upload timing (HTTP ${response.status}).`);
  }

  return normalizeUploadTiming(data.uploadTiming, Date.now());
}

/**
 * Localizes hook, caption, and cover text into everyday spoken Hindi, Marathi, Tamil, Telugu,
 * Bengali, or Kannada using gemini-3.5-flash-lite with strict JSON schema & safe Unicode parsing.
 */
export async function adaptToRegionalLanguage(
  caption: string,
  hook: string,
  coverText: string,
  targetLanguage: RegionalLanguage,
  options?: { platformLabel?: string; tone?: string }
): Promise<RegionalAdaptation> {
  const response = await fetch('/api/regional-adapt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetLanguage,
      caption,
      hook,
      coverText,
      platformLabel: options?.platformLabel || 'Instagram Reels',
      tone: options?.tone || 'Raw & Direct',
    }),
  });

  const rawBody = await response.text();
  let data: Partial<RegionalAPIResponse> = {};

  try {
    data = parseJSONSafely<Partial<RegionalAPIResponse>>(rawBody);
  } catch (parseErr) {
    if (!response.ok) {
      throw new Error(
        rawBody.trim() || `Failed to adapt caption to ${targetLanguage} (HTTP ${response.status}).`
      );
    }
    throw new Error(
      parseErr instanceof Error
        ? parseErr.message
        : `Invalid response while adapting to ${targetLanguage}.`
    );
  }

  const localizedHook = String(
    data.localizedHook || data.adaptation?.localizedHook || data.adaptation?.shortHook || ''
  ).trim();
  const localizedCaption = String(
    data.localizedCaption || data.adaptation?.localizedCaption || data.adaptation?.story || ''
  ).trim();
  const localizedCoverText = String(
    data.localizedCoverText ||
      data.adaptation?.localizedCoverText ||
      data.adaptation?.thumbnailHook ||
      ''
  ).trim();

  if (!response.ok || (!localizedHook && !localizedCaption)) {
    throw new Error(
      data.error || `Failed to adapt caption to ${targetLanguage} (HTTP ${response.status}).`
    );
  }

  return {
    language: targetLanguage,
    localizedHook,
    localizedCaption,
    localizedCoverText,
    shortHook: localizedHook,
    story: localizedCaption,
    questionHook: '',
    thumbnailHook: localizedCoverText,
  };
}

/**
 * Pack-level helper delegating cleanly to adaptToRegionalLanguage().
 */
export async function adaptPackToRegionalLanguage(
  input: RegionalAdaptInput
): Promise<RegionalAdaptation> {
  const platformMeta =
    PLATFORMS.find((p) => p.id === input.pack.platform) ?? PLATFORMS[0];
  return adaptToRegionalLanguage(
    input.pack.captions.story || input.pack.captions.shortHook,
    input.pack.captions.shortHook,
    input.pack.thumbnailHooks[0] ?? '',
    input.targetLanguage,
    {
      platformLabel: platformMeta.label,
      tone: input.pack.voiceSnapshot.tone,
    }
  );
}
