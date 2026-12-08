export interface ParsedTrialReelHook {
  label: string | null;
  line: string;
  onScreenText: string | null;
  raw: string;
}

/**
 * Strips accidental markdown ```json fences and parses JSON inside a safe try/catch.
 * Always surfaces the exact Error.message on failure.
 */
export function parseJSONSafely<T = Record<string, unknown>>(raw: string): T {
  const input = typeof raw === 'string' ? raw.trim() : '';
  if (!input) {
    throw new Error('Empty JSON response received.');
  }

  let cleaned = input;

  // Strip leading/trailing markdown code fences such as ```json ... ``` or ``` ... ```
  const fencedMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
  } else {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[PackPost] JSON.parse failed:', message);
    throw new Error(`Invalid JSON response: ${message}`);
  }
}

/**
 * Normalizes trialReelHooks into a flat array of non-empty strings.
 * Safely accepts either flat strings or legacy { angle, openingLine, onScreenText } objects.
 */
export function normalizeTrialReelHooks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];

  const normalized: string[] = [];

  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        normalized.push(trimmed);
      }
      continue;
    }

    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const angle = typeof record.angle === 'string' ? record.angle.trim() : '';
      const openingLine = typeof record.openingLine === 'string' ? record.openingLine.trim() : '';
      const onScreenText =
        typeof record.onScreenText === 'string' ? record.onScreenText.trim() : '';

      const head = angle && openingLine ? `${angle}: ${openingLine}` : openingLine || angle;
      const combined = head && onScreenText ? `${head} | Text: ${onScreenText}` : head || onScreenText;
      if (combined.trim().length > 0) {
        normalized.push(combined.trim());
      }
    }
  }

  return normalized.slice(0, 3);
}

/**
 * Splits a flat Trial Reel hook string ("Angle: opening line | Text: on-screen text")
 * into display parts while keeping the full raw string intact for 1-tap copy.
 */
export function parseTrialReelHookParts(hook: string): ParsedTrialReelHook {
  const raw = typeof hook === 'string' ? hook.trim() : '';
  if (!raw) {
    return { label: null, line: '', onScreenText: null, raw: '' };
  }

  let mainPart = raw;
  let onScreenText: string | null = null;

  const pipeIdx = raw.indexOf('|');
  if (pipeIdx !== -1) {
    mainPart = raw.slice(0, pipeIdx).trim();
    const tail = raw.slice(pipeIdx + 1).trim();
    const cleanedTail = tail.replace(/^(?:on-?screen(?:\s+text)?|text)\s*:\s*/i, '').trim();
    if (cleanedTail.length > 0) {
      onScreenText = cleanedTail;
    }
  }

  let label: string | null = null;
  let line = mainPart;

  const colonIdx = mainPart.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 28) {
    const candidateLabel = mainPart.slice(0, colonIdx).trim();
    const candidateLine = mainPart.slice(colonIdx + 1).trim();
    if (candidateLabel.length > 0 && candidateLine.length > 0) {
      label = candidateLabel;
      line = candidateLine;
    }
  }

  return {
    label,
    line: line || raw,
    onScreenText,
    raw,
  };
}
