import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CompressedImageAsset,
  CoverStudioSettings,
  CreatorVoiceProfile,
  DailyUsageQuota,
  GoalId,
  MAX_UPLOAD_FRAMES,
  PLATFORMS,
  PlatformId,
  RegionalLanguage,
  TabId,
  UploadPack,
  UploadTiming,
} from './types/packpost';
import {
  clearHistory,
  deletePackFromHistory,
  getEffectiveNicheLabel,
  incrementDailyUsage,
  loadDailyUsage,
  loadHistory,
  loadVoiceProfile,
  savePackToHistory,
  saveVoiceProfile,
} from './utils/storage';
import { revokeImageAsset } from './utils/imageCompress';
import {
  adaptPackToRegionalLanguage,
  checkBestUploadTimingWithAI,
  generateUploadPackWithAI,
} from './services/aiService';
import { BottomNav, TopHeader } from './components/Navigation';
import { CreateTab } from './components/CreateTab';
import { CoverStudioTab } from './components/CoverStudioTab';
import { HistoryTab } from './components/HistoryTab';
import { VoiceTab } from './components/VoiceTab';
import { UpgradeModal } from './components/UpgradeModal';
import { Toast, ToastMessage } from './components/Toast';
import { useOnlineStatus } from './utils/usePWAInstall';

const EMPTY_FRAMES: (CompressedImageAsset | null)[] = Array.from(
  { length: MAX_UPLOAD_FRAMES },
  () => null
);

