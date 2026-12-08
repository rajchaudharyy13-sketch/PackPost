import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

export const GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image-preview';

export function buildCoverBackgroundPrompt(
  topic: string,
  niche: string,
  aspectRatio: '9:16' | '16:9'
): string {
  const cleanTopic = topic.trim() || 'modern creator studio scene';
  const cleanNiche = niche.trim() || 'Lifestyle';
  const framing =
    aspectRatio === '16:9'
      ? 'widescreen 16:9 horizontal composition with generous clean negative space for bold headline text'
      : 'vertical 9:16 portrait composition with clean dark negative space in the upper and lower thirds for headline overlay';

  return [
    `Photorealistic, high-contrast editorial background photograph for a ${cleanNiche} social media cover about: ${cleanTopic}.`,
    `Composition: ${framing}.`,
    'Lighting: cinematic natural studio key light with moody dark shadows, shallow depth of field, rich color contrast.',
    'STRICT REQUIREMENTS: NO text, NO words, NO letters, NO numbers, NO watermarks, NO logos, authentic photography only.',
  ].join(' ');
}

export async function handleGenerateImage(req: Request, res: Response) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets.',
    });
    return;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });

  const { prompt, topic, niche, aspectRatio } = req.body as {
    prompt?: string;
    topic?: string;
    niche?: string;
    aspectRatio?: '9:16' | '16:9';
  };

  const safeAspect: '9:16' | '16:9' = aspectRatio === '16:9' ? '16:9' : '9:16';
  const finalPrompt =
    typeof topic === 'string' && topic.trim().length > 0
      ? buildCoverBackgroundPrompt(topic, typeof niche === 'string' ? niche : 'Creator', safeAspect)
      : typeof prompt === 'string' && prompt.trim().length > 0
        ? `${prompt.trim()}. NO text, NO words, NO letters, natural studio lighting, authentic photography.`
        : buildCoverBackgroundPrompt('creator studio backdrop', 'Creator', safeAspect);

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_IMAGE_MODEL,
      contents: finalPrompt,
      config: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          aspectRatio: safeAspect,
        },
      },
    });

    let imageUrl: string | null = null;
    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        const mime = part.inlineData.mimeType || 'image/png';
        imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageUrl) {
      res.status(200).json({
        imageUrl: null,
        fallback: true,
        error: 'Image model returned no inline image data.',
      });
      return;
    }

    res.json({ imageUrl, fallback: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI cover image.';
    res.status(200).json({
      imageUrl: null,
      fallback: true,
      error: message,
    });
  }
}
