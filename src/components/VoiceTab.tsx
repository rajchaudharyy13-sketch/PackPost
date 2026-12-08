import { FormEvent, useEffect, useState } from 'react';
import { Check, Save, ShieldCheck, X } from 'lucide-react';
import {
  CreatorVoiceProfile,
  LANGUAGES,
  PRESET_NICHES,
  TONES,
} from '../types/packpost';
import { getEffectiveNicheLabel } from '../utils/storage';

interface VoiceTabProps {
  profile: CreatorVoiceProfile;
  onSaveProfile: (next: CreatorVoiceProfile) => void;
}

type LegalDocId = 'privacy' | 'terms' | 'refund' | 'support';

const LEGAL_DOCS: Record<LegalDocId, { title: string; updated: string; paragraphs: string[] }> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    paragraphs: [
      'Transient Media Processing: Uploaded photos, screenshots, and extracted video frames are compressed client-side in your browser and transmitted transiently ONLY to generate your captions, hooks, hashtags, and IST upload timing recommendations. PackPost never stores your uploaded photos or videos on our servers, cloud buckets, or inside browser localStorage.',
      'Local Device Storage: Your Creator Voice profile, daily free-tier usage counter, and last 15 text-only Upload Packs are saved locally on your device in localStorage so the app launches instantly and stays private.',
      'Client-Side Cover Exports: Cover Studio renders and exports 1080×1920 and 1280×720 HD PNG covers 100% locally using HTML5 Canvas. Full-resolution images remain strictly in browser memory and are revoked automatically when closed.',
      'Payments & Security: When you purchase a Creator Pass, payment processing is handled securely by Razorpay (UPI, Cards, NetBanking). PackPost never sees or stores your card numbers, CVV, or UPI PIN.',
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    updated: 'Last updated: December 2026',
    paragraphs: [
      'Service Scope: PackPost provides pre-upload creative assistance (captions, hooks, SEO keywords, IST timing windows, and HTML5 Canvas cover layouts) for Instagram, YouTube, and Facebook creators.',
      'Content Ownership: You retain 100% intellectual property ownership of your uploaded media and every caption, hook, and HD cover PNG you export and publish.',
      'Acceptable Use & Plans: Please do not upload unlawful, abusive, or copyrighted third-party material without permission. The Free tier includes 3 packs/day (resetting midnight IST). Paid Creator Passes unlock expanded monthly generation limits (up to 150 packs/month).',
      'Governing Law: These terms are governed by the laws of India. Any disputes are subject to the jurisdiction of Indian courts.',
    ],
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    updated: 'Last updated: December 2026',
    paragraphs: [
      'No AutoPay / No Cancellation Needed: Both the 30-Day Creator Pass (₹79) and Yearly Creator Pass (₹699) are strictly one-time UPI / Card passes with zero recurring billing or auto-debit. Your pass simply expires automatically at the end of its validity period — there is nothing to cancel.',
      'Refund Eligibility: Because digital AI compute credits are provisioned immediately upon activation, activated passes are generally non-refundable once used. However, if you experience a duplicate payment debit, failed activation within 15 minutes of payment, or an accidental charge prior to use, you are eligible for a 100% refund.',
      'Refund Timeline: Email support@packpost.app within 7 days of the transaction with your Razorpay Payment ID or UPI Reference Number. Approved refunds are processed via Razorpay back to your original payment method within 5–7 business days.',
    ],
  },
  support: {
    title: 'Contact Support',
    updated: 'Support Hours: Mon–Sat, 10:00 AM – 7:00 PM IST',
    paragraphs: [
      'Email Support: Reach us anytime at support@packpost.app for help with Creator Pass billing, Razorpay UPI receipts, refund requests, Cover Studio PNG exports, or account queries.',
      'Response Time: All support tickets and payment verification queries are answered within 24 hours (typically under 4 hours during IST business hours).',
      'What to Include: For billing or refund requests, please include your Razorpay Payment ID / UPI Reference ID and the email address used during checkout so we can resolve it on the first reply.',
    ],
  },
};

