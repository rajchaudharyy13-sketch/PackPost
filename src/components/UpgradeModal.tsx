import { Check, Sparkles, X, Loader2, RotateCcw } from 'lucide-react';
import { DailyUsageQuota } from '../types/packpost';
import { useState } from 'react';
import { activateLocalCreatorPass, resetLocalCreatorPass } from '../utils/storage';

interface UpgradeModalProps {
  isOpen: boolean;
  quota: DailyUsageQuota;
  bypassPayments?: boolean;
  onClose: () => void;
  onNotify: (message: string, tone?: 'lime' | 'violet') => void;
  onSuccess: () => void;
}

const PASS_FEATURES = [
  'Unlimited daily Upload Packs across IG, YouTube & Facebook',
  'Multi-frame 4-shot visual analysis + Trial Reels & YouTube A/B Matrix',
  'Unlimited Regional Adaptations (Hindi, Marathi, Tamil, Telugu, Bengali, Kannada)',
  'Full-res 1080×1920 & 1280×720 HD Cover Studio exports with zero watermarks',
];

function formatExpiryDate(timestamp?: number): string {
  if (!timestamp) return '30 days';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return '30 days';
  }
}

export function UpgradeModal({
  isOpen,
  quota,
  bypassPayments = true,
  onClose,
  onNotify,
  onSuccess,
}: UpgradeModalProps) {
  const [loadingPlan, setLoadingPlan] = useState<'30-day' | 'yearly' | null>(null);

  if (!isOpen) return null;

  const isProActive = quota.plan === 'creator-pass-30d';
  const remaining = Math.max(0, quota.limit - quota.used);

  const handleCheckout = async (planType: '30-day' | 'yearly') => {
    setLoadingPlan(planType);
    try {
      const res = await fetch('/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planType }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start Creator Pass checkout');
      }

      // Preview mode bypass when RAZORPAY_KEY_ID is missing or set to "test"
      if (data.previewBypass || bypassPayments) {
        await fetch('/api/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpay_order_id: data.order_id,
            razorpay_payment_id: `pay_preview_${Date.now()}`,
            razorpay_signature: 'preview_bypass',
            planType,
          }),
        }).catch(() => undefined);

        activateLocalCreatorPass(planType);
        onNotify(
          planType === 'yearly'
            ? 'Yearly Creator Pass unlocked!'
            : '30-Day Creator Pass unlocked!',
          'lime'
        );
        onSuccess();
        onClose();
        return;
      }

      if (!data.order_id) {
        throw new Error(data.error || 'Could not create Razorpay order');
      }

      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay SDK'));
          document.body.appendChild(script);
        });
      }

      const options = {
        key: data.key_id,
        amount: data.amount,
        currency: data.currency || 'INR',
        name: 'PackPost Creator Pass',
        description:
          planType === 'yearly'
            ? 'Yearly Creator Pass (365 Days)'
            : '30-Day Creator Pass (₹79)',
        order_id: data.order_id,
        handler: async function (response: any) {
          const verifyRes = await fetch('/api/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              planType,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyRes.ok && verifyData.success) {
            activateLocalCreatorPass(planType);
            onNotify('Creator Pass unlocked successfully!', 'lime');
            onSuccess();
            onClose();
          } else {
            onNotify(verifyData.error || 'Payment verification failed', 'violet');
          }
        },
        prefill: {
          name: 'PackPost Creator',
          email: 'creator@packpost.app',
        },
        theme: {
          color: '#C4F82A',
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: false,
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Checkout error', 'violet');
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleResetToFree = () => {
    resetLocalCreatorPass();
    onNotify('Switched back to Free tier', 'violet');
    onSuccess();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      className="pb-safe fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#27272A] bg-[#18181B] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs tabular-nums text-[#A1A1AA]">
              {isProActive
                ? `Active ${quota.planTier === 'yearly' ? 'Yearly' : '30-Day'} Pass · Valid till ${formatExpiryDate(quota.proExpiresAt)}`
                : `Today's usage: ${quota.used}/${quota.limit} Free · ${remaining} left`}
            </p>
            <h2
              id="upgrade-modal-title"
              className="mt-1 font-[var(--font-display)] text-2xl font-bold tracking-tight text-[#FAFAFA]"
            >
              {isProActive ? 'Creator Pass Active' : 'Unlock Creator Pass'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-sm text-[#A1A1AA]">
          {isProActive
            ? 'All Pro features are unlocked for your workspace, including unlimited daily packs and HD exports.'
            : 'One-time UPI / Card pass with no auto-debit. Built for daily Reels & Shorts creators in India.'}
        </p>

        <ul className="mt-4 space-y-2 border-y border-[#27272A] py-3 text-xs text-[#FAFAFA]">
          {PASS_FEATURES.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#C4F82A]" aria-hidden="true" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-2.5">
          {isProActive ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-5 text-sm font-bold text-[#09090B] transition-transform hover:brightness-95 active:scale-[0.98]"
              >
                <span>Back to Creating</span>
              </button>
              {bypassPayments && (
                <button
                  type="button"
                  onClick={handleResetToFree}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset to Free Tier</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={loadingPlan !== null}
                onClick={() => void handleCheckout('30-day')}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-5 text-sm font-bold text-[#09090B] transition-transform hover:brightness-95 active:scale-[0.98] disabled:opacity-75"
              >
                {loadingPlan === '30-day' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>30-Day Creator Pass — ₹79 (UPI / Card)</span>
              </button>

              <button
                type="button"
                disabled={loadingPlan !== null}
                onClick={() => void handleCheckout('yearly')}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#8B5CF6]/60 bg-[#8B5CF6]/15 px-5 text-sm font-bold text-[#FAFAFA] transition-colors hover:bg-[#8B5CF6]/25 active:scale-[0.98] disabled:opacity-75"
              >
                {loadingPlan === 'yearly' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#8B5CF6]" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
                )}
                <span>Yearly Creator Pass — ₹699 (Save 26%)</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
              >
                Continue on Free Tier (resets midnight IST)
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
