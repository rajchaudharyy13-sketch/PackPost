import { CoverAspectRatio, CoverStudioSettings } from '../types/packpost';

export interface CanvasExportDimensions {
  width: number;
  height: number;
}

export function getCoverCanvasDimensions(aspect: CoverAspectRatio): CanvasExportDimensions {
  return aspect === '16:9'
    ? { width: 1280, height: 720 }
    : { width: 1080, height: 1920 };
}

/**
 * Computes the centered 4:5 Instagram profile grid safe zone inside a 9:16 (1080x1920) canvas.
 */
export function get45SafeZoneRect(width: number, height: number): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const safeW = width;
  const safeH = Math.round((width * 5) / 4); // 1350px on 1080x1920
  const y = Math.round((height - safeH) / 2);
  return { x: 0, y, w: safeW, h: safeH };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export interface RenderCoverOptions {
  canvas: HTMLCanvasElement;
  image: HTMLImageElement | null;
  settings: CoverStudioSettings;
  /** True for live preview only; ALWAYS false for downloaded HD PNG export. */
  includeSafeZoneGuide: boolean;
}

/**
 * 100% client-side HTML5 Canvas renderer supporting all 5 PackPost Cover Studio templates.
 */
export function renderCoverToCanvas({
  canvas,
  image,
  settings,
  includeSafeZoneGuide,
}: RenderCoverOptions): void {
  const { width, height } = getCoverCanvasDimensions(settings.aspectRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Background photo or moody studio backdrop
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  const isRawBW = settings.template === 'raw-bw-studio';
  const contrastPct = isRawBW ? Math.max(120, settings.contrast + 18) : settings.contrast;
  const brightnessPct = settings.brightness;
  const filterStr = `${isRawBW ? 'grayscale(100%) ' : ''}contrast(${contrastPct}%) brightness(${brightnessPct}%)`;

  if (image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    const imgRatio = image.naturalWidth / image.naturalHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;

    if (imgRatio > canvasRatio) {
      drawW = height * imgRatio;
      offsetX = (width - drawW) / 2;
    } else {
      drawH = width / imgRatio;
      offsetY = (height - drawH) / 2;
    }

    ctx.save();
    ctx.filter = filterStr;
    ctx.drawImage(image, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, isRawBW ? '#27272A' : '#1E1B4B');
    bgGrad.addColorStop(0.55, '#18181B');
    bgGrad.addColorStop(1, '#09090B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Template-specific atmospheric scrim / gradient
  const scrimAlpha = Math.max(0.1, Math.min(0.92, settings.gradientOpacity / 100));

  if (settings.template === 'dark-bottom-fade') {
    const grad = ctx.createLinearGradient(0, height * 0.25, 0, height);
    grad.addColorStop(0, `rgba(9, 9, 11, ${scrimAlpha * 0.12})`);
    grad.addColorStop(0.55, `rgba(9, 9, 11, ${scrimAlpha * 0.65})`);
    grad.addColorStop(1, `rgba(9, 9, 11, ${Math.min(0.96, scrimAlpha + 0.12)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (settings.template === 'raw-bw-studio') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.15,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    grad.addColorStop(0, `rgba(9, 9, 11, ${scrimAlpha * 0.28})`);
    grad.addColorStop(1, `rgba(9, 9, 11, ${Math.min(0.95, scrimAlpha + 0.18)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (settings.template === 'top-signal-pill') {
    const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.65);
    topGrad.addColorStop(0, `rgba(9, 9, 11, ${Math.min(0.92, scrimAlpha + 0.1)})`);
    topGrad.addColorStop(0.65, `rgba(9, 9, 11, ${scrimAlpha * 0.35})`);
    topGrad.addColorStop(1, 'rgba(9, 9, 11, 0.12)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, height);
  } else if (settings.template === 'cinematic-center') {
    ctx.fillStyle = `rgba(9, 9, 11, ${scrimAlpha * 0.65})`;
    ctx.fillRect(0, 0, width, height);
    // Subtle letterbox bars for cinematic punch
    const barH = Math.round(height * 0.055);
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  } else {
    // editorial-minimal
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, `rgba(9, 9, 11, ${scrimAlpha * 0.22})`);
    grad.addColorStop(0.5, `rgba(9, 9, 11, ${scrimAlpha * 0.36})`);
    grad.addColorStop(1, `rgba(9, 9, 11, ${Math.min(0.9, scrimAlpha + 0.08)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Typography layout
  const isWide = settings.aspectRatio === '16:9';
  const baseFontPx = Math.round(settings.fontSize * (isWide ? 1.05 : 1.25));
  const fontWeight = settings.fontFamily === 'Montserrat' ? '900' : '400';
  const fontSpec = `${fontWeight} ${baseFontPx}px "${settings.fontFamily}", sans-serif`;

  const headline = (settings.headline.trim() || 'YOUR COVER HOOK').toUpperCase();
  const signalText = settings.signalLabel.trim().toUpperCase();

  ctx.font = fontSpec;
  const maxTextWidth = width * 0.84;
  const lines = wrapTextLines(ctx, headline, maxTextWidth);
  const lineHeight = Math.round(baseFontPx * 1.08);
  const blockHeight = lines.length * lineHeight;

  let baseCenterY = height * 0.5;
  if (settings.template === 'dark-bottom-fade') baseCenterY = height * 0.72;
  if (settings.template === 'top-signal-pill') baseCenterY = height * 0.34;
  if (settings.template === 'editorial-minimal') baseCenterY = height * 0.68;

  const anchorY = baseCenterY + (settings.yOffset / 100) * height;
  const startY = anchorY - blockHeight / 2 + lineHeight / 2;

  const isEditorialLeft = settings.template === 'editorial-minimal';
  const textX = isEditorialLeft ? width * 0.08 : width / 2;
  ctx.textAlign = isEditorialLeft ? 'left' : 'center';
  ctx.textBaseline = 'middle';

  // Optional Signal Pill / Kicker
  if (signalText) {
    const pillFontPx = Math.max(24, Math.round(baseFontPx * 0.3));
    ctx.font = `800 ${pillFontPx}px "Montserrat", sans-serif`;

    if (settings.template === 'top-signal-pill') {
      const measuredW = ctx.measureText(signalText).width;
      const pillPadX = 34;
      const pillH = Math.round(pillFontPx * 1.85);
      const pillW = measuredW + pillPadX * 2;
      const pillX = width / 2 - pillW / 2;
      const pillY = startY - lineHeight * 0.9 - pillH / 2;

      ctx.fillStyle = settings.accentColor;
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();

      ctx.fillStyle = '#09090B';
      ctx.fillText(signalText, width / 2, pillY + pillH / 2 + 1);
    } else {
      ctx.fillStyle =
        settings.template === 'editorial-minimal' ? settings.accentColor : '#FAFAFA';
      ctx.shadowColor = 'rgba(9, 9, 11, 0.9)';
      ctx.shadowBlur = 16;
      ctx.fillText(signalText, textX, startY - lineHeight * 0.78);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }
  }

  // Editorial thin horizontal rule accent
  if (settings.template === 'editorial-minimal') {
    ctx.fillStyle = settings.accentColor;
    ctx.fillRect(textX, startY - lineHeight * 0.56, Math.round(width * 0.14), 6);
  }

  // Main Headline Lines
  ctx.font = fontSpec;
  ctx.shadowColor = 'rgba(9, 9, 11, 0.92)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 6;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    if (settings.template === 'raw-bw-studio') {
      ctx.fillStyle = idx === lines.length - 1 ? settings.accentColor : '#FAFAFA';
    } else if (settings.template === 'top-signal-pill') {
      ctx.fillStyle = '#FAFAFA';
    } else {
      ctx.fillStyle = idx === 0 ? settings.accentColor : '#FAFAFA';
    }
    ctx.fillText(line, textX, y);
  });

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // 4. Optional 4:5 Profile Grid Safe Zone overlay (PREVIEW ONLY — never on exported PNG)
  if (includeSafeZoneGuide && settings.aspectRatio === '9:16' && settings.show45SafeZone) {
    const safe = get45SafeZoneRect(width, height);

    ctx.save();
    // Dim outside 4:5 crop very lightly so creator clearly sees what Instagram profile grid keeps
    ctx.fillStyle = 'rgba(9, 9, 11, 0.28)';
    ctx.fillRect(0, 0, width, safe.y);
    ctx.fillRect(0, safe.y + safe.h, width, height - (safe.y + safe.h));

    ctx.strokeStyle = 'rgba(196, 248, 42, 0.65)';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 14]);
    ctx.strokeRect(10, safe.y, width - 20, safe.h);

    // Subtle corner label
    ctx.setLineDash([]);
    ctx.font = '700 26px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(196, 248, 42, 0.9)';
    ctx.fillText('4:5 PROFILE GRID SAFE ZONE', 28, safe.y + 38);
    ctx.restore();
  }

  ctx.restore();
}

export function loadImageForCanvas(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for Canvas rendering.'));
    img.src = src;
  });
}

/**
 * Exports a clean HD PNG (1080x1920 or 1280x720) with NO safe zone overlay,
 * compatible with desktop & mobile Chrome and Safari (including iOS standalone PWA).
 */
export async function exportCoverAsHDPng(
  image: HTMLImageElement | null,
  settings: CoverStudioSettings
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const offscreen = document.createElement('canvas');
  renderCoverToCanvas({
    canvas: offscreen,
    image,
    settings,
    includeSafeZoneGuide: false,
  });

  const fileName = `packpost-cover-${settings.aspectRatio.replace(':', 'x')}.png`;

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      offscreen.toBlob((result) => resolve(result), 'image/png', 1.0);
    } catch {
      resolve(null);
    }
  });

  if (blob) {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
    const isIOS = /iphone|ipad|ipod/.test(ua);
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true);

    // On iOS Safari standalone PWA, Web Share API saves directly to Photos smoothly
    if (
      isIOS &&
      isStandalone &&
      typeof File !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      try {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'PackPost HD Cover' });
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fall through to standard anchor download below
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Keep object URL alive long enough for mobile Chrome/Safari download handoff
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }

  // Fallback data URL download for older mobile Safari builds
  const dataUrl = offscreen.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
