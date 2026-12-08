import type { CoverAspectRatio } from '../types/packpost';

interface BackdropPalette {
  baseTop: string;
  baseBottom: string;
  glowA: string;
  glowB: string;
  rim: string;
}

const STUDIO_PALETTES: readonly BackdropPalette[] = [
  {
    baseTop: '#0F0F14',
    baseBottom: '#070709',
    glowA: 'rgba(196, 248, 42, 0.28)',
    glowB: 'rgba(139, 92, 246, 0.34)',
    rim: 'rgba(250, 250, 250, 0.08)',
  },
  {
    baseTop: '#140F1B',
    baseBottom: '#08080B',
    glowA: 'rgba(168, 85, 247, 0.36)',
    glowB: 'rgba(245, 158, 11, 0.24)',
    rim: 'rgba(196, 248, 42, 0.14)',
  },
  {
    baseTop: '#0A1418',
    baseBottom: '#07090C',
    glowA: 'rgba(34, 197, 94, 0.28)',
    glowB: 'rgba(56, 189, 248, 0.26)',
    rim: 'rgba(250, 250, 250, 0.09)',
  },
  {
    baseTop: '#1A0D10',
    baseBottom: '#09090B',
    glowA: 'rgba(239, 68, 68, 0.30)',
    glowB: 'rgba(139, 92, 246, 0.28)',
    rim: 'rgba(250, 204, 21, 0.14)',
  },
] as const;

let backdropVariationCounter = 0;

function pickPalette(seedText: string): BackdropPalette {
  let hash = backdropVariationCounter * 31;
  backdropVariationCounter += 1;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 33 + seedText.charCodeAt(i)) >>> 0;
  }
  return STUDIO_PALETTES[hash % STUDIO_PALETTES.length];
}

/**
 * Generates a sleek, high-contrast procedural studio backdrop (atmospheric radial lighting + subtle film grain)
 * on an offscreen HTML5 Canvas so Cover Studio never crashes if image API quota is unavailable.
 */
export function generateProceduralStudioBackdrop(
  topic: string,
  niche: string,
  aspectRatio: CoverAspectRatio
): string {
  const width = aspectRatio === '16:9' ? 1280 : 1080;
  const height = aspectRatio === '16:9' ? 720 : 1920;

  if (typeof document === 'undefined') {
    return '';
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const palette = pickPalette(`${niche}:${topic}`);

  // 1. Deep studio base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, width * 0.2, height);
  baseGrad.addColorStop(0, palette.baseTop);
  baseGrad.addColorStop(0.55, '#0B0B0F');
  baseGrad.addColorStop(1, palette.baseBottom);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Primary atmospheric key light (upper off-center radial glow)
  const keyX = width * (0.24 + ((backdropVariationCounter % 3) * 0.22));
  const keyY = height * 0.24;
  const keyRadius = Math.max(width, height) * 0.65;
  const keyGrad = ctx.createRadialGradient(keyX, keyY, 0, keyX, keyY, keyRadius);
  keyGrad.addColorStop(0, palette.glowA);
  keyGrad.addColorStop(0.45, 'rgba(24, 24, 27, 0.14)');
  keyGrad.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = keyGrad;
  ctx.fillRect(0, 0, width, height);

  // 3. Secondary studio rim light (opposite lower diagonal)
  const rimX = width - keyX * 0.85;
  const rimY = height * 0.72;
  const rimRadius = Math.max(width, height) * 0.58;
  const rimGrad = ctx.createRadialGradient(rimX, rimY, 0, rimX, rimY, rimRadius);
  rimGrad.addColorStop(0, palette.glowB);
  rimGrad.addColorStop(0.5, 'rgba(9, 9, 11, 0.08)');
  rimGrad.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, width, height);

  // 4. Subtle architectural light sweep for studio depth
  ctx.save();
  ctx.translate(width * 0.5, height * 0.42);
  ctx.rotate(-0.22);
  const sweepGrad = ctx.createLinearGradient(-width, 0, width, 0);
  sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
  sweepGrad.addColorStop(0.5, palette.rim);
  sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(-width, -height * 0.14, width * 2, height * 0.28);
  ctx.restore();

  // 5. Subtle vignette for clean text contrast
  const vigGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.28,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
  vigGrad.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, width, height);

  // 6. Subtle tactile film grain overlay
  const grainTileSize = 128;
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = grainTileSize;
  grainCanvas.height = grainTileSize;
  const grainCtx = grainCanvas.getContext('2d');
  if (grainCtx) {
    const imgData = grainCtx.createImageData(grainTileSize, grainTileSize);
    const data = imgData.data;
    let seed = (backdropVariationCounter + 7) * 9301 + 49297;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 9301 + 49297) % 233280;
      const v = Math.floor((seed / 233280) * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 13; // delicate grain opacity
    }
    grainCtx.putImageData(imgData, 0, 0);
    const pattern = ctx.createPattern(grainCanvas, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    }
  }

  return canvas.toDataURL('image/png');
}
