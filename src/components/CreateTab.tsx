import { ChangeEvent, DragEvent, FormEvent, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Sparkles,
  Video,
  X,
  Zap,
} from 'lucide-react';
import {
  CompressedImageAsset,
  CreatorVoiceProfile,
  FRAME_SLOT_LABELS,
  GOALS,
  GoalId,
  LANGUAGES,
  MAX_UPLOAD_FRAMES,
  PLATFORMS,
  PlatformId,
  PRESET_NICHES,
  RegionalLanguage,
  TONES,
  UploadPack,
  UploadTiming,
} from '../types/packpost';
import {
  compressImageForUpload,
  DEFAULT_JPEG_QUALITY,
  DEFAULT_MAX_WIDTH,
  formatByteSize,
} from '../utils/imageCompress';
import { extractFramesAndAudioFromVideo } from '../utils/videoProcessor';
import {
  getEffectiveNicheLabel,
  isInstallBannerDismissed,
  markInstallBannerDismissed,
  shouldShowInstallBanner,
} from '../utils/storage';
import { validateTopicInput } from '../services/packGenerator';
import { usePWAInstall } from '../utils/usePWAInstall';
import { PackResultView } from './PackResultView';
import { UploadTimerCard } from './UploadTimerCard';

interface CreateTabProps {
  platform: PlatformId;
  onPlatformChange: (platform: PlatformId) => void;
  topic: string;
  onTopicChange: (topic: string) => void;
  goal: GoalId;
  onGoalChange: (goal: GoalId) => void;
  enableTrialReelsAB: boolean;
  onToggleTrialReelsAB: (next: boolean) => void;
  enableYouTubeAB: boolean;
  onToggleYouTubeAB: (next: boolean) => void;
  voice: CreatorVoiceProfile;
  frames: (CompressedImageAsset | null)[];
  coverFrameIndex: number;
  onAddFrames: (assets: CompressedImageAsset[], targetSlotIndex?: number) => void;
  onRemoveFrame: (slotIndex: number) => void;
  onSelectCoverFrame: (slotIndex: number) => void;
  onVideoExtracted: (videoAudio: { base64: string; mimeType: string }) => void;
  activePack: UploadPack | null;
  quickTiming: UploadTiming | null;
  hasGeneratedFirstPack: boolean;
  isGenerating: boolean;
  isCheckingTiming: boolean;
  adaptingLanguage: RegionalLanguage | null;
  apiError: string | null;
  onGenerate: () => void;
  onCheckTiming: () => void;
  onRegionalAdapt: (language: RegionalLanguage, pack: UploadPack) => Promise<void>;
  onVoiceChange: (next: CreatorVoiceProfile) => void;
  onOpenCoverStudio: (hooks?: string[], selectedHook?: string, targetPlatform?: PlatformId) => void;
  onNotify: (message: string, tone?: 'lime' | 'violet') => void;
}

function PackSkeletonLoader({ frameCount, statusText }: { frameCount: number; statusText: string }) {
  return (
    <div
      data-testid="pack-skeleton-loader"
      aria-live="polite"
      className="min-w-0 space-y-4"
    >
      <div className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C4F82A]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>{statusText || `Analyzing ${frameCount} frames & live IST window...`}</span>
        </div>
        <div className="mt-4 h-7 w-2/3 animate-pulse rounded-lg bg-[#27272A]" />
        <div className="mt-3 h-16 w-full animate-pulse rounded-xl bg-[#09090B]" />
      </div>

      <div className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-3">
        <div className="h-5 w-1/3 animate-pulse rounded-md bg-[#27272A]" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-[#09090B]" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-[#27272A]" />
        <div className="h-4 w-4/6 animate-pulse rounded bg-[#27272A]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-2.5">
          <div className="h-4 w-1/2 animate-pulse rounded bg-[#27272A]" />
          <div className="h-10 w-full animate-pulse rounded-xl bg-[#09090B]" />
        </div>
        <div className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-2.5">
          <div className="h-4 w-1/2 animate-pulse rounded bg-[#27272A]" />
          <div className="h-10 w-full animate-pulse rounded-xl bg-[#09090B]" />
        </div>
      </div>
    </div>
  );
}

