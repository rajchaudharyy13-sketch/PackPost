import { useState } from 'react';
import {
  Check,
  Copy,
  Image as ImageIcon,
  Languages,
  Loader2,
  Music2,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  GOALS,
  PLATFORMS,
  REGIONAL_LANGUAGES,
  RegionalLanguage,
  UploadPack,
} from '../types/packpost';
import { formatFullCaptionAndTags } from '../services/packGenerator';
import { normalizeTrialReelHooks, parseTrialReelHookParts } from '../utils/trialReels';
import { UploadTimerCard } from './UploadTimerCard';

interface PackResultViewProps {
  pack: UploadPack;
  onCopySuccess: (label: string) => void;
  onSendToCover: (hooks: string[], selectedHook: string, platform: UploadPack['platform']) => void;
  onRegionalAdapt?: (language: RegionalLanguage, pack: UploadPack) => Promise<void>;
  adaptingLanguage?: RegionalLanguage | null;
  compactHeader?: boolean;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PackResultView({
  pack,
  onCopySuccess,
  onSendToCover,
  onRegionalAdapt,
  adaptingLanguage = null,
  compactHeader = false,
}: PackResultViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const platformMeta = PLATFORMS.find((p) => p.id === pack.platform) ?? PLATFORMS[0];
  const goalMeta = GOALS.find((g) => g.id === pack.goal);

  const copyText = async (key: string, text: string, toastLabel: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Clipboard fallback in restricted preview iframes
    }
    setCopiedKey(key);
    onCopySuccess(toastLabel);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1500);
  };

  const renderCopyButton = (key: string, text: string, toastLabel: string, ariaLabel: string) => {
    const isCopied = copiedKey === key;
    return (
      <button
        type="button"
        onClick={() => void copyText(key, text, toastLabel)}
        aria-label={ariaLabel}
        className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
          isCopied
            ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
            : 'border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46]'
        }`}
      >
        {isCopied ? (
          <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
        )}
        <span>{isCopied ? 'Copied!' : 'Copy'}</span>
      </button>
    );
  };

  const fullCaptionPayload = formatFullCaptionAndTags(pack);
  const hookCharLen = pack.captions.shortHook.length;
  const hookLimit = platformMeta.shortHookCharLimit;

  const trialHooks = Array.isArray(pack?.trialHooks)
    ? normalizeTrialReelHooks(pack.trialHooks)
    : Array.isArray(pack?.trialReelHooks)
      ? normalizeTrialReelHooks(pack.trialReelHooks)
      : [];

  const dmTriggerKeyword = (
    pack?.dmTriggerKeyword ||
    pack?.dmFunnel?.triggerKeyword ||
    'GUIDE'
  ).trim();
  const dmCaptionCTA = (
    pack?.dmCaptionCTA ||
    pack?.dmFunnel?.captionCTA ||
    ''
  ).trim();
  const dmReplyTemplate = (
    pack?.dmReplyTemplate ||
    pack?.dmFunnel?.dmReplyTemplate ||
    ''
  ).trim();

  const regionalHook = (
    pack?.regionalAdapt?.localizedHook ||
    pack?.regionalAdapt?.shortHook ||
    ''
  ).trim();
  const regionalCaption = (
    pack?.regionalAdapt?.localizedCaption ||
    pack?.regionalAdapt?.story ||
    ''
  ).trim();
  const regionalCoverText = (
    pack?.regionalAdapt?.localizedCoverText ||
    pack?.regionalAdapt?.thumbnailHook ||
    ''
  ).trim();

  return (
    <div className="min-w-0 space-y-4" data-testid="pack-result-view">
      {/* 1. TOP CARD: Best Upload Timer */}
      {pack.uploadTiming && (
        <UploadTimerCard
          timing={pack.uploadTiming}
          platformLabel={platformMeta.label}
          topic={pack.topic}
          onNotify={(msg) => onCopySuccess(msg)}
        />
      )}

      {/* Auto-Generated Cover Ready Card */}
      {pack.autoCoverPlan && (
        <div className="rounded-2xl border border-[#C4F82A]/40 bg-[#18181B] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C4F82A]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Auto-Generated Cover Ready</span>
            </div>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Template: <strong className="text-[#FAFAFA]">{pack.autoCoverPlan.recommendedTemplate}</strong> (Frame {pack.autoCoverPlan.bestFrameIndex + 1})
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onSendToCover(
                pack.thumbnailHooks,
                pack.thumbnailHooks[0] ?? pack.topic.slice(0, 24).toUpperCase(),
                pack.platform
              )
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#C4F82A] px-3.5 text-xs font-bold text-[#09090B] transition-transform hover:brightness-95"
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Customize in Studio</span>
          </button>
        </div>
      )}

      {/* 2. Primary Action Bar + Cover Studio Handoff */}
      <div className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
          <span className="font-semibold text-[#FAFAFA]">{platformMeta.label}</span>
          <span aria-hidden="true">·</span>
          <span>{goalMeta?.label ?? pack.goal}</span>
          <span aria-hidden="true">·</span>
          <span>{pack.voiceSnapshot.language}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatShortDate(pack.createdAt)}</span>
        </div>

        <h3
          className={`mt-2 break-words font-[var(--font-display)] font-bold tracking-tight text-[#FAFAFA] text-balance ${
            compactHeader ? 'text-lg' : 'text-xl'
          }`}
        >
          {pack.topic}
        </h3>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() =>
              void copyText('full-caption', fullCaptionPayload, 'Full caption + tags copied!')
            }
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors duration-150 active:scale-[0.98] whitespace-nowrap ${
              copiedKey === 'full-caption'
                ? 'bg-[#22C55E] text-[#09090B]'
                : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]'
            }`}
          >
            {copiedKey === 'full-caption' ? (
              <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {copiedKey === 'full-caption' ? 'Copied!' : 'Copy Full Caption + Tags'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onSendToCover(
                pack.thumbnailHooks,
                pack.thumbnailHooks[0] ?? pack.topic.slice(0, 24).toUpperCase(),
                pack.platform
              )
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#C4F82A]/50 bg-[#C4F82A]/12 px-4 text-sm font-semibold text-[#C4F82A] transition-colors hover:bg-[#C4F82A]/20 active:scale-[0.98] whitespace-nowrap"
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            <span>Open in Cover Studio</span>
          </button>
        </div>
      </div>

      {/* 3. Captions Card (Short Hook + Story + Question Hook) */}
      <section className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
              Captions
            </h4>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
              Hook {hookCharLen}/{hookLimit} chars · Story {pack.captions.story.length} chars
            </p>
          </div>
          {renderCopyButton(
            'captions-card',
            `${pack.captions.shortHook}\n\n${pack.captions.story}\n\n${pack.captions.questionHook}`,
            'Captions copied!',
            'Copy captions'
          )}
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA]">
              <span className="font-medium text-[#C4F82A]">Short Hook</span>
              <span
                className={`font-mono tabular-nums ${
                  hookCharLen <= hookLimit ? 'text-[#22C55E]' : 'text-[#FACC15]'
                }`}
              >
                {hookCharLen} chars
              </span>
            </div>
            <p className="mt-1.5 break-words text-sm font-semibold leading-relaxed text-[#FAFAFA]">
              {pack.captions.shortHook}
            </p>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#A1A1AA]">Story Caption</span>
            <p className="mt-1.5 break-words whitespace-pre-line text-sm leading-relaxed text-[#FAFAFA]/95">
              {pack.captions.story}
            </p>
          </div>

          {pack.captions.questionHook && (
            <div className="border-t border-[#27272A] pt-3">
              <span className="block text-xs font-medium text-[#A1A1AA]">
                Comment / DM Trigger Line
              </span>
              <p className="mt-1 break-words text-sm text-[#FAFAFA]">
                {pack.captions.questionHook}
              </p>
            </div>
          )}
        </div>

        {/* Regional Adapt Chips */}
        {onRegionalAdapt && (
          <div className="mt-4 border-t border-[#27272A] pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FAFAFA]">
              <Languages className="h-3.5 w-3.5 text-[#8B5CF6]" aria-hidden="true" />
              <span>Regional Adapt</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Regional Adapt">
              {REGIONAL_LANGUAGES.map((lang) => {
                const isLoading = adaptingLanguage === lang;
                const isActive = pack.regionalAdapt?.language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    disabled={adaptingLanguage !== null}
                    onClick={() => void onRegionalAdapt(lang, pack)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                        : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:border-[#8B5CF6]/60 hover:text-[#FAFAFA]'
                    }`}
                  >
                    {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>{lang}</span>
                  </button>
                );
              })}
            </div>

            {pack.regionalAdapt && (
              <div
                data-testid="regional-adapt-output"
                className="mt-3.5 space-y-3 rounded-xl border border-[#8B5CF6]/40 bg-[#09090B] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#C4B5FD]">
                    {pack.regionalAdapt.language} Adaptation
                  </span>
                  {renderCopyButton(
                    'regional-copy-all',
                    `${regionalHook}\n\n${regionalCaption}`,
                    `${pack.regionalAdapt.language} caption copied!`,
                    'Copy all regional text'
                  )}
                </div>

                {regionalHook && (
                  <div className="flex items-start justify-between gap-2.5 rounded-xl border border-[#27272A] bg-[#18181B]/70 p-3">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium text-[#A1A1AA]">
                        Localized Hook
                      </span>
                      <p className="mt-1 break-words text-sm font-semibold text-[#FAFAFA]">
                        {regionalHook}
                      </p>
                    </div>
                    {renderCopyButton(
                      'regional-copy-hook',
                      regionalHook,
                      `${pack.regionalAdapt.language} hook copied!`,
                      'Copy localized hook'
                    )}
                  </div>
                )}

                {regionalCaption && (
                  <div className="flex items-start justify-between gap-2.5 rounded-xl border border-[#27272A] bg-[#18181B]/70 p-3">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium text-[#A1A1AA]">
                        Localized Caption
                      </span>
                      <p className="mt-1 break-words whitespace-pre-line text-sm leading-relaxed text-[#FAFAFA]/90">
                        {regionalCaption}
                      </p>
                    </div>
                    {renderCopyButton(
                      'regional-copy-caption',
                      regionalCaption,
                      `${pack.regionalAdapt.language} caption copied!`,
                      'Copy localized caption'
                    )}
                  </div>
                )}

                {regionalCoverText && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#27272A] pt-3">
                    <span className="text-xs text-[#A1A1AA]">
                      Cover Text:{' '}
                      <strong className="text-[#C4F82A]">{regionalCoverText}</strong>
                    </span>
                    <button
                      type="button"
                      data-testid="apply-regional-cover-btn"
                      onClick={() =>
                        onSendToCover(
                          [regionalCoverText, ...pack.thumbnailHooks].slice(0, 3),
                          regionalCoverText,
                          pack.platform
                        )
                      }
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-[#C4F82A]/50 bg-[#C4F82A]/12 px-3.5 text-xs font-semibold text-[#C4F82A] transition-colors hover:bg-[#C4F82A]/20 whitespace-nowrap"
                    >
                      Apply Text to Cover Studio
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Thumbnail Hooks Card */}
      <section className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
        <div className="flex items-center justify-between gap-3">
          <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
            Thumbnail / Cover Hooks
          </h4>
          {renderCopyButton(
            'thumb-hooks',
            pack.thumbnailHooks.join('\n'),
            'Cover hooks copied!',
            'Copy thumbnail hooks'
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {pack.thumbnailHooks.map((hook, idx) => (
            <button
              key={`${hook}-${idx}`}
              type="button"
              onClick={() => onSendToCover(pack.thumbnailHooks, hook, pack.platform)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 text-xs font-bold tracking-wide text-[#FAFAFA] transition-colors hover:border-[#C4F82A] hover:text-[#C4F82A]"
            >
              <span>{hook}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Trial Reels 3-Hook A/B Mode (if present) */}
      {Array.isArray(trialHooks) && trialHooks.length > 0 && (
        <section
          data-testid="trial-reels-card"
          className="min-w-0 rounded-2xl border border-[#8B5CF6]/40 bg-[#18181B] p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
                Trial Reels 3-Hook A/B Mode
              </h4>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Test 3 opening angles with non-followers before picking a winner
              </p>
            </div>
            {renderCopyButton(
              'trial-reels-all',
              trialHooks.join('\n\n'),
              'All Trial Reels hooks copied!',
              'Copy all Trial Reels hooks'
            )}
          </div>
          <div className="mt-3.5 space-y-2.5">
            {trialHooks.map((hookString, idx) => {
              const parsedHook = parseTrialReelHookParts(hookString);
              return (
                <div
                  key={`${idx}-${hookString.slice(0, 24)}`}
                  data-testid={`trial-reel-hook-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#27272A] bg-[#09090B] p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    {parsedHook.label && (
                      <span className="block text-xs font-semibold text-[#C4B5FD]">
                        {parsedHook.label}
                      </span>
                    )}
                    <p
                      className={`${
                        parsedHook.label ? 'mt-1' : ''
                      } break-words text-sm leading-relaxed text-[#FAFAFA]`}
                    >
                      {parsedHook.line}
                    </p>
                    {parsedHook.onScreenText && (
                      <p className="mt-1.5 break-words font-mono text-xs text-[#C4F82A]">
                        On-Screen: {parsedHook.onScreenText}
                      </p>
                    )}
                  </div>
                  {renderCopyButton(
                    `trial-reel-hook-${idx}`,
                    parsedHook.raw,
                    `Trial Reel hook ${idx + 1} copied!`,
                    `Copy Trial Reel hook ${idx + 1}`
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. YouTube 3-Angle A/B Matrix (if present) */}
      {pack.youtubeABMatrix && pack.youtubeABMatrix.length > 0 && (
        <section
          data-testid="youtube-ab-card"
          className="min-w-0 rounded-2xl border border-[#8B5CF6]/40 bg-[#18181B] p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
                YouTube 3-Angle A/B Matrix
              </h4>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Ready for YouTube Test &amp; Compare
              </p>
            </div>
            {renderCopyButton(
              'yt-ab',
              pack.youtubeABMatrix
                .map(
                  (v) =>
                    `[${v.angle}] ${v.title}\nThumbnail: ${v.thumbnailText}\nVisual: ${v.visualConcept}`
                )
                .join('\n\n'),
              'YouTube A/B Matrix copied!',
              'Copy YouTube A/B Matrix'
            )}
          </div>
          <div className="mt-3.5 divide-y divide-[#27272A]">
            {pack.youtubeABMatrix.map((item, idx) => (
              <div key={idx} className="py-3 first:pt-1 last:pb-0">
                <span className="text-xs font-semibold text-[#C4B5FD]">{item.angle}</span>
                <p className="mt-1 text-sm font-semibold text-[#FAFAFA]">{item.title}</p>
                <p className="mt-1 font-mono text-xs text-[#C4F82A]">
                  Thumb: {item.thumbnailText}
                </p>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">{item.visualConcept}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. SEO Keywords + 3-5 Niche Hashtags */}
      <section className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
              SEO Keywords &amp; Niche Tags
            </h4>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
              {pack.seoKeywords.length} search phrases · {pack.hashtags.length} niche tags
            </p>
          </div>
          {renderCopyButton(
            'seo-tags',
            `${pack.hashtags.join(' ')}\n\nKeywords: ${pack.seoKeywords.join(', ')}`,
            'SEO & hashtags copied!',
            'Copy SEO keywords and hashtags'
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-sm font-semibold text-[#C4B5FD]">
          {pack.hashtags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>

        {pack.seoKeywords.length > 0 && (
          <div className="mt-3 border-t border-[#27272A] pt-3 text-xs leading-relaxed text-[#A1A1AA]">
            {pack.seoKeywords.join(' · ')}
          </div>
        )}
      </section>

      {/* 8. Pinned Comment & DM Funnel */}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
              Pinned Comment
            </h4>
            {renderCopyButton(
              'pinned',
              pack.pinnedComment,
              'Pinned comment copied!',
              'Copy pinned comment'
            )}
          </div>
          <p className="mt-2.5 break-words text-sm leading-relaxed text-[#FAFAFA]/90">
            {pack.pinnedComment}
          </p>
        </section>

        <section
          data-testid="dm-funnel-card"
          className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Send className="h-3.5 w-3.5 text-[#C4F82A]" aria-hidden="true" />
              <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
                Comment-to-DM Funnel
              </h4>
            </div>
            {renderCopyButton(
              'dm-funnel-all',
              `Keyword: ${dmTriggerKeyword}\nCaption CTA: ${dmCaptionCTA}\nDM Reply: ${dmReplyTemplate}`,
              'DM Funnel copied!',
              'Copy DM funnel'
            )}
          </div>

          <div className="mt-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2">
              <span className="text-xs text-[#A1A1AA]">Trigger Keyword</span>
              <span
                data-testid="dm-trigger-keyword"
                className="font-mono text-xs font-bold tracking-wider text-[#C4F82A]"
              >
                {dmTriggerKeyword}
              </span>
            </div>

            {dmCaptionCTA && (
              <div className="flex items-start justify-between gap-2.5 rounded-xl border border-[#27272A] bg-[#09090B] p-3">
                <div className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-[#A1A1AA]">
                    Caption CTA
                  </span>
                  <p
                    data-testid="dm-caption-cta"
                    className="mt-1 break-words text-xs leading-relaxed text-[#FAFAFA]"
                  >
                    {dmCaptionCTA}
                  </p>
                </div>
                {renderCopyButton(
                  'dm-cta-copy',
                  dmCaptionCTA,
                  'DM Caption CTA copied!',
                  'Copy DM caption CTA'
                )}
              </div>
            )}

            {dmReplyTemplate && (
              <div className="flex items-start justify-between gap-2.5 rounded-xl border border-[#27272A] bg-[#09090B] p-3">
                <div className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-[#A1A1AA]">
                    DM Reply Template
                  </span>
                  <p
                    data-testid="dm-reply-template"
                    className="mt-1 break-words text-xs leading-relaxed text-[#FAFAFA]/90"
                  >
                    {dmReplyTemplate}
                  </p>
                </div>
                {renderCopyButton(
                  'dm-reply-copy',
                  dmReplyTemplate,
                  'DM reply template copied!',
                  'Copy DM reply template'
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 9. Audio Suggestions & Pre-Post Checklist */}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Music2 className="h-3.5 w-3.5 text-[#8B5CF6]" aria-hidden="true" />
              <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
                Audio Search Terms
              </h4>
            </div>
            {renderCopyButton(
              'audio',
              pack.audioSuggestions.searchTerms.join('\n'),
              'Audio search terms copied!',
              'Copy audio search terms'
            )}
          </div>
          <p className="mt-1.5 text-xs text-[#A1A1AA]">
            {pack.audioSuggestions.mood}
            {pack.audioSuggestions.bpmRange ? ` · ${pack.audioSuggestions.bpmRange}` : ''}
          </p>
          <ul className="mt-2.5 space-y-1.5 text-sm text-[#FAFAFA]/90">
            {pack.audioSuggestions.searchTerms.map((term, idx) => (
              <li key={idx} className="font-mono text-xs">
                &ldquo;{term}&rdquo;
              </li>
            ))}
          </ul>
        </section>

        <section className="min-w-0 rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
          <h4 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
            Pre-Post Checklist
          </h4>
          <ul className="mt-2.5 space-y-2 text-sm text-[#A1A1AA]">
            {pack.prePostChecklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 font-mono text-xs tabular-nums text-[#C4F82A]">
                  {idx + 1}.
                </span>
                <span className="text-[#FAFAFA]/85">{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