export function VoiceTab({ profile, onSaveProfile }: VoiceTabProps) {
  const [draft, setDraft] = useState<CreatorVoiceProfile>(profile);
  const [customError, setCustomError] = useState<string | null>(null);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocId | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  useEffect(() => {
    if (!activeLegalDoc) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveLegalDoc(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLegalDoc]);

  const effectiveNiche = getEffectiveNicheLabel(draft);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.niche === 'Custom' && draft.customNiche.trim().length === 0) {
      setCustomError('Enter your custom niche before saving.');
      return;
    }
    setCustomError(null);
    onSaveProfile(draft);
  };

  const previewLine =
    draft.language === 'Hindi (Devanagari)'
      ? `${effectiveNiche} के लिए सीधी बात — आज का यह 30-सेकंड टिप आपके अगले अपलोड को बेहतर बनाएगा।`
      : draft.language === 'Natural Hinglish'
        ? `${effectiveNiche} creators ke liye seedha breakdown — ye ek tweak aapke next post ki reach badha dega.`
        : `Straightforward ${effectiveNiche.toLowerCase()} breakdown — one small adjustment that upgrades your next upload.`;

  const legalDoc = activeLegalDoc ? LEGAL_DOCS[activeLegalDoc] : null;

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <form onSubmit={handleSubmit} className="min-w-0 space-y-6 lg:col-span-7" noValidate>
          <div>
            <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-[#FAFAFA] sm:text-3xl">
              Creator Voice
            </h1>
            <p className="mt-1.5 text-sm text-[#A1A1AA]">
              Set your niche, language, tone, and default CTA once. Every generated Upload Pack adapts automatically.
            </p>
          </div>

          {/* Niche Selector */}
          <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
                Content Niche
              </h2>
              <span className="text-xs text-[#A1A1AA]">Pick one or write your own</span>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2" role="group" aria-label="Content Niche">
              {PRESET_NICHES.map((niche) => {
                const selected = draft.niche === niche;
                return (
                  <button
                    key={niche}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, niche }));
                      if (niche !== 'Custom') setCustomError(null);
                    }}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                      selected
                        ? 'border-[#C4F82A] bg-[#C4F82A]/15 text-[#C4F82A]'
                        : 'border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46]'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
                    <span>{niche}</span>
                  </button>
                );
              })}
            </div>

            {draft.niche === 'Custom' && (
              <div className="mt-4">
                <label
                  htmlFor="custom-niche-input"
                  className="block text-sm font-medium text-[#FAFAFA]"
                >
                  Custom Niche
                </label>
                <input
                  id="custom-niche-input"
                  type="text"
                  value={draft.customNiche}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, customNiche: e.target.value }));
                    if (customError) setCustomError(null);
                  }}
                  placeholder="e.g., Street Photography, Coffee Brewing, Solo Travel"
                  className="mt-2 min-h-[48px] w-full rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#8B5CF6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/40"
                />
                {customError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-[#EF4444]">
                    {customError}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Language Selector */}
          <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
              Language Style
            </h2>
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3" role="group" aria-label="Language Style">
              {LANGUAGES.map((lang) => {
                const selected = draft.language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft((prev) => ({ ...prev, language: lang.id }))}
                    className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
                      selected
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[#FAFAFA]'
                        : 'border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46]'
                    }`}
                  >
                    <span className="text-sm font-semibold">{lang.id}</span>
                    <span className="mt-1 line-clamp-1 text-xs text-[#A1A1AA]">{lang.sample}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tone Selector */}
          <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
              Delivery Tone
            </h2>
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2" role="group" aria-label="Delivery Tone">
              {TONES.map((tone) => {
                const selected = draft.tone === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft((prev) => ({ ...prev, tone: tone.id }))}
                    className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
                      selected
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-[#FAFAFA]'
                        : 'border-[#27272A] bg-[#09090B] text-[#FAFAFA] hover:border-[#3F3F46]'
                    }`}
                  >
                    <span className="text-sm font-semibold">{tone.id}</span>
                    <span className="mt-0.5 text-xs text-[#A1A1AA]">{tone.summary}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Default Handle / CTA */}
          <section className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
            <label
              htmlFor="default-cta-input"
              className="block font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]"
            >
              Default Handle / CTA
            </label>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Appended to the bottom of every caption automatically.
            </p>
            <input
              id="default-cta-input"
              type="text"
              value={draft.defaultCta}
              onChange={(e) => setDraft((prev) => ({ ...prev, defaultCta: e.target.value }))}
              placeholder="Follow for daily breakdowns"
              className="mt-3 min-h-[48px] w-full rounded-xl border border-[#27272A] bg-[#09090B] px-4 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#8B5CF6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/40"
            />
          </section>

          <button
            type="submit"
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-6 text-base font-bold text-[#09090B] transition-transform duration-150 hover:brightness-95 active:scale-[0.98]"
          >
            <Save className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Save Voice Profile</span>
          </button>
        </form>

        {/* Live Voice Preview + Privacy & Legal Card */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:col-span-5">
          <div className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#FAFAFA]">
                Live Voice Preview
              </h2>
              <span className="text-xs text-[#A1A1AA]">Stored on device</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
              <span className="font-medium text-[#FAFAFA]">{effectiveNiche}</span>
              <span aria-hidden="true">·</span>
              <span>{draft.language}</span>
              <span aria-hidden="true">·</span>
              <span>{draft.tone}</span>
            </div>

            <div className="mt-4 rounded-xl border border-[#27272A] bg-[#09090B] p-4">
              <p className="text-sm leading-relaxed text-[#FAFAFA]">{previewLine}</p>
              <p className="mt-4 border-t border-[#27272A] pt-3 text-sm font-medium text-[#C4F82A]">
                {draft.defaultCta.trim() || 'Follow for daily breakdowns'}
              </p>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[#A1A1AA]">
              Changes apply to all new packs generated in the Create tab. Your past saved packs in History keep their original snapshot.
            </p>
          </div>

          {/* Legal & Support Footer Links (Razorpay KYC compliant) */}
          <footer className="rounded-2xl border border-[#27272A] bg-[#18181B] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#FAFAFA]">
              <ShieldCheck className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
              <span>Privacy, Legal &amp; Support</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              Uploaded photos are processed transiently and never stored on servers or in browser localStorage.
            </p>
            <div
              className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2"
              data-testid="legal-links-group"
            >
              {(
                [
                  { id: 'privacy', label: 'Privacy Policy' },
                  { id: 'terms', label: 'Terms & Conditions' },
                  { id: 'refund', label: 'Refund & Cancellation Policy' },
                  { id: 'support', label: 'Contact Support' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveLegalDoc(item.id)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-center text-xs font-medium text-[#FAFAFA]/90 transition-colors hover:border-[#8B5CF6]/60 hover:text-[#FAFAFA]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </footer>
        </aside>
      </div>

      {/* Legal & Support Accessible Modal */}
      {legalDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="pb-safe fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveLegalDoc(null);
          }}
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#27272A] bg-[#18181B] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="legal-modal-title"
                  className="font-[var(--font-display)] text-xl font-bold text-[#FAFAFA]"
                >
                  {legalDoc.title}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#A1A1AA]">{legalDoc.updated}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLegalDoc(null)}
                aria-label="Close legal modal"
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-[#FAFAFA]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3 border-t border-[#27272A] pt-4 text-sm leading-relaxed text-[#FAFAFA]/90">
              {legalDoc.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveLegalDoc(null)}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-sm font-semibold text-[#09090B] hover:bg-[#E4E4E7]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