export function CreateTab({
  platform,
  onPlatformChange,
  topic,
  onTopicChange,
  goal,
  onGoalChange,
  enableTrialReelsAB,
  onToggleTrialReelsAB,
  enableYouTubeAB,
  onToggleYouTubeAB,
  voice,
  frames,
  coverFrameIndex,
  onAddFrames,
  onRemoveFrame,
  onSelectCoverFrame,
  onVideoExtracted,
  activePack,
  quickTiming,
  hasGeneratedFirstPack,
  isGenerating,
  isCheckingTiming,
  adaptingLanguage,
  apiError,
  onGenerate,
  onCheckTiming,
  onRegionalAdapt,
  onVoiceChange,
  onOpenCoverStudio,
  onNotify,
}: CreateTabProps) {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const multiFileInputRef = useRef<HTMLInputElement>(null);
  const slotFileInputRef = useRef<HTMLInputElement>(null);
  const pendingSlotRef = useRef<number | undefined>(undefined);
  const resultSectionRef = useRef<HTMLDivElement>(null);

  const [uploadMode, setUploadMode] = useState<'video' | 'photos'>('video');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [videoStatusText, setVideoStatusText] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [topicError, setTopicError] = useState<string | null>(null);
  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(() =>
    isInstallBannerDismissed()
  );
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const pwa = usePWAInstall();

  const filledFrames = frames.filter((f): f is CompressedImageAsset => f !== null);
  const remainingSlots = MAX_UPLOAD_FRAMES - filledFrames.length;
  const totalCompressedBytes = filledFrames.reduce((sum, f) => sum + f.compressedBytes, 0);

  const isInstagramReels = platform === 'instagram-reels';
  const isYouTube = platform === 'youtube-shorts' || platform === 'youtube-video';

  const processVideoFile = async (file: File) => {
    setUploadError(null);
    setIsProcessingVideo(true);
    try {
      const result = await extractFramesAndAudioFromVideo(file, (status) => {
        setVideoStatusText(status);
      });

      if (result.frames.length > 0) {
        // Clear old frames first or replace
        result.frames.forEach((f, idx) => {
          onAddFrames([f], idx);
        });
        if (result.audioBase64 && result.audioMimeType) {
          onVideoExtracted({ base64: result.audioBase64, mimeType: result.audioMimeType });
        }
        onNotify(`Extracted ${result.frames.length} frames & audio from Reel successfully!`, 'lime');
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to extract frames from video file.'
      );
    } finally {
      setIsProcessingVideo(false);
      setVideoStatusText('');
    }
  };

  const processPhotoFiles = async (fileList: FileList | File[], targetSlot?: number) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const maxAllowed = targetSlot !== undefined ? 1 : remainingSlots;
    if (maxAllowed <= 0) {
      setUploadError('All 4 frame slots are full. Remove a frame to add another.');
      return;
    }

    const toProcess = files.slice(0, maxAllowed);
    setUploadError(null);
    setIsCompressing(true);

    try {
      const compressedList: CompressedImageAsset[] = [];
      const targetMaxWidth =
        toProcess.length === 1 && filledFrames.length === 0 ? 768 : DEFAULT_MAX_WIDTH;
      for (const file of toProcess) {
        const asset = await compressImageForUpload(file, {
          maxWidth: targetMaxWidth,
          quality: DEFAULT_JPEG_QUALITY,
        });
        compressedList.push(asset);
      }

      if (compressedList.length > 0) {
        onAddFrames(compressedList, targetSlot);
        const totalKb = compressedList.reduce((acc, a) => acc + a.compressedBytes, 0);
        onNotify(
          compressedList.length === 1
            ? `Frame added (${formatByteSize(totalKb)} · ${targetMaxWidth}px JPEG)`
            : `${compressedList.length} frames ready (${formatByteSize(totalKb)} total)`,
          'violet'
        );
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to process selected image(s).'
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const handleVideoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void processVideoFile(file);
    }
  };

  const handleMultiFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processPhotoFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleSlotFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processPhotoFiles(e.target.files, pendingSlotRef.current);
    }
    pendingSlotRef.current = undefined;
    e.target.value = '';
  };

  const triggerSlotPicker = (slotIdx: number) => {
    pendingSlotRef.current = slotIdx;
    slotFileInputRef.current?.click();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name)) {
      setUploadMode('video');
      void processVideoFile(file);
    } else {
      setUploadMode('photos');
      void processPhotoFiles(e.dataTransfer.files);
    }
  };

  const scrollToResultOnMobile = () => {
    window.setTimeout(() => {
      if (window.innerWidth < 1024 && resultSectionRef.current) {
        resultSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 150);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationError = validateTopicInput(topic);
    if (validationError) {
      setTopicError(validationError);
      return;
    }
    setTopicError(null);
    onGenerate();
    scrollToResultOnMobile();
  };

  const handleQuickTimingClick = () => {
    onCheckTiming();
    scrollToResultOnMobile();
  };

  const handleDismissInstallBanner = () => {
    markInstallBannerDismissed();
    setInstallBannerDismissed(true);
  };

  const handleInstallClick = async () => {
    if (pwa.isInstallable) {
      const accepted = await pwa.install();
      if (accepted) {
        markInstallBannerDismissed();
        setInstallBannerDismissed(true);
        onNotify('PackPost added to your Home Screen!', 'lime');
      }
      return;
    }
    setShowIOSGuide((prev) => !prev);
  };

  const activePlatformMeta = PLATFORMS.find((p) => p.id === platform) ?? PLATFORMS[0];
  const nicheLabel = getEffectiveNicheLabel(voice);
  const activeCoverLabel = FRAME_SLOT_LABELS[coverFrameIndex] ?? 'Frame 1 (Hook)';
  const showInstallBanner = shouldShowInstallBanner({
    hasGeneratedFirstPack,
    isInstalled: pwa.isInstalled,
    dismissed: installBannerDismissed,
  });

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Fast Pre-Upload Builder */}
      <form onSubmit={handleSubmit} className="min-w-0 space-y-5 lg:col-span-6" noValidate>
        <div>
          <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-[#FAFAFA] sm:text-3xl">
            Create Upload Pack
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            AI Pre-Upload Assistant for Indian Instagram, YouTube &amp; Facebook Creators
          </p>
        </div>

        {/* API Error Red Alert Box */}
        {apiError && (
          <div data-testid="api-error-alert" className="rounded-2xl border border-[#EF4444]/60 bg-[#EF4444]/15 p-4 text-sm text-[#FAFAFA]">
            <p className="font-bold text-[#EF4444]">Generation Error / API Failure:</p>
            <p className="mt-1 font-mono text-xs text-[#FAFAFA] whitespace-pre-wrap">{apiError}</p>
          </div>
        )}

        {/* Creator Voice & Style 1-Tap Pills */}
        <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#FAFAFA]">Creator Voice &amp; Style</span>
            <span className="font-mono text-[11px] text-[#A1A1AA]">Auto-saved</span>
          </div>

          <div className="space-y-2.5">
            <div>
              <span className="text-[11px] text-[#A1A1AA]">Niche</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PRESET_NICHES.map((n) => {
                  const active = voice.niche === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onVoiceChange({ ...voice, niche: n, updatedAt: new Date().toISOString() })}
                      className={`inline-flex min-h-[36px] items-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#C4F82A] bg-[#C4F82A]/15 text-[#C4F82A]'
                          : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <span className="text-[11px] text-[#A1A1AA]">Language</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(['Natural Hinglish', 'Hindi (Devanagari)', 'Simple English'] as const).map((lang) => {
                    const active = voice.language === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => onVoiceChange({ ...voice, language: lang, updatedAt: new Date().toISOString() })}
                        className={`inline-flex min-h-[36px] items-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                            : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="text-[11px] text-[#A1A1AA]">Vibe / Tone</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(['Raw & Direct', 'Storytelling', 'High-Energy', 'Educational'] as const).map((t) => {
                    const active = voice.tone === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onVoiceChange({ ...voice, tone: t, updatedAt: new Date().toISOString() })}
                        className={`inline-flex min-h-[36px] items-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                            : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 1. Platform Selector Chips */}
        <section aria-labelledby="platform-selector-heading" className="min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="platform-selector-heading"
              className="text-sm font-semibold text-[#FAFAFA]"
            >
              Platform
            </h2>
            <span className="font-mono text-xs text-[#A1A1AA] whitespace-nowrap">
              {activePlatformMeta.idealLength}
            </span>
          </div>

          <div
            className="no-scrollbar mt-2.5 flex w-full max-w-full gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible"
            role="group"
            aria-label="Target Platform"
          >
            {PLATFORMS.map((item) => {
              const isSelected = platform === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onPlatformChange(item.id)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border px-3.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                    isSelected
                      ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                      : 'border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Direct Reel Video Upload vs Photos Toggle */}
        <section
          aria-labelledby="media-uploader-heading"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`min-w-0 rounded-2xl border p-4 transition-colors duration-150 ${
            isDragging
              ? 'border-[#C4F82A] bg-[#C4F82A]/5'
              : 'border-[#27272A] bg-[#18181B]'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2
                id="media-uploader-heading"
                className="text-sm font-semibold text-[#FAFAFA]"
              >
                Media &amp; Storyboard Frames
              </h2>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                {filledFrames.length}/4 frames · Auto audio &amp; visual extraction
              </p>
            </div>

            {/* Mode Toggle: Upload Reel (Video) | Upload Photos (1–4) */}
            <div
              className="grid w-full grid-cols-2 gap-1 rounded-xl border border-[#27272A] bg-[#09090B] p-1 sm:inline-flex sm:w-auto sm:shrink-0"
              role="group"
              aria-label="Upload mode"
            >
              <button
                type="button"
                aria-pressed={uploadMode === 'video'}
                onClick={() => setUploadMode('video')}
                className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold transition-colors sm:min-h-[36px] sm:px-3 sm:text-xs ${
                  uploadMode === 'video'
                    ? 'bg-[#8B5CF6] text-[#FAFAFA]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <Video className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Upload Reel (Video)</span>
              </button>

              <button
                type="button"
                aria-pressed={uploadMode === 'photos'}
                onClick={() => setUploadMode('photos')}
                className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold transition-colors sm:min-h-[36px] sm:px-3 sm:text-xs ${
                  uploadMode === 'photos'
                    ? 'bg-[#C4F82A] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Upload Photos (1–4)</span>
              </button>
            </div>
          </div>

          {/* Video Uploader Action Area */}
          {uploadMode === 'video' && (
            <div className="mt-4">
              <input
                ref={videoInputRef}
                id="packpost-video-upload"
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleVideoFileChange}
                className="hidden"
              />

              <button
                type="button"
                disabled={isProcessingVideo}
                onClick={() => videoInputRef.current?.click()}
                className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#3F3F46] bg-[#09090B] px-4 py-3 text-center transition-colors hover:border-[#8B5CF6] hover:bg-[#8B5CF6]/5"
              >
                {isProcessingVideo ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-[#C4F82A]" aria-hidden="true" />
                    <span className="text-xs font-medium text-[#FAFAFA]">
                      {videoStatusText || 'Extracting frames & audio from Reel...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Film className="h-5 w-5 text-[#8B5CF6]" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#FAFAFA]">
                      Tap to select MP4 / MOV / WebM Reel (up to 60s)
                    </span>
                    <span className="text-[11px] text-[#A1A1AA]">
                      Automatically extracts 4 key frames + spoken audio
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          {uploadMode === 'photos' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
              <span className="min-w-0 flex-1 text-xs leading-snug text-[#A1A1AA]">
                Upload 1 to 4 screenshots (Hook, Middle, Climax, Result)
              </span>
              <button
                type="button"
                disabled={isCompressing || remainingSlots === 0}
                onClick={() => multiFileInputRef.current?.click()}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-xs font-semibold text-[#FAFAFA] transition-colors hover:border-[#C4F82A]/60 disabled:opacity-50 whitespace-nowrap"
              >
                {isCompressing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C4F82A]" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5 text-[#C4F82A]" aria-hidden="true" />
                )}
                <span>{filledFrames.length === 0 ? 'Select Photos' : 'Add More'}</span>
              </button>
            </div>
          )}

          <input
            ref={multiFileInputRef}
            id="packpost-image-upload"
            type="file"
            accept="image/*"
            multiple
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleMultiFileChange}
            className="hidden"
          />

          <input
            ref={slotFileInputRef}
            id="packpost-slot-upload"
            type="file"
            accept="image/*"
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleSlotFileChange}
            className="hidden"
          />

          {/* Fit-to-Frame 4-Slot Thumbnail Grid (2x2 on mobile, 4-col on sm+) */}
          <div
            data-testid="multi-frame-strip"
            className="mt-3.5 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            {FRAME_SLOT_LABELS.map((slotLabel, idx) => {
              const asset = frames[idx];
              const isCover = asset !== null && coverFrameIndex === idx;

              return (
                <div
                  key={slotLabel}
                  data-testid={`frame-slot-${idx}`}
                  className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-[#09090B] ${
                    isCover ? 'border-[#C4F82A]' : 'border-[#27272A]'
                  }`}
                >
                  {asset ? (
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#09090B]">
                      <img
                        src={asset.originalUrl}
                        alt={`${slotLabel}: ${asset.fileName}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => onRemoveFrame(idx)}
                        aria-label={`Remove ${slotLabel}`}
                        className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-[#09090B]/85 text-[#FAFAFA] backdrop-blur-sm transition-colors hover:bg-[#EF4444] hover:text-white"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md bg-[#09090B]/85 px-1.5 py-0.5 font-mono text-[10px] text-[#FAFAFA] backdrop-blur-sm">
                        {asset.compressedWidth}×{asset.compressedHeight}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isCompressing || isProcessingVideo}
                      onClick={() => triggerSlotPicker(idx)}
                      aria-label={`Add photo to ${slotLabel}`}
                      className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-1.5 px-2 text-center text-[#71717A] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
                    >
                      <ImagePlus className="h-5 w-5" aria-hidden="true" />
                      <span className="text-[11px] font-medium">Add Frame</span>
                    </button>
                  )}

                  <div className="flex flex-1 flex-col justify-between border-t border-[#27272A] p-2">
                    <span className="truncate text-[11px] font-semibold text-[#FAFAFA]">
                      {slotLabel}
                    </span>

                    {asset ? (
                      <button
                        type="button"
                        onClick={() => onSelectCoverFrame(idx)}
                        aria-pressed={isCover}
                        aria-label={`Use ${slotLabel} as Cover`}
                        className={`mt-1.5 inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          isCover
                            ? 'bg-[#C4F82A] text-[#09090B]'
                            : 'border border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:border-[#8B5CF6]/60 hover:text-[#FAFAFA]'
                        }`}
                      >
                        {isCover && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                        <span>{isCover ? 'Cover' : 'Use as Cover'}</span>
                      </button>
                    ) : (
                      <span className="mt-1.5 block text-[10px] text-[#71717A]">
                        Optional
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filledFrames.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#27272A] pt-3">
              <p className="text-xs text-[#A1A1AA]">
                Cover Studio source:{' '}
                <span className="font-medium text-[#FAFAFA]">{activeCoverLabel}</span> (full-res)
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenCoverStudio(
                    activePack?.thumbnailHooks,
                    activePack?.thumbnailHooks[0],
                    platform
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#8B5CF6]/50 bg-[#8B5CF6]/15 px-3 text-xs font-semibold text-[#FAFAFA] transition-colors hover:bg-[#8B5CF6]/25 whitespace-nowrap"
              >
                <span>Open Cover Studio</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {uploadError && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-[#EF4444]">
              {uploadError}
            </p>
          )}
        </section>

        {/* 3. Topic / Context + 4 Goals + Contextual A/B Mode Toggle */}
        <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5 space-y-4">
          <div>
            <label
              htmlFor="topic-context-input"
              className="block text-sm font-semibold text-[#FAFAFA]"
            >
              Topic / Context
            </label>
            <input
              id="topic-context-input"
              type="text"
              value={topic}
              onChange={(e) => {
                onTopicChange(e.target.value);
                if (topicError) setTopicError(null);
              }}
              placeholder="e.g., 50kg bodyweight 135kg deadlift PR, raw gym clip"
              className="mt-2 min-h-[48px] w-full rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#8B5CF6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/40"
            />
            {topicError && (
              <p role="alert" className="mt-2 text-xs font-medium text-[#EF4444]">
                {topicError}
              </p>
            )}
          </div>

          {/* 4 Goals Grid */}
          <div>
            <span className="block text-sm font-semibold text-[#FAFAFA]">
              Primary Goal
            </span>
            <div
              className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2"
              role="group"
              aria-label="Primary Goal"
            >
              {GOALS.map((item) => {
                const isSelected = goal === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onGoalChange(item.id)}
                    className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                        : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span className="text-sm font-semibold text-[#FAFAFA]">
                      {item.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#A1A1AA]">
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual A/B Mode Switch */}
          {isInstagramReels && (
            <button
              type="button"
              role="switch"
              aria-checked={enableTrialReelsAB}
              data-testid="ab-mode-toggle"
              onClick={() => onToggleTrialReelsAB(!enableTrialReelsAB)}
              className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                enableTrialReelsAB
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/15'
                  : 'border-[#27272A] bg-[#09090B] hover:border-[#3F3F46]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#FAFAFA]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                  <span>Trial Reels 3-Hook A/B Mode</span>
                </div>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Generate Result-First, Provocative &amp; Relatable openings
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  enableTrialReelsAB ? 'bg-[#8B5CF6]' : 'bg-[#27272A]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-[#FAFAFA] transition-transform ${
                    enableTrialReelsAB ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          )}

          {isYouTube && (
            <button
              type="button"
              role="switch"
              aria-checked={enableYouTubeAB}
              data-testid="ab-mode-toggle"
              onClick={() => onToggleYouTubeAB(!enableYouTubeAB)}
              className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                enableYouTubeAB
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/15'
                  : 'border-[#27272A] bg-[#09090B] hover:border-[#3F3F46]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#FAFAFA]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                  <span>YouTube 3-Angle A/B Matrix</span>
                </div>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Experiment, Warning &amp; Transformation title + thumbnail combos
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  enableYouTubeAB ? 'bg-[#8B5CF6]' : 'bg-[#27272A]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-[#FAFAFA] transition-transform ${
                    enableYouTubeAB ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          )}
        </section>

        {/* API Error Banner */}
        {apiError && (
          <div
            role="alert"
            className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs font-medium text-rose-300"
          >
            {apiError}
          </div>
        )}

        {/* 5. Electric Lime Primary CTA + Instant "Kab Upload Karun?" Timing Button */}
        <div className="space-y-2.5">
          <button
            type="submit"
            disabled={isGenerating || isCompressing || isProcessingVideo}
            className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-6 text-base font-bold text-[#09090B] transition-transform duration-150 hover:brightness-95 active:scale-[0.98] disabled:opacity-70"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>
                  Analyzing {filledFrames.length > 0 ? `${filledFrames.length} Frame${filledFrames.length > 1 ? 's' : ''}` : 'Topic'} &amp; IST Timing...
                </span>
              </>
            ) : (
              <>
                <Zap className="h-5 w-5 fill-current" aria-hidden="true" />
                <span>Generate Upload Pack</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleQuickTimingClick}
            disabled={isCheckingTiming || isGenerating}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#8B5CF6]/50 bg-[#18181B] px-5 text-sm font-semibold text-[#FAFAFA] transition-colors duration-150 hover:border-[#8B5CF6] hover:bg-[#8B5CF6]/15 active:scale-[0.98] disabled:opacity-60"
          >
            {isCheckingTiming ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#C4B5FD]" aria-hidden="true" />
                <span>Checking live IST window...</span>
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
                <span>Kab Upload Karun? (Instant IST Check)</span>
              </>
            )}
          </button>
        </div>

        {/* Subtle PWA Install Banner */}
        {showInstallBanner && (
          <div
            data-testid="pwa-install-banner"
            className="rounded-2xl border border-[#27272A] bg-[#18181B] p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#FAFAFA]">
                  Install App on Home Screen
                </p>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Launch PackPost full-screen like a native app right before posting.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C4F82A]/50 bg-[#C4F82A]/12 px-3 text-xs font-semibold text-[#C4F82A] transition-colors hover:bg-[#C4F82A]/20 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pwa.isInstallable ? 'Install' : 'How to Add'}</span>
                </button>
                <button
                  type="button"
                  aria-label="Dismiss install banner"
                  onClick={handleDismissInstallBanner}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#A1A1AA] hover:text-[#FAFAFA]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {showIOSGuide && (
              <p className="mt-3 border-t border-[#27272A] pt-3 text-xs leading-relaxed text-[#A1A1AA]">
                {pwa.isIOS
                  ? 'On Safari, tap the Share icon at the bottom of your screen, then choose "Add to Home Screen".'
                  : 'Open your browser menu (⋮) and tap "Install app" or "Add to Home screen".'}
              </p>
            )}
          </div>
        )}
      </form>

      {/* Right Column: Skeleton Loader, Live Generated Pack, or Instant Upload Timer */}
      <div ref={resultSectionRef} className="min-w-0 space-y-5 lg:col-span-6">
        {isGenerating ? (
          <PackSkeletonLoader
            frameCount={filledFrames.length}
            statusText={
              isProcessingVideo
                ? videoStatusText
                : filledFrames.length > 0
                  ? `Analyzing ${filledFrames.length} Reel frames & audio...`
                  : 'Reading your topic & IST window...'
            }
          />
        ) : (
          <>
            {!activePack && quickTiming && (
              <UploadTimerCard
                timing={quickTiming}
                platformLabel={activePlatformMeta.label}
                topic={topic}
                onNotify={onNotify}
              />
            )}

            {activePack ? (
              <PackResultView
                pack={activePack}
                onCopySuccess={(label) => onNotify(label, 'lime')}
                onSendToCover={(hooks, selectedHook, targetPlatform) =>
                  onOpenCoverStudio(hooks, selectedHook, targetPlatform)
                }
                onRegionalAdapt={onRegionalAdapt}
                adaptingLanguage={adaptingLanguage}
              />
            ) : (
              <div className="flex min-h-[300px] flex-col justify-between rounded-2xl border border-[#27272A] bg-[#18181B] p-6">
                <div>
                  <h2 className="font-[var(--font-display)] text-lg font-bold text-[#FAFAFA]">
                    Ready for your next upload
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                    Upload a Reel video (MP4/MOV) or 4 key frames so Gemini reads your spoken audio and visual progression, or tap{' '}
                    <span className="font-medium text-[#FAFAFA]">Kab Upload Karun?</span> to check the best live IST slot right now.
                  </p>
                </div>

                <div className="mt-6 space-y-3 border-t border-[#27272A] pt-5">
                  <p className="text-xs font-medium text-[#A1A1AA]">Try a quick topic:</p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      '50kg bodyweight 135kg deadlift PR, raw gym clip',
                      '3 lighting tweaks under ₹999 for crisp talking-head reels',
                      '₹500 mic vs ₹15,000 mic blind audio test',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          onTopicChange(sample);
                          setTopicError(null);
                        }}
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-left text-xs font-medium text-[#FAFAFA] transition-colors hover:border-[#8B5CF6]/60"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