const INITIAL_COVER_SETTINGS: CoverStudioSettings = {
  headline: 'STOP SCROLLING',
  signalLabel: 'NEW BREAKDOWN',
  aspectRatio: '9:16',
  template: 'dark-bottom-fade',
  fontFamily: 'Anton',
  fontSize: 78,
  yOffset: 0,
  contrast: 108,
  brightness: 98,
  gradientOpacity: 62,
  accentColor: '#C4F82A',
  show45SafeZone: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('create');
  const [voiceProfile, setVoiceProfile] = useState<CreatorVoiceProfile>(() =>
    loadVoiceProfile()
  );
  const [history, setHistory] = useState<UploadPack[]>(() => loadHistory());
  const [quota, setQuota] = useState<DailyUsageQuota>(() => loadDailyUsage());
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [bypassPayments, setBypassPayments] = useState(true);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    let active = true;
    fetch('/api/runtime-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg) => {
        if (active && cfg && typeof cfg.bypassPayments === 'boolean') {
          setBypassPayments(cfg.bypassPayments);
        }
      })
      .catch(() => {
        // Default to localStorage preview mode when runtime config is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Create screen state (multi-frame 1–4 + selected cover index + contextual A/B toggles)
  const [platform, setPlatform] = useState<PlatformId>('instagram-reels');
  const [topic, setTopic] = useState('');
  const [goal, setGoal] = useState<GoalId>('maximize-reach');
  const [enableTrialReelsAB, setEnableTrialReelsAB] = useState(false);
  const [enableYouTubeAB, setEnableYouTubeAB] = useState(false);
  const [frames, setFrames] = useState<(CompressedImageAsset | null)[]>(EMPTY_FRAMES);
  const [coverFrameIndex, setCoverFrameIndex] = useState<number>(0);
  const [videoAudio, setVideoAudio] = useState<{ base64: string; mimeType: string } | null>(null);

  const handleVideoExtracted = useCallback((audio: { base64: string; mimeType: string }) => {
    setVideoAudio(audio);
  }, []);

  const [activePack, setActivePack] = useState<UploadPack | null>(null);
  const [quickTiming, setQuickTiming] = useState<UploadTiming | null>(null);
  const [hasGeneratedFirstPack, setHasGeneratedFirstPack] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isCheckingTiming, setIsCheckingTiming] = useState(false);
  const [adaptingLanguage, setAdaptingLanguage] = useState<RegionalLanguage | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Cover Studio state
  const [coverSettings, setCoverSettings] = useState<CoverStudioSettings>(
    INITIAL_COVER_SETTINGS
  );
  const [suggestedCoverHooks, setSuggestedCoverHooks] = useState<string[]>([
    'FIX YOUR LIGHTING',
    'STOP BLAMING CAMERA',
    '₹999 STUDIO LOOK',
  ]);

  // Instant Toast state
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const framesRef = useRef<(CompressedImageAsset | null)[]>(frames);
  framesRef.current = frames;

  const notify = useCallback((text: string, tone: 'lime' | 'violet' = 'lime') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      framesRef.current.forEach((asset) => revokeImageAsset(asset));
    };
  }, []);

  const handleAddFrames = useCallback(
    (incoming: CompressedImageAsset[], targetSlotIndex?: number) => {
      setFrames((prev) => {
        const next = [...prev];
        let assignedFirstIndex: number | null = null;

        if (targetSlotIndex !== undefined && incoming[0]) {
          if (next[targetSlotIndex]) {
            revokeImageAsset(next[targetSlotIndex]);
          }
          next[targetSlotIndex] = incoming[0];
          assignedFirstIndex = targetSlotIndex;
        } else {
          let cursor = 0;
          for (const asset of incoming) {
            while (cursor < MAX_UPLOAD_FRAMES && next[cursor] !== null) {
              cursor++;
            }
            if (cursor >= MAX_UPLOAD_FRAMES) {
              revokeImageAsset(asset);
              break;
            }
            next[cursor] = asset;
            if (assignedFirstIndex === null) {
              assignedFirstIndex = cursor;
            }
            cursor++;
          }
        }

        // Default cover selection to Frame 1 (index 0) when present, otherwise first available frame
        setCoverFrameIndex((currentIdx) => {
          if (next[currentIdx] !== null) return currentIdx;
          if (next[0] !== null) return 0;
          if (assignedFirstIndex !== null) return assignedFirstIndex;
          const firstFilled = next.findIndex((item) => item !== null);
          return firstFilled >= 0 ? firstFilled : 0;
        });

        return next;
      });
    },
    []
  );

  const handleRemoveFrame = useCallback((slotIndex: number) => {
    setFrames((prev) => {
      const next = [...prev];
      if (next[slotIndex]) {
        revokeImageAsset(next[slotIndex]);
      }
      next[slotIndex] = null;

      setCoverFrameIndex((currentIdx) => {
        if (currentIdx !== slotIndex && next[currentIdx] !== null) {
          return currentIdx;
        }
        const firstFilled = next.findIndex((item) => item !== null);
        return firstFilled >= 0 ? firstFilled : 0;
      });

      return next;
    });
  }, []);

  const handleSelectCoverFrame = useCallback(
    (slotIndex: number) => {
      setCoverFrameIndex(slotIndex);
      notify(`Frame ${slotIndex + 1} active in Cover Studio`, 'lime');
    },
    [notify]
  );

  const handleDirectCoverUpload = useCallback(
    (asset: CompressedImageAsset) => {
      handleAddFrames([asset], coverFrameIndex);
    },
    [coverFrameIndex, handleAddFrames]
  );

  const handleSaveVoice = useCallback(
    (nextProfile: CreatorVoiceProfile) => {
      const saved = saveVoiceProfile(nextProfile);
      setVoiceProfile(saved);
      notify('Saved!', 'lime');
    },
    [notify]
  );

  const handleGeneratePack = useCallback(async () => {
    const latestQuota = loadDailyUsage();
    setQuota(latestQuota);
    if (latestQuota.plan === 'free' && latestQuota.used >= latestQuota.limit) {
      setUpgradeModalOpen(true);
      notify('Daily free limit reached — unlock Creator Pass', 'violet');
      return;
    }

    setApiError(null);
    setIsGenerating(true);
    try {
      const generated = await generateUploadPackWithAI({
        platform,
        topic,
        goal,
        voice: voiceProfile,
        frames,
        videoAudioBase64: videoAudio?.base64 || null,
        videoAudioMimeType: videoAudio?.mimeType || null,
        enableTrialReelsAB: platform === 'instagram-reels' && enableTrialReelsAB,
        enableYouTubeAB:
          (platform === 'youtube-shorts' || platform === 'youtube-video') &&
          enableYouTubeAB,
      });

      const updatedQuota = incrementDailyUsage();
      setQuota(updatedQuota);

      const updatedHistory = savePackToHistory(generated);
      setHistory(updatedHistory);
      setActivePack(generated);
      setHasGeneratedFirstPack(true);
      if (generated.uploadTiming) {
        setQuickTiming(generated.uploadTiming);
      }
      if (generated.thumbnailHooks.length > 0) {
        setSuggestedCoverHooks(generated.thumbnailHooks);
      }
      if (generated.autoCoverPlan) {
        setCoverFrameIndex(generated.autoCoverPlan.bestFrameIndex);
        setCoverSettings((prev) => ({
          ...prev,
          template: generated.autoCoverPlan!.recommendedTemplate,
          headline: generated.thumbnailHooks[0] ?? prev.headline,
          accentColor: generated.autoCoverPlan!.recommendedAccentColor || '#C4F82A',
          aspectRatio:
            PLATFORMS.find((p) => p.id === platform)?.defaultAspect ?? prev.aspectRatio,
        }));
      } else {
        setCoverSettings((prev) => ({
          ...prev,
          headline: generated.thumbnailHooks[0] ?? prev.headline,
          aspectRatio:
            PLATFORMS.find((p) => p.id === platform)?.defaultAspect ?? prev.aspectRatio,
        }));
      }
      notify('Upload Pack + IST Timer ready!', 'lime');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate Upload Pack right now.';
      if (message === 'DAILYLIMITREACHED') {
        setUpgradeModalOpen(true);
        notify('Daily free limit reached — unlock Creator Pass', 'violet');
      } else {
        setApiError(message);
        notify('Generation failed — check message', 'violet');
      }
    } finally {
      setIsGenerating(false);
    }
  }, [
    enableTrialReelsAB,
    enableYouTubeAB,
    frames,
    goal,
    notify,
    platform,
    topic,
    voiceProfile,
  ]);

  const handleQuickTimingCheck = useCallback(async () => {
    setApiError(null);
    setIsCheckingTiming(true);
    try {
      const timing = await checkBestUploadTimingWithAI({
        platform,
        topic,
        voice: voiceProfile,
      });
      setQuickTiming(timing);
      setActivePack((current) =>
        current ? { ...current, uploadTiming: timing } : null
      );
      notify(`Best slot: ${timing.displayTimeIST}`, 'lime');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to fetch IST upload timing.';
      setApiError(message);
      notify('Timing check failed', 'violet');
    } finally {
      setIsCheckingTiming(false);
    }
  }, [notify, platform, topic, voiceProfile]);

  const handleRegionalAdapt = useCallback(
    async (language: RegionalLanguage, targetPack: UploadPack) => {
      setAdaptingLanguage(language);
      try {
        const adaptation = await adaptPackToRegionalLanguage({
          targetLanguage: language,
          pack: targetPack,
        });

        const updatedPack: UploadPack = {
          ...targetPack,
          regionalAdapt: adaptation,
        };

        setActivePack((curr) => (curr?.id === updatedPack.id ? updatedPack : curr));
        const nextHistory = savePackToHistory(updatedPack);
        setHistory(nextHistory);
        notify(`Adapted to ${language}!`, 'lime');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : `Could not adapt to ${language}.`;
        notify(msg, 'violet');
      } finally {
        setAdaptingLanguage(null);
      }
    },
    [notify]
  );

  const handleOpenCoverStudio = useCallback(
    (hooks?: string[], selectedHook?: string, targetPlatform?: PlatformId) => {
      if (hooks && hooks.length > 0) {
        setSuggestedCoverHooks(hooks);
      }
      setCoverSettings((prev) => ({
        ...prev,
        headline: selectedHook?.trim() ? selectedHook : prev.headline,
        aspectRatio: targetPlatform
          ? PLATFORMS.find((p) => p.id === targetPlatform)?.defaultAspect ?? prev.aspectRatio
          : prev.aspectRatio,
      }));
      setActiveTab('cover');
    },
    []
  );

  const handleDeleteHistoryPack = useCallback(
    (packId: string) => {
      const next = deletePackFromHistory(packId);
      setHistory(next);
      setActivePack((current) => (current?.id === packId ? null : current));
      notify('Removed from history', 'violet');
    },
    [notify]
  );

  const handleClearHistory = useCallback(() => {
    const next = clearHistory();
    setHistory(next);
    notify('History cleared', 'violet');
  }, [notify]);

  const handleCreateNew = useCallback(() => {
    setActiveTab('create');
    setTopic('');
    setActivePack(null);
    setApiError(null);
  }, []);

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA]">
      <TopHeader
        activeTab={activeTab}
        quota={quota}
        onSelectTab={setActiveTab}
        onOpenUpgrade={() => setUpgradeModalOpen(true)}
      />

      <main className="pb-safe-nav mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-7 lg:pb-12 lg:pt-8">
        {!isOnline && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#FACC15]/40 bg-[#FACC15]/10 px-4 py-2.5 text-xs font-medium text-[#FACC15]"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#FACC15]" aria-hidden="true" />
            <span>You&apos;re offline — Cover Studio and saved History remain available on device.</span>
          </div>
        )}

        {activeTab === 'create' && (
          <CreateTab
            platform={platform}
            onPlatformChange={setPlatform}
            topic={topic}
            onTopicChange={setTopic}
            goal={goal}
            onGoalChange={setGoal}
            enableTrialReelsAB={enableTrialReelsAB}
            onToggleTrialReelsAB={setEnableTrialReelsAB}
            enableYouTubeAB={enableYouTubeAB}
            onToggleYouTubeAB={setEnableYouTubeAB}
            voice={voiceProfile}
            frames={frames}
            coverFrameIndex={coverFrameIndex}
            onAddFrames={handleAddFrames}
            onRemoveFrame={handleRemoveFrame}
            onSelectCoverFrame={handleSelectCoverFrame}
            onVideoExtracted={handleVideoExtracted}
            activePack={activePack}
            quickTiming={quickTiming}
            hasGeneratedFirstPack={hasGeneratedFirstPack}
            isGenerating={isGenerating}
            isCheckingTiming={isCheckingTiming}
            adaptingLanguage={adaptingLanguage}
            apiError={apiError}
            onGenerate={() => void handleGeneratePack()}
            onCheckTiming={() => void handleQuickTimingCheck()}
            onRegionalAdapt={handleRegionalAdapt}
            onVoiceChange={handleSaveVoice}
            onOpenCoverStudio={handleOpenCoverStudio}
            onNotify={notify}
          />
        )}

        {activeTab === 'cover' && (
          <CoverStudioTab
            frames={frames}
            coverFrameIndex={coverFrameIndex}
            onSelectCoverFrame={handleSelectCoverFrame}
            onUploadDirectPhoto={handleDirectCoverUpload}
            suggestedHooks={suggestedCoverHooks}
            topic={activePack?.topic || topic}
            niche={getEffectiveNicheLabel(voiceProfile)}
            settings={coverSettings}
            onSettingsChange={setCoverSettings}
            onNotify={notify}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            history={history}
            onDeletePack={handleDeleteHistoryPack}
            onClearAll={handleClearHistory}
            onCreateNew={handleCreateNew}
            onSendToCover={(hooks, selectedHook, targetPlatform) =>
              handleOpenCoverStudio(hooks, selectedHook, targetPlatform)
            }
            onRegionalAdapt={handleRegionalAdapt}
            adaptingLanguage={adaptingLanguage}
            onNotify={notify}
          />
        )}

        {activeTab === 'voice' && (
          <VoiceTab profile={voiceProfile} onSaveProfile={handleSaveVoice} />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <UpgradeModal
        isOpen={upgradeModalOpen}
        quota={quota}
        bypassPayments={bypassPayments}
        onClose={() => setUpgradeModalOpen(false)}
        onNotify={notify}
        onSuccess={() => {
          setQuota(loadDailyUsage());
          setUpgradeModalOpen(false);
        }}
      />

      <Toast toast={toast} />
    </div>
  );
}
