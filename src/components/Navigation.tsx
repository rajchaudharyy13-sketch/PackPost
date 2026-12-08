import { Clock, Layers, Mic, Sparkles } from 'lucide-react';
import { DailyUsageQuota, TabId } from '../types/packpost';

interface TopHeaderProps {
  activeTab: TabId;
  quota: DailyUsageQuota;
  onSelectTab: (tab: TabId) => void;
  onOpenUpgrade: () => void;
}

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Sparkles }[] = [
  { id: 'create', label: 'Create', icon: Sparkles },
  { id: 'cover', label: 'Cover Studio', icon: Layers },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'voice', label: 'Voice', icon: Mic },
];

export function TopHeader({
  activeTab,
  quota,
  onSelectTab,
  onOpenUpgrade,
}: TopHeaderProps) {
  const isAtLimit = quota.plan === 'free' && quota.used >= quota.limit;

  return (
    <header className="pt-safe border-b border-[#27272A] bg-[#09090B]/95 lg:sticky lg:top-0 lg:z-30 lg:backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:h-16">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('create')}
          className="inline-flex min-h-[44px] items-center font-[var(--font-display)] text-xl font-extrabold tracking-tight text-[#FAFAFA] whitespace-nowrap shrink-0"
        >
          Pack<span className="text-[#C4F82A]">Post</span>
        </button>

        {/* Zone 2: Desktop Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 lg:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[44px] border-b-2 px-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#C4F82A] text-[#FAFAFA]'
                    : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Daily Usage Quota Counter -> Opens Upgrade Modal */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenUpgrade}
            data-testid="quota-counter-btn"
            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-3.5 font-mono text-xs font-semibold tabular-nums transition-colors duration-150 whitespace-nowrap shrink-0 ${
              quota.plan === 'creator-pass-30d'
                ? 'border-[#C4F82A]/60 bg-[#C4F82A]/15 text-[#C4F82A]'
                : isAtLimit
                  ? 'border-[#FACC15]/60 bg-[#FACC15]/15 text-[#FACC15]'
                  : 'border-[#27272A] bg-[#18181B] text-[#FAFAFA] hover:border-[#C4F82A]/60 hover:text-[#C4F82A]'
            }`}
          >
            {quota.plan === 'creator-pass-30d'
              ? 'PRO · Creator Pass'
              : `${quota.used}/${quota.limit} Free Today`}
          </button>
        </div>
      </div>
    </header>
  );
}

export function BottomNav({
  activeTab,
  onSelectTab,
}: {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}) {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-[#27272A] bg-[#09090B]/95 backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4 items-center px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 transition-colors duration-150 ${
                active ? 'text-[#C4F82A]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              <Icon
                className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
