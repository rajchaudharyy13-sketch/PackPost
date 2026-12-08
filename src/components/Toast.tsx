import { Check } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'lime' | 'violet';
}

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  const isViolet = toast.tone === 'violet';

  return (
    <div
      role="status"
      aria-live="polite"
      className="bottom-safe-toast fixed left-1/2 z-50 -translate-x-1/2 lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0 pointer-events-none"
    >
      <div
        className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl transition-all duration-150 ${
          isViolet
            ? 'border-[#8B5CF6]/50 bg-[#18181B] text-[#FAFAFA]'
            : 'border-[#C4F82A]/50 bg-[#18181B] text-[#FAFAFA]'
        }`}
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            isViolet ? 'bg-[#8B5CF6] text-[#FAFAFA]' : 'bg-[#C4F82A] text-[#09090B]'
          }`}
        >
          <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
        </span>
        <span className="whitespace-nowrap">{toast.text}</span>
      </div>
    </div>
  );
}
