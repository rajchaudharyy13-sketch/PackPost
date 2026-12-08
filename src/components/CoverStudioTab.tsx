import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Check, Download, ImagePlus, Loader2, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import {
  CompressedImageAsset,
  COVER_ACCENTS,
  COVER_FONTS,
  COVER_TEMPLATES,
  CoverAspectRatio,
  CoverStudioSettings,
  FRAME_SLOT_LABELS,
} from '../types/packpost';
import {
  exportCoverAsHDPng,
  getCoverCanvasDimensions,
  loadImageForCanvas,
  renderCoverToCanvas,
} from '../utils/canvasRenderer';
import {
  compressImageForUpload,
  DEFAULT_JPEG_QUALITY,
  DEFAULT_MAX_WIDTH,
} from '../utils/imageCompress';
import { generateCoverBackground } from '../services/aiService';

interface CoverStudioTabProps {
  frames: (CompressedImageAsset | null)[];
  coverFrameIndex: number;
  onSelectCoverFrame: (slotIndex: number) => void;
  onUploadDirectPhoto: (asset: CompressedImageAsset) => void;
  suggestedHooks: string[];
  topic?: string;
  niche?: string;
  settings: CoverStudioSettings;
  onSettingsChange: (next: CoverStudioSettings) => void;
  onNotify: (message: string, tone?: 'lime' | 'violet') => void;
}

const DEFAULT_FALLBACK_HOOKS = ['STOP SCROLLING', 'FIX THIS TODAY', 'RAW RESULT'];

