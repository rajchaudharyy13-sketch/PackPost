import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  getCurrentISTContext,
  getISTDateKey,
} from './src/utils/istTime.ts';
import { normalizeUploadTiming } from './src/utils/istTimerHelper.ts';
import admin from 'firebase-admin';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { resolveIntegrationConfig } from './src/utils/previewMode.ts';
import { normalizeTrialReelHooks, parseJSONSafely } from './src/utils/trialReels.ts';
import { handleGenerateImage } from './server-image.ts';

const integrationConfig = resolveIntegrationConfig(process.env);

let firebaseInitialized = false;
try {
  if (integrationConfig.firebaseEnabled) {
    (admin as any).initializeApp({
      credential: (admin as any).credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
      }),
    });
    firebaseInitialized = true;
  }
} catch {
  // Graceful fallback to preview localStorage mode
  firebaseInitialized = false;
}

let razorpayClient: Razorpay | null = null;
try {
  if (integrationConfig.razorpayEnabled) {
    razorpayClient = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID!,
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });
  }
} catch {
  // Graceful fallback to preview payment bypass
  razorpayClient = null;
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expectedSignature);
  const actualBuf = Buffer.from(signature);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

/**
 * Single model constant so PackPost can switch Gemini models in one place anytime
 * (e.g., 'gemini-3.5-flash-lite' -> 'gemini-3.8-flash' or 'gemini-3.1-flash-lite').
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

const BANNED_HASHTAGS = new Set([
  '#fyp',
  '#foryou',
  '#foryoupage',
  '#viral',
  '#trending',
  '#explorepage',
  '#explore',
  '#reelsviral',
  '#reelsinstagram',
  '#instagood',
]);

const ANTI_AI_SLOP_SYSTEM_INSTRUCTION = [
  'You are PackPost AI, a sharp Indian social media packaging strategist for Instagram, YouTube, and Facebook creators. Your job is to write raw, scroll-stopping, high-retention hooks, captions, SEO keywords, pinned comments, and 2-to-4-word cover titles that sound 100% written by a real human creator.',
  '',
  'STRICT VOICE & STYLE RULES:',
  '1. ZERO AI SLOP: Strictly ban these words and phrases: "unleash", "elevate", "dive into", "game-changer", "buckle up", "secret sauce", "transform your journey", "in today\'s fast-paced world", "crush your goals", "unlock your potential", "let\'s gooo", "drop a fire emoji".',
  '2. NATURAL HINGLISH: Write conversational Roman Hindi + everyday English exactly how Indian youth and creators actually speak (e.g., "bhai", "sach batau toh", "log bolte hain", "seedhi baat", "ek cheez notice ki"). Never force heavy textbook Hindi words into casual Hinglish.',
  '3. PLATFORM LIMITS:',
  '- Instagram Reels / Posts: First line (shortHook) MUST be under 80 characters (before the "...more" fold). Use short line breaks.',
  '- YouTube Shorts / Long-Form: Title/hook (shortHook) MUST be under 60 characters for mobile readability.',
  '- Hashtags: STRICTLY 3 to 5 targeted niche hashtags only. NEVER output #fyp, #viral, #trending, #explorepage, #reelsinstagram, or #instagood.',
  '4. EMOJI DISCIPLINE: Maximum 0 to 2 emojis per caption. Raw, clean text outperforms emoji clutter.',
  '5. SEO WEAVING: Naturally include 1 to 2 real search phrases inside the first two lines so Instagram Search and Google index the post.',
  '6. DM-SHAREABILITY: When Goal is "DM Shares (Sends)", write hooks that make someone immediately forward the post to a friend.',
  '7. MULTI-FRAME VISION: When multiple storyboard frames are provided, inspect ALL frames in order from Frame 1 (Hook) through Frame 4 (Result) so hooks, captions, thumbnail titles, and checklist reflect the real visual progression.',
  '',
  'FEW-SHOT REFERENCE EXAMPLES (MATCH THIS EXACT TONE & PUNCHINESS):',
  '[Example 1 — Fitness / Natural Lifting | IG Reels | Reach]',
  'Topic: 50kg bodyweight 135kg deadlift PR, raw gym clip',
  '- shortHook: "50 kg bodyweight pe 135 kg deadlift. No belt hype, sirf 2 saal ka kaam."',
  '- story: "Log pehle bolte the patla hai, heavy mat utha.\\n\\nAaj wahi 2.7x bodyweight pull clean lock hua hai.\\nNatural strength time leti hai — shortcuts nahi.\\n\\nApna current bodyweight aur best deadlift comment karo."',
  '- questionHook: "Natural lifting mein kya zyada matter karta hai — genetics ya 2 saal ki daily consistency?"',
  '- pinnedComment: "Form kaisa laga honestly batao — next target 145 kg rakhu ya squat 100 kg pehle?"',
  '- thumbnailHooks: ["2.7x BODYWEIGHT PULL", "50KG VS 135KG", "RAW NATURAL PR"]',
  '- hashtags: ["#naturalbodybuildingindia", "#deadliftpr", "#indianpowerlifting", "#gymmotivationhindi"]',
  '',
  '[Example 2 — Tech / Phone Review | YT Shorts | Comments]',
  'Topic: 30 days using a ₹25k budget phone, battery drains fast on 5G',
  '- shortHook: "₹25,000 ka phone 30 din chalaya — 5G battery reality check."',
  '- story: "Spec sheet dekh ke mat khareedna.\\n\\nCamera mast hai, display smooth hai, par outdoor 5G pe shaam 5 baje charger dhoondhna padta hai.\\nAgar din bhar bahar rehte ho toh ye deal-breaker hai."',
  '- questionHook: "₹25k budget mein tum camera choose karoge ya 2 din chalne wali battery?"',
  '',
  'Always follow the exact JSON schema and Asia/Kolkata (+05:30) IST timing rules.',
].join('\n');

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const uploadTimingSchema = {
  type: Type.OBJECT,
  properties: {
    uploadNowScore: {
      type: Type.NUMBER,
      description: 'Integer rating from 1 to 10 for posting right now in IST.',
    },
    uploadNowVerdict: {
      type: Type.STRING,
      description: 'Crisp Hinglish or selected-language verdict about posting right now.',
    },
    recommendedSlotISO: {
      type: Type.STRING,
      description:
        'Strictly future ISO-8601 timestamp with +05:30 offset that is ALWAYS after the current IST time.',
    },
    displayTimeIST: {
      type: Type.STRING,
      description: 'Human-friendly IST label like "Today, 7:30 PM IST" or "Tomorrow, 8:00 AM IST".',
    },
    reason: {
      type: Type.STRING,
      description: '1 short crisp line explaining why this slot fits niche, day, and platform.',
    },
    backupSlotIST: {
      type: Type.STRING,
      description: 'Next best alternative IST time slot.',
    },
  },
  required: [
    'uploadNowScore',
    'uploadNowVerdict',
    'recommendedSlotISO',
    'displayTimeIST',
    'reason',
    'backupSlotIST',
  ],
};

function buildPackResponseSchema(includeTrialReels = false) {
  const properties: Record<string, unknown> = {
    audioSummary: { type: Type.STRING, description: '1 short line of what was spoken/seen in the Reel' },
    uploadNowScore: { type: Type.NUMBER, description: 'Number from 1 to 10' },
    uploadNowVerdict: { type: Type.STRING, description: '1 short Hinglish/selected-language line' },
    recommendedSlotISO: { type: Type.STRING, description: 'Future ISO timestamp with +05:30 IST offset' },
    displayTimeIST: { type: Type.STRING, description: 'e.g., Today, 7:30 PM IST' },
    timingReason: { type: Type.STRING, description: '1 crisp line explaining timing' },
    shortCaption: { type: Type.STRING, description: 'Punchy hook under 80 chars + 1 line' },
    storyCaption: { type: Type.STRING, description: '3 to 4 natural lines with line breaks' },
    pinnedComment: { type: Type.STRING, description: '1 engaging first comment' },
    seoKeywords: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Array of 5 natural search phrases' },
    hashtags: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Array of 4 to 5 niche hashtags, NO #fyp or #viral' },
    thumbnailHooks: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Array of 3 bold 2-to-4 word cover titles' },
    audioSearchTerms: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Array of 3 music/audio search terms for IG/YT' },
    bestFrameIndex: { type: Type.NUMBER, description: '0, 1, 2, or 3' },
    recommendedTemplate: { type: Type.STRING, description: 'Dark Bottom Fade | Raw B&W Studio | Top Signal Pill | Cinematic Center' },
    dmTriggerKeyword: { type: Type.STRING, description: '1 uppercase keyword like PACK, DIET, LINK, GUIDE' },
    dmCaptionCTA: { type: Type.STRING, description: '1 punchy line for the end of the caption, e.g., Comment "LINK" and I will DM you the exact setup' },
    dmReplyTemplate: { type: Type.STRING, description: 'Ready-to-paste friendly Hinglish/selected-language DM reply' },
    trialHooks: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: includeTrialReels
        ? 'Array of 3 strings formatted cleanly as: "Result-First: <opening hook> | On-Screen: <3-word text>", "Provocative: <opening hook> | On-Screen: <3-word text>", "Relatable: <opening hook> | On-Screen: <3-word text>"'
        : 'Empty array [] when Trial Reels Mode is OFF',
    },
  };

  return {
    type: Type.OBJECT,
    properties,
    required: [
      'audioSummary',
      'uploadNowScore',
      'uploadNowVerdict',
      'recommendedSlotISO',
      'displayTimeIST',
      'timingReason',
      'shortCaption',
      'storyCaption',
      'pinnedComment',
      'seoKeywords',
      'hashtags',
      'thumbnailHooks',
      'audioSearchTerms',
      'bestFrameIndex',
      'recommendedTemplate',
      'dmTriggerKeyword',
      'dmCaptionCTA',
      'dmReplyTemplate',
      'trialHooks',
    ],
  };
}

const regionalAdaptSchema = {
  type: Type.OBJECT,
  properties: {
    localizedHook: {
      type: Type.STRING,
      description: 'Natural everyday spoken localized hook in native Unicode script.',
    },
    localizedCaption: {
      type: Type.STRING,
      description: 'Natural everyday spoken localized caption in native Unicode script with clean line breaks.',
    },
    localizedCoverText: {
      type: Type.STRING,
      description: 'Punchy 2 to 4 short words localized cover title.',
    },
  },
  required: ['localizedHook', 'localizedCaption', 'localizedCoverText'],
};

interface FramePayload {
  slotLabel: string;
  mimeType: string;
  base64: string;
}

interface VoicePayload {
  nicheLabel: string;
  language: string;
  tone: string;
  defaultCta: string;
}

interface ISTPayload {
  currentDate: string;
  currentDayOfWeek: string;
  currentTime12h: string;
  currentTime24h: string;
  currentISO: string;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (attempt < maxAttempts && (!status || status >= 500)) {
        await new Promise((r) => setTimeout(r, 550 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const status = Number((err as { status?: number })?.status) || 500;
  let rawMessage = err instanceof Error ? err.message : 'Gemini request failed.';

  // Extract clean nested message if SDK returned stringified JSON error body
  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        rawMessage = parsed.error.message;
      }
    } catch {
      // Keep original message
    }
  }

  if (
    status === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      message: 'Invalid or unauthorized Gemini API key. Check Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini quota limit reached. Try again shortly or upgrade your key in Settings > Secrets.',
    };
  }
  if (status === 503 || rawMessage.includes('high demand') || rawMessage.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'Gemini is briefly busy right now — tap again in a few seconds.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

function sanitizeHashtags(rawTags: unknown, topic: string, niche: string): string[] {
  const list = Array.isArray(rawTags) ? rawTags.map((t) => String(t).trim()).filter(Boolean) : [];
  const cleaned = list
    .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`))
    .filter((t) => !BANNED_HASHTAGS.has(t.toLowerCase()));
  const unique = Array.from(new Set(cleaned));
  if (unique.length > 0) return unique.slice(0, 5);

  const topicSlug = topic.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 14);
  const nicheSlug = niche.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 14);
  return [
    nicheSlug ? `#${nicheSlug}india` : '#creatorindia',
    topicSlug ? `#${topicSlug}` : '#contentcreator',
    '#creatorsindia',
    '#indiancreators',
  ];
}

function buildMultiFrameParts(frames: FramePayload[], promptText: string) {
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  frames.slice(0, 4).forEach((frame, idx) => {
    const label = frame.slotLabel || `Frame ${idx + 1}`;
    parts.push({ text: `[Visual Storyboard — ${label}]` });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
        data: frame.base64,
      },
    });
  });

  parts.push({ text: promptText });
  return parts;
}

async function handleGeneratePack(req: Request, res: Response) {
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets.',
    });
    return;
  }

  const {
    platform,
    platformLabel,
    topic,
    goal,
    goalLabel,
    voice,
    frames = [],
    istContext,
    enableTrialReelsAB = false,
    enableYouTubeAB = false,
  } = req.body as {
    platform?: string;
    platformLabel?: string;
    topic?: string;
    goal?: string;
    goalLabel?: string;
    voice?: VoicePayload;
    frames?: FramePayload[];
    istContext?: ISTPayload;
    enableTrialReelsAB?: boolean;
    enableYouTubeAB?: boolean;
  };

  const trimmedTopic = typeof topic === 'string' ? topic.trim() : '';
  if (trimmedTopic.length < 3) {
    res.status(400).json({ error: 'Topic must be at least 3 characters long.' });
    return;
  }

  // Bypass Firebase Auth & Firestore rate limiting cleanly when Firebase is not configured or set to "test"
  if (firebaseInitialized && !integrationConfig.bypassAuth && (admin as any).apps.length > 0) {
    const authHeader = req.headers.authorization;
    let uid = 'guest_user';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split('Bearer ')[1];
      try {
        const decoded = await (admin as any).auth().verifyIdToken(token);
        uid = decoded.uid;
      } catch {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
        return;
      }
    }

    const dateKey = getISTDateKey(new Date());
    try {
      const db = (admin as any).firestore();
      const userRef = db.collection('users').doc(uid);
      const userDoc = await userRef.get();
      const userData = userDoc.exists ? userDoc.data() : null;

      const now = Date.now();
      const isPro = userData && userData.plan === 'pro' && userData.proExpiresAt && userData.proExpiresAt > now;

      if (isPro) {
        const monthlyCount = (userData?.monthlyCount || 0) + 1;
        if (monthlyCount > 150) {
          res.status(429).json({ error: 'MONTHLYLIMITREACHED' });
          return;
        }
        await userRef.set({ monthlyCount, updatedAt: now }, { merge: true });
      } else {
        const lastReset = userData?.lastResetDate || '';
        let dailyCount = userData?.dailyCount || 0;
        if (lastReset !== dateKey) {
          dailyCount = 0;
        }
        if (dailyCount >= 3) {
          res.status(429).json({ error: 'DAILYLIMITREACHED' });
          return;
        }
        dailyCount += 1;
        await userRef.set({ dailyCount, lastResetDate: dateKey, plan: 'free', updatedAt: now }, { merge: true });
      }
    } catch {
      // Allow generation to continue gracefully if Firestore is temporarily unreachable
    }
  }

  const sanitizedFrames: FramePayload[] = Array.isArray(frames)
    ? frames
        .slice(0, 4)
        .filter(
          (f): f is FramePayload =>
            Boolean(f) && typeof f.base64 === 'string' && f.base64.length > 0
        )
    : [];

  const now = new Date();
  const serverIST = getCurrentISTContext(now);
  const activeIST: ISTPayload =
    istContext && istContext.currentISO ? istContext : serverIST;

  const voiceData: VoicePayload = {
    nicheLabel: voice?.nicheLabel || 'Tech',
    language: voice?.language || 'Natural Hinglish',
    tone: voice?.tone || 'Raw & Direct',
    defaultCta: voice?.defaultCta || 'Follow for daily creator breakdowns',
  };

  const isYT = platform === 'youtube-shorts' || platform === 'youtube-video';
  const shortHookLimit = isYT ? 60 : 80;
  const includeTrialReels = Boolean(enableTrialReelsAB);
  const includeYouTubeAB = Boolean(enableYouTubeAB && isYT);
  const isDMSharesGoal =
    goal === 'dm-shares' ||
    (typeof goalLabel === 'string' && goalLabel.toLowerCase().includes('dm share'));

  const multiFrameGuidance =
    sanitizedFrames.length > 1
      ? `The creator uploaded ${sanitizedFrames.length} sequential storyboard frames (${sanitizedFrames
          .map((f) => f.slotLabel)
          .join(' -> ')}). Analyze the full visual progression from start/hook to final result and ground your hooks, caption, thumbnailHooks, and checklist in real visual details from these frames.`
      : sanitizedFrames.length === 1
        ? `The creator uploaded 1 frame (${sanitizedFrames[0].slotLabel}). Reference the actual scene, expression, text, or lighting visible in this frame.`
        : 'No visual frames uploaded; base output on the topic, platform, goal, and creator voice.';

  const promptText = [
    `Generate a complete pre-upload PackPost bundle for ${platformLabel || platform || 'Instagram Reels'}.`,
    `Topic / Context: "${trimmedTopic}"`,
    `Primary Goal: ${goalLabel || goal || 'Maximize Reach'}`,
    `Creator Voice:`,
    `- Niche: ${voiceData.nicheLabel}`,
    `- Language: ${voiceData.language}`,
    `- Tone: ${voiceData.tone}`,
    `- Default Handle / CTA (include naturally at the end of story): "${voiceData.defaultCta}"`,
    '',
    `Constraints:`,
    `- shortCaption MUST be under ${shortHookLimit} characters.`,
    `- storyCaption MUST be 3 to 5 punchy lines with clean line breaks, 0 to 2 emojis max.`,
    `- seoKeywords: 5 natural Google + IG/YT search phrases.`,
    `- hashtags: STRICTLY 3 to 5 targeted niche hashtags (NEVER #fyp, #viral, #trending, #explorepage).`,
    `- thumbnailHooks: 3 bold 2-to-4 word cover headlines.`,
    `- Comment-to-DM Funnel: ALWAYS output dmTriggerKeyword (1 clean uppercase word like PACK, DIET, LINK, GUIDE), dmCaptionCTA (1 punchy caption line like Comment "LINK" and I'll DM you the exact setup), and dmReplyTemplate (friendly ready-to-paste DM reply in ${voiceData.language}).`,
    isDMSharesGoal
      ? '- DM SHARES GOAL ACTIVE: Write shortCaption, storyCaption, and pinnedComment specifically engineered to make viewers forward this Reel to a friend ("Send this to...", relatable callout to a friend/partner who needs to see this).'
      : '',
    includeTrialReels
      ? '- Trial Reels Mode is ON: Populate trialHooks with EXACTLY 3 flat strings in this format: ["Result-First: <opening hook> | On-Screen: <3-word text>", "Provocative: <opening hook> | On-Screen: <3-word text>", "Relatable: <opening hook> | On-Screen: <3-word text>"].'
      : '- Trial Reels Mode is OFF: Return an empty array [] for trialHooks.',
    includeYouTubeAB
      ? '- Include youtubeABMatrix with 3 angles: Experiment, Warning, Transformation.'
      : '',
    '',
    `Visual Progression: ${multiFrameGuidance}`,
    '',
    `Exact Current Local IST (Asia/Kolkata):`,
    `- Date: ${activeIST.currentDate}`,
    `- Day of Week: ${activeIST.currentDayOfWeek}`,
    `- 24-Hour Time: ${activeIST.currentTime24h} IST (${activeIST.currentTime12h} IST)`,
    `- ISO-8601: ${activeIST.currentISO}`,
    `- recommendedSlotISO MUST be strictly AFTER ${activeIST.currentISO} with +05:30 offset.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await callWithRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts: buildMultiFrameParts(sanitizedFrames, promptText) },
        config: {
          systemInstruction: ANTI_AI_SLOP_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: buildPackResponseSchema(includeTrialReels),
          maxOutputTokens: 2500,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = parseJSONSafely<Record<string, unknown>>(rawText);
    } catch (parseErr) {
      const parseMessage =
        parseErr instanceof Error ? parseErr.message : 'Failed to parse JSON from Gemini.';
      console.error('[PackPost] /api/generate JSON parse error:', parseMessage);
      res.status(502).json({ error: parseMessage });
      return;
    }

    const timing = normalizeUploadTiming(
      {
        uploadNowScore: parsed.uploadNowScore,
        uploadNowVerdict: parsed.uploadNowVerdict,
        recommendedSlotISO: parsed.recommendedSlotISO,
        displayTimeIST: parsed.displayTimeIST,
        reason: parsed.timingReason,
        backupSlotIST: parsed.backupSlotIST,
      },
      now.getTime()
    );

    const trialHooks = includeTrialReels
      ? normalizeTrialReelHooks(parsed.trialHooks ?? parsed.trialReelHooks)
      : [];

    const rawKeyword = String(parsed.dmTriggerKeyword || 'GUIDE')
      .trim()
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 16) || 'GUIDE';
    const dmCaptionCTA =
      String(parsed.dmCaptionCTA || '').trim() ||
      `Comment "${rawKeyword}" and I'll DM you the complete breakdown.`;
    const dmReplyTemplate =
      String(parsed.dmReplyTemplate || '').trim() ||
      `Hey! Thanks for commenting ${rawKeyword} — here's the exact breakdown for ${trimmedTopic.slice(0, 60)}.`;

    res.json({
      audioSummary: String(parsed.audioSummary || ''),
      uploadNowScore: timing.uploadNowScore,
      uploadNowVerdict: timing.uploadNowVerdict,
      recommendedSlotISO: timing.recommendedSlotISO,
      displayTimeIST: timing.displayTimeIST,
      timingReason: timing.reason,
      backupSlotIST: timing.backupSlotIST,
      shortCaption: String(parsed.shortCaption || trimmedTopic).slice(0, 140),
      storyCaption: String(parsed.storyCaption || ''),
      pinnedComment: String(parsed.pinnedComment || ''),
      seoKeywords: Array.isArray(parsed.seoKeywords) ? parsed.seoKeywords.slice(0, 5).map(String) : [],
      hashtags: sanitizeHashtags(parsed.hashtags, trimmedTopic, voiceData.nicheLabel),
      thumbnailHooks: Array.isArray(parsed.thumbnailHooks)
        ? parsed.thumbnailHooks.slice(0, 3).map((h) => String(h).toUpperCase())
        : [trimmedTopic.slice(0, 28).toUpperCase()],
      audioSearchTerms: Array.isArray(parsed.audioSearchTerms) ? parsed.audioSearchTerms.slice(0, 3).map(String) : [],
      bestFrameIndex: typeof parsed.bestFrameIndex === 'number' ? Math.max(0, Math.min(3, Math.round(parsed.bestFrameIndex))) : 0,
      recommendedTemplate: String(parsed.recommendedTemplate || 'dark-bottom-fade'),
      dmTriggerKeyword: rawKeyword,
      dmCaptionCTA,
      dmReplyTemplate,
      trialHooks,
      prePostChecklist: [
        'Keep cover text inside the 4:5 Instagram profile grid safe zone',
        'Hook motion starts inside the first 1.2 seconds',
        'Enable Upload at Highest Quality in platform settings',
      ],
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/runtime-config', (_req: Request, res: Response) => {
    const effectiveFirebaseEnabled = firebaseInitialized && integrationConfig.firebaseEnabled;
    const effectiveRazorpayEnabled = Boolean(razorpayClient) && integrationConfig.razorpayEnabled;
    res.json({
      firebaseEnabled: effectiveFirebaseEnabled,
      razorpayEnabled: effectiveRazorpayEnabled,
      bypassAuth: !effectiveFirebaseEnabled,
      bypassPayments: !effectiveRazorpayEnabled,
      isPreviewMode: !effectiveFirebaseEnabled || !effectiveRazorpayEnabled,
    });
  });

  app.post('/api/generate', handleGeneratePack);
  app.post('/api/generate-pack', handleGeneratePack);
  app.post('/api/generate-image', handleGenerateImage);

  app.post('/api/create-order', async (req: Request, res: Response) => {
    const { planType = '30-day' } = req.body as { planType?: '30-day' | 'yearly' };
    const normalizedPlan: '30-day' | 'yearly' = planType === 'yearly' ? 'yearly' : '30-day';
    const amount = normalizedPlan === 'yearly' ? 69900 : 7900;
    const durationDays = normalizedPlan === 'yearly' ? 365 : 30;
    const proExpiresAt = Date.now() + durationDays * 24 * 60 * 60 * 1000;

    if (!razorpayClient || integrationConfig.bypassPayments) {
      res.json({
        previewBypass: true,
        order_id: `order_preview_${Date.now()}`,
        amount,
        currency: 'INR',
        planType: normalizedPlan,
        proExpiresAt,
      });
      return;
    }

    try {
      const order = await razorpayClient.orders.create({
        amount,
        currency: 'INR',
        receipt: `rcpt_${Date.now()}`,
      });
      res.json({
        previewBypass: false,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        key_id: process.env.RAZORPAY_KEY_ID,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Razorpay order' });
    }
  });

  app.post('/api/verify-payment', async (req: Request, res: Response) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planType } = req.body as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      planType?: '30-day' | 'yearly';
    };

    const normalizedPlan: '30-day' | 'yearly' = planType === 'yearly' ? 'yearly' : '30-day';
    const durationDays = normalizedPlan === 'yearly' ? 365 : 30;
    const proExpiresAt = Date.now() + durationDays * 24 * 60 * 60 * 1000;

    // Preview mode bypass when RAZORPAY_KEY_ID is missing or "test"
    if (!razorpayClient || integrationConfig.bypassPayments) {
      res.json({ success: true, previewBypass: true, planType: normalizedPlan, proExpiresAt });
      return;
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const isValid = verifyRazorpaySignature(
      razorpay_order_id || '',
      razorpay_payment_id || '',
      razorpay_signature || '',
      keySecret
    );

    if (!isValid) {
      res.status(400).json({ success: false, error: 'Invalid payment signature' });
      return;
    }

    if (firebaseInitialized && !integrationConfig.bypassAuth && (admin as any).apps.length > 0) {
      const authHeader = req.headers.authorization;
      let uid = 'guest_user';
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const decoded = await (admin as any).auth().verifyIdToken(authHeader.split('Bearer ')[1]);
          uid = decoded.uid;
        } catch {
          // fallback
        }
      }

      try {
        const db = (admin as any).firestore();
        await db.collection('users').doc(uid).set(
          {
            plan: 'pro',
            proExpiresAt,
            lastPaymentId: razorpay_payment_id,
            updatedAt: Date.now(),
          },
          { merge: true }
        );
      } catch {
        // fallback
      }
    }

    res.json({ success: true, previewBypass: false, planType: normalizedPlan, proExpiresAt });
  });

  app.post('/api/razorpay-webhook', async (req: Request, res: Response) => {
    const event = req.body?.event;
    if (event === 'payment.captured') {
      const payment = req.body?.payload?.payment?.entity;
      const paymentId = payment?.id;
      const notes = payment?.notes || {};
      const uid = notes?.uid || 'guest_user';
      const durationDays = notes?.planType === 'yearly' ? 365 : 30;
      const proExpiresAt = Date.now() + durationDays * 24 * 60 * 60 * 1000;

      if (firebaseInitialized && (admin as any).apps.length > 0 && paymentId) {
        try {
          const db = (admin as any).firestore();
          await db.collection('users').doc(uid).set(
            {
              plan: 'pro',
              proExpiresAt,
              lastPaymentId: paymentId,
              updatedAt: Date.now(),
            },
            { merge: true }
          );
        } catch {
          // fallback
        }
      }
    }
    res.json({ status: 'ok' });
  });

  app.post('/api/timing-check', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets.',
      });
      return;
    }

    const { platform, platformLabel, topic, voice, istContext } = req.body as {
      platform?: string;
      platformLabel?: string;
      topic?: string;
      voice?: VoicePayload;
      istContext?: ISTPayload;
    };

    const now = new Date();
    const activeIST: ISTPayload =
      istContext && istContext.currentISO ? istContext : getCurrentISTContext(now);

    const voiceData: VoicePayload = {
      nicheLabel: voice?.nicheLabel || 'Tech',
      language: voice?.language || 'Natural Hinglish',
      tone: voice?.tone || 'Raw & Direct',
      defaultCta: voice?.defaultCta || '',
    };

    const promptText = [
      `Quick "Kab Upload Karun?" timing check for an Indian creator.`,
      `Platform: ${platformLabel || platform || 'Instagram Reels'}`,
      `Creator Niche: ${voiceData.nicheLabel}`,
      `Language for uploadNowVerdict: ${voiceData.language}`,
      topic?.trim() ? `Optional Topic: "${topic.trim()}"` : 'Topic: General upload in this niche',
      '',
      `Exact Current Local IST (Asia/Kolkata):`,
      `- Date: ${activeIST.currentDate}`,
      `- Day of Week: ${activeIST.currentDayOfWeek}`,
      `- 24-Hour Time: ${activeIST.currentTime24h} IST (${activeIST.currentTime12h} IST)`,
      `- Current IST ISO-8601: ${activeIST.currentISO}`,
      '',
      `Return uploadTiming JSON with recommendedSlotISO strictly AFTER ${activeIST.currentISO} (+05:30 offset).`,
    ].join('\n');

    try {
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: promptText,
          config: {
            systemInstruction: ANTI_AI_SLOP_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: uploadTimingSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Timing engine returned an empty response.' });
        return;
      }

      const parsed = parseJSONSafely<Record<string, unknown>>(rawText);
      res.json({
        uploadTiming: normalizeUploadTiming(parsed, now.getTime()),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/regional-adapt', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets.',
      });
      return;
    }

    const {
      targetLanguage,
      caption,
      hook,
      coverText,
      captions,
      thumbnailHook,
      platformLabel,
      tone,
    } = req.body as {
      targetLanguage?: string;
      caption?: string;
      hook?: string;
      coverText?: string;
      captions?: { shortHook?: string; story?: string; questionHook?: string };
      thumbnailHook?: string;
      platformLabel?: string;
      tone?: string;
    };

    const sourceHook = String(hook ?? captions?.shortHook ?? '').trim();
    const sourceCaption = String(caption ?? captions?.story ?? '').trim();
    const sourceCover = String(coverText ?? thumbnailHook ?? '').trim();

    if (!targetLanguage || (!sourceCaption && !sourceHook)) {
      res.status(400).json({ error: 'Missing target language or caption content.' });
      return;
    }

    const scriptHint =
      targetLanguage === 'Hindi'
        ? 'Hindi (Devanagari script)'
        : `${targetLanguage} (native ${targetLanguage} Unicode script)`;

    const promptText = [
      `Localize this ${platformLabel || 'Indian social media'} creator hook, caption, and cover text into natural, everyday spoken ${scriptHint} matching a "${tone || 'Raw & Direct'}" vibe.`,
      `DO NOT produce stiff textbook or robotic literal translation — write how native young creators actually talk in ${targetLanguage} on Instagram Reels and YouTube.`,
      `Keep 0 to 2 emojis max. Return strictly valid JSON with Unicode characters preserved cleanly.`,
      '',
      `Original Hook: "${sourceHook || sourceCaption.slice(0, 80)}"`,
      `Original Caption:\n${sourceCaption || sourceHook}`,
      `Original Cover Text: "${sourceCover || sourceHook.slice(0, 28)}"`,
      '',
      `Output fields:`,
      `- localizedHook: punchy 1-line opening hook in ${scriptHint}`,
      `- localizedCaption: 3 to 4 conversational lines with clean line breaks in ${scriptHint}`,
      `- localizedCoverText: bold 2 to 4 short words for thumbnail/cover overlay in ${scriptHint}`,
    ].join('\n');

    try {
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: promptText,
          config: {
            systemInstruction: ANTI_AI_SLOP_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: regionalAdaptSchema,
            maxOutputTokens: 2048,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Regional adaptation returned empty output.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = parseJSONSafely<Record<string, unknown>>(rawText);
      } catch (parseErr) {
        const parseMessage =
          parseErr instanceof Error ? parseErr.message : 'Failed to parse regional JSON.';
        console.error('[PackPost] /api/regional-adapt JSON parse error:', parseMessage);
        res.status(502).json({ error: parseMessage });
        return;
      }

      const localizedHook = String(parsed.localizedHook || parsed.shortHook || '').trim();
      const localizedCaption = String(parsed.localizedCaption || parsed.story || '').trim();
      const localizedCoverText = String(parsed.localizedCoverText || parsed.thumbnailHook || '').trim();

      res.json({
        localizedHook,
        localizedCaption,
        localizedCoverText,
        adaptation: {
          language: targetLanguage,
          localizedHook,
          localizedCaption,
          localizedCoverText,
          shortHook: localizedHook,
          story: localizedCaption,
          questionHook: '',
          thumbnailHook: localizedCoverText,
        },
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const distPath = path.resolve(__dirname, 'dist');
  const shouldServeStatic =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distPath, 'index.html')));

  if (shouldServeStatic) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PackPost server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PackPost server:', err);
  process.exit(1);
});
