import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getGymVerificationPreview, respondToGymVerification } from '@/features/gyms/verification';

type VerificationPreview = Awaited<ReturnType<typeof getGymVerificationPreview>>;

export function VerifyGymPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const requestedAction = searchParams.get('action');
  const [preview, setPreview] = useState<VerificationPreview | null>(null);
  const [requestedChanges, setRequestedChanges] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!token) {
      setError(t('verification.invalidLink'));
      setIsLoading(false);
      return () => { active = false; };
    }

    if (requestedAction === 'unsubscribe') {
      void respondToGymVerification(token, 'unsubscribe').then(() => {
        if (active) setResult(t('verification.unsubscribed'));
      }).catch((responseError: unknown) => {
        if (active) setError(responseError instanceof Error ? responseError.message : t('verification.failed'));
      }).finally(() => {
        if (active) setIsLoading(false);
      });
      return () => { active = false; };
    }

    void getGymVerificationPreview(token).then((value) => {
      if (active) setPreview(value);
    }).catch((previewError: unknown) => {
      if (active) setError(previewError instanceof Error ? previewError.message : t('verification.invalidLink'));
    }).finally(() => {
      if (active) setIsLoading(false);
    });

    return () => { active = false; };
  }, [requestedAction, t, token]);

  const submitResponse = async (action: 'validate' | 'changes') => {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await respondToGymVerification(token, action, requestedChanges);
      setResult(response.status === 'validated' ? t('verification.validated') : t('verification.changesSent'));
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : t('verification.failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="page-shell mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-16">
      <section className="border border-[var(--line)] bg-[var(--paper)] p-6 sm:p-8">
        <p className="eyebrow">{t('verification.eyebrow')}</p>
        <h1 className="mt-3 text-3xl font-semibold text-[var(--ink)]">{t('verification.title')}</h1>
        {isLoading ? <p role="status" className="mt-5 text-sm text-[var(--muted)]">{t('verification.loading')}</p> : null}
        {preview && !result ? (
          <div className="mt-5 border-t border-[var(--line)] pt-4">
            <p className="text-lg font-semibold text-[var(--ink)]">{preview.gymName}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">{preview.gymAddress}</p>
            <p className="mt-4 text-sm leading-6 text-[var(--muted)]">{t('verification.reviewPrompt')}</p>
            {requestedAction === 'changes' ? (
              <label className="mt-5 flex flex-col gap-2 text-sm font-medium text-[var(--muted)]">
                <span>{t('verification.changesLabel')}</span>
                <textarea minLength={10} maxLength={2000} required value={requestedChanges} onChange={(event) => setRequestedChanges(event.target.value)} className="min-h-36 border border-[var(--line)] bg-[var(--paper)] p-3 text-[var(--ink)]" />
              </label>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3">
              {requestedAction === 'changes' ? (
                <button type="button" disabled={isSubmitting || requestedChanges.trim().length < 10} onClick={() => void submitResponse('changes')} className="min-h-11 bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-50">
                  {isSubmitting ? t('verification.sending') : t('verification.sendChanges')}
                </button>
              ) : (
                <button type="button" disabled={isSubmitting} onClick={() => void submitResponse('validate')} className="min-h-11 bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--paper)] disabled:cursor-wait disabled:opacity-60">
                  {isSubmitting ? t('verification.sending') : t('verification.validate')}
                </button>
              )}
              {requestedAction !== 'changes' ? (
                <Link to={`/verify-gym?token=${encodeURIComponent(token)}&action=changes`} className="inline-flex min-h-11 items-center border border-[var(--line)] px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:border-[var(--accent)]">
                  {t('verification.addChanges')}
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
        {error ? <p role="alert" className="mt-5 border-l-2 border-red-700 pl-3 text-sm text-red-800">{error}</p> : null}
        {result ? (
          <div className="mt-5">
            <p role="status" className="text-sm font-medium text-[var(--ink)]">{result}</p>
            <Link to="/" className="mt-5 inline-flex min-h-11 items-center bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--paper)]">{t('verification.backHome')}</Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}