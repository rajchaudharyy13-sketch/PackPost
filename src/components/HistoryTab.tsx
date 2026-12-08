import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Clock, Plus, Trash2 } from 'lucide-react';
import {
  PLATFORMS,
  PlatformId,
  RegionalLanguage,
  UploadPack,
} from '../types/packpost';
import { MAX_HISTORY_ITEMS } from '../utils/storage';
import { PackResultView } from './PackResultView';

interface HistoryTabProps {
  history: UploadPack[];
  onDeletePack: (packId: string) => void;
  onClearAll: () => void;
  onCreateNew: () => void;
  onSendToCover: (hooks: string[], selectedHook: string, platform: PlatformId) => void;
  onRegionalAdapt: (language: RegionalLanguage, pack: UploadPack) => Promise<void>;
  adaptingLanguage: RegionalLanguage | null;
  onNotify: (message: string, tone?: 'lime' | 'violet') => void;
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recent';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function HistoryTab({
  history,
  onDeletePack,
  onClearAll,
  onCreateNew,
  onSendToCover,
  onRegionalAdapt,
  adaptingLanguage,
  onNotify,
}: HistoryTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(history[0]?.id ?? null);
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);
  const [platformFilter, setPlatformFilter] = useState<PlatformId | 'all'>('all');

  const filteredHistory =
    platformFilter === 'all'
      ? history
      : history.filter((item) => item.platform === platformFilter);

  useEffect(() => {
    if (filteredHistory.length === 0) {
      setSelectedId(null);
      setMobileReaderOpen(false);
      return;
    }
    if (!selectedId || !filteredHistory.some((item) => item.id === selectedId)) {
      setSelectedId(filteredHistory[0].id);
    }
  }, [filteredHistory, selectedId]);

  const activePack = filteredHistory.find((item) => item.id === selectedId) ?? null;

  const openPack = (packId: string) => {
    setSelectedId(packId);
    setMobileReaderOpen(true);
  };

  if (history.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#27272A] bg-[#18181B] p-8 text-center">
        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#FAFAFA]">
          No saved packs yet
        </h1>
        <p className="mt-2 text-sm text-[#A1A1AA]">
          PackPost automatically stores your last {MAX_HISTORY_ITEMS} generated text packs locally for instant access.
        </p>
        <button
          type="button"
          onClick={onCreateNew}
          className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-5 text-sm font-bold text-[#09090B] transition-transform active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          <span>Create First Pack</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-[#FAFAFA] sm:text-3xl">
            Pack History
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            <span className="font-mono tabular-nums text-[#FAFAFA]">
              {history.length}/{MAX_HISTORY_ITEMS}
            </span>{' '}
            text packs saved locally · images never stored in cache
          </p>
        </div>

        <button
          type="button"
          onClick={onClearAll}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#EF4444]/40 hover:text-[#EF4444] whitespace-nowrap"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear History</span>
        </button>
      </div>

      {/* Platform Filter Tabs */}
      <div
        className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
        role="group"
        aria-label="Filter history by platform"
      >
        <button
          type="button"
          aria-pressed={platformFilter === 'all'}
          onClick={() => setPlatformFilter('all')}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            platformFilter === 'all'
              ? 'border-[#C4F82A] bg-[#C4F82A]/15 text-[#C4F82A]'
              : 'border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]'
          }`}
        >
          All ({history.length})
        </button>
        {PLATFORMS.map((p) => {
          const count = history.filter((item) => item.platform === p.id).length;
          if (count === 0) return null;
          const active = platformFilter === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setPlatformFilter(p.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#FAFAFA]'
                  : 'border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              {p.shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {/* Responsive Split: List + Reader */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div
          className={`min-w-0 space-y-2.5 lg:col-span-5 ${
            mobileReaderOpen ? 'hidden lg:block' : 'block'
          }`}
          data-testid="history-list"
        >
          {filteredHistory.map((item) => {
            const platformMeta = PLATFORMS.find((p) => p.id === item.platform);
            const isSelected = activePack?.id === item.id;
            return (
              <div
                key={item.id}
                className={`flex items-stretch overflow-hidden rounded-2xl border transition-colors ${
                  isSelected
                    ? 'border-[#8B5CF6] bg-[#18181B]'
                    : 'border-[#27272A] bg-[#18181B] hover:border-[#3F3F46]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openPack(item.id)}
                  className="flex min-h-[76px] min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3.5 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#A1A1AA]">
                      <span className="font-semibold text-[#C4B5FD]">
                        {platformMeta?.label ?? item.platform}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateLabel(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 break-words text-sm font-medium text-[#FAFAFA]">
                      {item.topic}
                    </p>
                    {item.uploadTiming?.displayTimeIST && (
                      <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#C4F82A]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{item.uploadTiming.displayTimeIST}</span>
                      </p>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeletePack(item.id)}
                  aria-label={`Delete '${item.topic}'`}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border-l border-[#27272A] px-3 text-[#71717A] transition-colors hover:bg-[#EF4444]/10 hover:text-[#EF4444]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Opened Pack Reader */}
        <div
          className={`min-w-0 lg:col-span-7 ${
            mobileReaderOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {activePack && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setMobileReaderOpen(false)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 text-sm font-medium text-[#FAFAFA] lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to History</span>
              </button>

              <PackResultView
                pack={activePack}
                compactHeader
                onCopySuccess={(label) => onNotify(label, 'lime')}
                onSendToCover={onSendToCover}
                onRegionalAdapt={onRegionalAdapt}
                adaptingLanguage={adaptingLanguage}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