export function CoverStudioTab({
  frames,
  coverFrameIndex,
  onSelectCoverFrame,
  onUploadDirectPhoto,
  suggestedHooks,
  topic = '',
  niche = 'Creator',
  settings,
  onSettingsChange,
  onNotify,
}: CoverStudioTabProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isGeneratingBg, setIsGeneratingBg] = useState(false);
  const [aiBackgroundUrl, setAiBackgroundUrl] = useState<string | null>(null);
  const [aiBackgroundNotice, setAiBackgroundNotice] = useState<string | null>(null);

  const filledFrames = frames
    .map((asset, index) => ({ asset, index }))
    .filter((entry): entry is { asset: CompressedImageAsset; index: number } => entry.asset !== null);

  const activeAsset =
    frames[coverFrameIndex] ?? filledFrames[0]?.asset ?? null;

  const activeSourceUrl = aiBackgroundUrl || activeAsset?.originalUrl || null;
  const dimensions = getCoverCanvasDimensions(settings.aspectRatio);
  const hookChips = suggestedHooks.length > 0 ? suggestedHooks : DEFAULT_FALLBACK_HOOKS;

  // Wait for Google Fonts (Anton, Bebas Neue, Montserrat) so canvas renders crisp typography
  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (active) setFontsLoaded(true);
      });
    } else {
      setFontsLoaded(true);
    }
    return () => {
      active = false;
    };
  }, []);

  // Load active image (AI/Studio backdrop or full-res original frame) into HTMLImageElement
  useEffect(() => {
    let cancelled = false;
    if (!activeSourceUrl) {
      setLoadedImage(null);
      return;
    }

    void loadImageForCanvas(activeSourceUrl)
      .then((img) => {
        if (!cancelled) setLoadedImage(img);
      })
      .catch(() => {
        if (!cancelled) setLoadedImage(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSourceUrl]);

  // Live HTML5 Canvas render on every slider/template/image/font update
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderCoverToCanvas({
      canvas,
      image: loadedImage,
      settings,
      includeSafeZoneGuide: true,
    });
  }, [loadedImage, settings, fontsLoaded]);

  const handleDirectUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploading(true);
    try {
      const asset = await compressImageForUpload(file, {
        maxWidth: DEFAULT_MAX_WIDTH,
        quality: DEFAULT_JPEG_QUALITY,
      });
      setAiBackgroundUrl(null);
      setAiBackgroundNotice(null);
      onUploadDirectPhoto(asset);
      onNotify('Full-res photo loaded in Cover Studio', 'lime');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to load selected photo',
        'violet'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleGenerateAIBackground = async () => {
    setIsGeneratingBg(true);
    setAiBackgroundNotice(null);
    try {
      const effectiveTopic = topic.trim() || settings.headline.trim() || 'creator studio cover';
      const result = await generateCoverBackground(
        effectiveTopic,
        niche,
        settings.aspectRatio
      );
      if (result.imageUrl) {
        setAiBackgroundUrl(result.imageUrl);
        if (result.isFallback && result.notice) {
          setAiBackgroundNotice(result.notice);
          onNotify('Applied Studio Backdrop', 'violet');
        } else {
          setAiBackgroundNotice(null);
          onNotify('Fresh AI cover image applied!', 'lime');
        }
      }
    } finally {
      setIsGeneratingBg(false);
    }
  };

  const handleSwitchBackToOriginal = () => {
    setAiBackgroundUrl(null);
    setAiBackgroundNotice(null);
    onNotify(
      activeAsset ? 'Switched back to original frame' : 'Reset to default studio canvas',
      'violet'
    );
  };

  const handleDownloadPNG = async () => {
    setIsExporting(true);
    try {
      await exportCoverAsHDPng(loadedImage, settings);
      onNotify(
        `Exported clean ${dimensions.width}×${dimensions.height} HD PNG!`,
        'lime'
      );
    } catch {
      onNotify('Could not export PNG — try again', 'violet');
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetAdjustments = () => {
    onSettingsChange({
      ...settings,
      fontSize: 78,
      yOffset: 0,
      contrast: 108,
      brightness: 98,
      gradientOpacity: 62,
    });
    onNotify('Sliders reset', 'violet');
  };

  const updateAspect = (aspectRatio: CoverAspectRatio) => {
    onSettingsChange({ ...settings, aspectRatio });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Live HTML5 Canvas Stage + Mini Frame Switcher */}
      <div className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:col-span-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-[#FAFAFA] sm:text-3xl">
              Cover Studio
            </h1>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
              HTML5 Canvas · {dimensions.width}×{dimensions.height}px HD export
            </p>
          </div>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 text-xs font-semibold text-[#FAFAFA] transition-colors hover:border-[#8B5CF6]/60 whitespace-nowrap"
          >
            {isUploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C4F82A]" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5 text-[#C4F82A]" aria-hidden="true" />
            )}
            <span>{activeAsset ? 'Change Photo' : 'Upload Photo'}</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void handleDirectUpload(e)}
          className="hidden"
        />

        {/* Mini Frame-Switcher Strip when multiple frames exist */}
        {filledFrames.length >= 2 && (
          <div
            data-testid="cover-frame-switcher"
            className="rounded-2xl border border-[#27272A] bg-[#18181B] p-3"
          >
            <p className="mb-2 text-xs font-medium text-[#A1A1AA]">
              Switch Storyboard Frame (keeps your text &amp; sliders)
            </p>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              {filledFrames.map(({ asset, index }) => {
                const isSelected = index === coverFrameIndex;
                return (
                    <button
                    key={asset.id}
                    type="button"
                    aria-pressed={isSelected && !aiBackgroundUrl}
                    onClick={() => {
                      setAiBackgroundUrl(null);
                      setAiBackgroundNotice(null);
                      onSelectCoverFrame(index);
                    }}
                    className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border p-1.5 pr-3 transition-colors ${
                      isSelected && !aiBackgroundUrl
                        ? 'border-[#C4F82A] bg-[#C4F82A]/12 text-[#FAFAFA]'
                        : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <img
                      src={asset.originalUrl}
                      alt={FRAME_SLOT_LABELS[index] ?? `Frame ${index + 1}`}
                      className="h-9 w-7 rounded-md object-cover"
                    />
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {FRAME_SLOT_LABELS[index] ?? `Frame ${index + 1}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Canvas Frame */}
        <div className="flex flex-col items-center rounded-2xl border border-[#27272A] bg-[#18181B] p-4 sm:p-5">
          <div
            className={`relative w-full overflow-hidden rounded-xl border border-[#27272A] bg-[#09090B] shadow-2xl ${
              settings.aspectRatio === '9:16' ? 'max-w-[300px] aspect-[9/16]' : 'aspect-video'
            }`}
          >
            <canvas
              ref={canvasRef}
              data-testid="cover-studio-canvas"
              aria-label="Live cover preview canvas"
              className="h-full w-full object-contain"
            />
          </div>

          <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
            <span>
              {aiBackgroundUrl
                ? aiBackgroundNotice
                  ? 'Source: Procedural Studio Backdrop'
                  : 'Source: AI-Generated Cover Image'
                : activeAsset
                  ? `Source: ${activeAsset.originalWidth}×${activeAsset.originalHeight} full-res`
                  : 'No photo uploaded — using studio gradient backdrop'}
            </span>
            {settings.aspectRatio === '9:16' && settings.show45SafeZone && (
              <span className="font-mono text-[#C4F82A]">Safe zone preview only</span>
            )}
          </div>

          {/* Try Different AI Image + Switch Back to Original Frame */}
          <div className="mt-3.5 flex w-full flex-wrap gap-2">
            <button
              type="button"
              disabled={isGeneratingBg}
              onClick={() => void handleGenerateAIBackground()}
              data-testid="try-ai-image-btn"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#8B5CF6]/50 bg-[#8B5CF6]/15 px-3.5 text-xs font-semibold text-[#FAFAFA] transition-colors hover:bg-[#8B5CF6]/25 active:scale-[0.98] disabled:opacity-70 whitespace-nowrap"
            >
              {isGeneratingBg ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#C4B5FD]" aria-hidden="true" />
                  <span>Generating AI Backdrop...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
                  <span>Try Different AI Image</span>
                </>
              )}
            </button>

            {aiBackgroundUrl && (
              <button
                type="button"
                onClick={handleSwitchBackToOriginal}
                data-testid="switch-back-frame-btn"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-xs font-semibold text-[#FAFAFA] transition-colors hover:border-[#C4F82A]/60 whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5 text-[#C4F82A]" aria-hidden="true" />
                <span>Switch Back to Original Frame</span>
              </button>
            )}
          </div>

          {aiBackgroundNotice && (
            <p
              data-testid="studio-backdrop-notice"
              className="mt-2.5 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-[11px] leading-snug text-[#A1A1AA]"
            >
              {aiBackgroundNotice}
            </p>
          )}
        </div>

        {/* Primary Export CTA */}
        <button
          type="button"
          disabled={isExporting}
          onClick={() => void handleDownloadPNG()}
          data-testid="download-hd-png-btn"
          className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-6 text-base font-bold text-[#09090B] transition-transform duration-150 hover:brightness-95 active:scale-[0.98] disabled:opacity-70"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>Rendering HD PNG...</span>
            </>
          ) : (
            <>
              <Download className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
              <span>Download HD PNG ({dimensions.width}×{dimensions.height})</span>
            </>
          )}
        </button>
      </div>

      {/* Right Column: Aspect, Safe Zone, 5 Templates, Hook Chips, Fonts, Sliders & Accents */}
      <div className="min-w-0 space-y-5 lg:col-span-6">
        {/* 1. Aspect Ratio & 4:5 Safe Zone */}
        <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#FAFAFA]">Format &amp; Aspect Ratio</h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Cover Aspect Ratio">
              <button
                type="button"
                aria-pressed={settings.aspectRatio === '9:16'}
                onClick={() => updateAspect('9:16')}
                className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors ${
                  settings.aspectRatio === '9:16'
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                    : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <span className="text-sm font-semibold text-[#FAFAFA]">9:16 Reels/Shorts Cover</span>
                <span className="font-mono text-[11px] text-[#A1A1AA]">1080×1920 HD</span>
              </button>

              <button
                type="button"
                aria-pressed={settings.aspectRatio === '16:9'}
                onClick={() => updateAspect('16:9')}
                className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors ${
                  settings.aspectRatio === '16:9'
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                    : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <span className="text-sm font-semibold text-[#FAFAFA]">16:9 YouTube Thumbnail</span>
                <span className="font-mono text-[11px] text-[#A1A1AA]">1280×720 HD</span>
              </button>
            </div>
          </div>

          {settings.aspectRatio === '9:16' && (
            <button
              type="button"
              role="switch"
              aria-checked={settings.show45SafeZone}
              data-testid="safe-zone-toggle"
              onClick={() =>
                onSettingsChange({ ...settings, show45SafeZone: !settings.show45SafeZone })
              }
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-2.5 text-left transition-colors hover:border-[#3F3F46]"
            >
              <div>
                <span className="block text-sm font-medium text-[#FAFAFA]">
                  Show 4:5 Profile Grid Safe Zone
                </span>
                <span className="block text-xs text-[#A1A1AA]">
                  Dashed preview guide only — never exported on PNG
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  settings.show45SafeZone ? 'bg-[#C4F82A]' : 'bg-[#27272A]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    settings.show45SafeZone
                      ? 'translate-x-6 bg-[#09090B]'
                      : 'translate-x-1 bg-[#FAFAFA]'
                  }`}
                />
              </span>
            </button>
          )}
        </section>

        {/* 2. 5 High-Impact Creator Templates */}
        <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
          <h2 className="text-sm font-semibold text-[#FAFAFA]">Template Style</h2>
          <div
            className="mt-3 flex flex-wrap gap-2"
            role="group"
            aria-label="Cover Template"
          >
            {COVER_TEMPLATES.map((tpl) => {
              const selected = settings.template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSettingsChange({ ...settings, template: tpl.id })}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'border-[#C4F82A] bg-[#C4F82A]/15 text-[#C4F82A]'
                      : 'border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46]'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
                  <span>{tpl.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. AI Hook Chips + Custom Headline & Kicker */}
        <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-4">
          <div>
            <span className="block text-sm font-semibold text-[#FAFAFA]">
              1-Tap AI Cover Hooks
            </span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {hookChips.map((hook, idx) => {
                const active = settings.headline.trim().toUpperCase() === hook.trim().toUpperCase();
                return (
                  <button
                    key={`${hook}-${idx}`}
                    type="button"
                    onClick={() => onSettingsChange({ ...settings, headline: hook })}
                    className={`inline-flex min-h-[44px] items-center rounded-xl border px-3.5 text-xs font-bold tracking-wide transition-colors ${
                      active
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                        : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#8B5CF6]/60 hover:text-[#FAFAFA]'
                    }`}
                  >
                    {hook}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cover-headline-input"
                className="block text-xs font-semibold text-[#FAFAFA]"
              >
                Headline Text
              </label>
              <input
                id="cover-headline-input"
                type="text"
                value={settings.headline}
                onChange={(e) => onSettingsChange({ ...settings, headline: e.target.value })}
                placeholder="STOP SCROLLING"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-sm font-semibold text-[#FAFAFA] focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cover-kicker-input"
                className="block text-xs font-semibold text-[#FAFAFA]"
              >
                Top Signal / Kicker (Optional)
              </label>
              <input
                id="cover-kicker-input"
                type="text"
                value={settings.signalLabel}
                onChange={(e) => onSettingsChange({ ...settings, signalLabel: e.target.value })}
                placeholder="e.g. DAY 11 PR"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-sm text-[#FAFAFA] focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
          </div>

          {/* Font Family + Accent Color Dots */}
          <div className="grid gap-4 pt-1 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-semibold text-[#FAFAFA]">Display Font</span>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Display Font">
                {COVER_FONTS.map((font) => {
                  const selected = settings.fontFamily === font;
                  return (
                    <button
                      key={font}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onSettingsChange({ ...settings, fontFamily: font })}
                      className={`inline-flex min-h-[44px] items-center rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selected
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                          : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                    >
                      {font}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#FAFAFA]">Accent Color</span>
              <div className="mt-2 flex items-center gap-2.5" role="group" aria-label="Accent Color">
                {COVER_ACCENTS.map((accent) => {
                  const selected = settings.accentColor === accent.hex;
                  return (
                    <button
                      key={accent.hex}
                      type="button"
                      aria-label={accent.label}
                      aria-pressed={selected}
                      onClick={() =>
                        onSettingsChange({ ...settings, accentColor: accent.hex })
                      }
                      className={`flex h-11 w-11 items-center justify-center rounded-full border-2 transition-transform active:scale-95 ${
                        selected ? 'border-[#FAFAFA] scale-105' : 'border-[#27272A]'
                      }`}
                      style={{ backgroundColor: accent.hex }}
                    >
                      {selected && (
                        <Check
                          className="h-4 w-4 stroke-[3] text-[#09090B]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Precision Sliders */}
        <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#FAFAFA]">Fine-Tune Canvas</h2>
            <button
              type="button"
              onClick={handleResetAdjustments}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-3.5">
            <label className="block">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#FAFAFA]">Font Size</span>
                <span className="font-mono tabular-nums text-[#A1A1AA]">{settings.fontSize}px</span>
              </div>
              <input
                type="range"
                min={48}
                max={136}
                value={settings.fontSize}
                onChange={(e) =>
                  onSettingsChange({ ...settings, fontSize: Number(e.target.value) })
                }
                className="mt-1.5 h-2 w-full cursor-pointer accent-[#C4F82A]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#FAFAFA]">Vertical Position (Y-Offset)</span>
                <span className="font-mono tabular-nums text-[#A1A1AA]">
                  {settings.yOffset > 0 ? `+${settings.yOffset}%` : `${settings.yOffset}%`}
                </span>
              </div>
              <input
                type="range"
                min={-32}
                max={32}
                value={settings.yOffset}
                onChange={(e) =>
                  onSettingsChange({ ...settings, yOffset: Number(e.target.value) })
                }
                className="mt-1.5 h-2 w-full cursor-pointer accent-[#C4F82A]"
              />
            </label>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <label className="block">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#FAFAFA]">Contrast</span>
                  <span className="font-mono tabular-nums text-[#A1A1AA]">{settings.contrast}%</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={150}
                  value={settings.contrast}
                  onChange={(e) =>
                    onSettingsChange({ ...settings, contrast: Number(e.target.value) })
                  }
                  className="mt-1.5 h-2 w-full cursor-pointer accent-[#8B5CF6]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#FAFAFA]">Brightness</span>
                  <span className="font-mono tabular-nums text-[#A1A1AA]">{settings.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={135}
                  value={settings.brightness}
                  onChange={(e) =>
                    onSettingsChange({ ...settings, brightness: Number(e.target.value) })
                  }
                  className="mt-1.5 h-2 w-full cursor-pointer accent-[#8B5CF6]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#FAFAFA]">Gradient</span>
                  <span className="font-mono tabular-nums text-[#A1A1AA]">
                    {settings.gradientOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={90}
                  value={settings.gradientOpacity}
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      gradientOpacity: Number(e.target.value),
                    })
                  }
                  className="mt-1.5 h-2 w-full cursor-pointer accent-[#8B5CF6]"
                />
              </label>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
