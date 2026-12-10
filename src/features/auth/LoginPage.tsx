import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/features/auth/useAuth';
import { AGE_CONFIRMATION_SESSION_KEY } from '@/features/auth/service';
import { isSupabaseConfigured } from '@/lib/env';

const AGE_REJECTED_SESSION_KEY = 'sarajevogym-age-rejected';

export function LoginPage() {
  const { isAuthenticated, signIn, signInWithGoogle, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [showBannedWarning, setShowBannedWarning] = useState(false);
  const [showAgeConfirmation, setShowAgeConfirmation] = useState(false);
  const [birthYear, setBirthYear] = useState('');
  const [ageError, setAgeError] = useState<string | null>(null);
  const [ageRejected, setAgeRejected] = useState(() => (
    typeof window !== 'undefined' && window.sessionStorage.getItem(AGE_REJECTED_SESSION_KEY) === 'true'
  ));

  useEffect(() => {
    const callbackParams = new URLSearchParams(
      [location.search.slice(1), location.hash.slice(1)].filter(Boolean).join('&'),
    );
    const callbackError = [
      callbackParams.get('error'),
      callbackParams.get('error_code'),
      callbackParams.get('error_description'),
    ].filter(Boolean).join(' ');

    if (/banned|user_banned|ban_duration|suspend|disabled/i.test(callbackError)) {
      setShowBannedWarning(true);
    }
  }, [location.hash, location.search]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(user?.role === 'admin' ? '/admin' : '/', { replace: true });
    }
  }, [isAuthenticated, navigate, user?.role]);

  const chooseDemoRole = (role: 'user' | 'admin') => {
    signIn(role);
    navigate(role === 'admin' ? '/admin' : '/');
  };

  const handleAgeConfirmation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const year = Number(birthYear);
    const currentYear = new Date().getFullYear();

    if (!/^\d{4}$/.test(birthYear) || year < 1900 || year > currentYear) {
      setAgeError(t('login.birthYearInvalid'));
      return;
    }

    if (currentYear - year < 16) {
      window.sessionStorage.setItem(AGE_REJECTED_SESSION_KEY, 'true');
      window.sessionStorage.removeItem(AGE_CONFIRMATION_SESSION_KEY);
      setAgeRejected(true);
      setAgeError(null);
      setShowAgeConfirmation(false);
      setBirthYear('');
      return;
    }

    window.sessionStorage.setItem(AGE_CONFIRMATION_SESSION_KEY, 'confirmed');
    setAgeError(null);
    setShowAgeConfirmation(false);
    setBirthYear('');
    if (isSigningIn) {
      return;
    }

    setIsSigningIn(true);
    await signInWithGoogle();
    setIsSigningIn(false);
  };

  return (
    <div className="page-shell mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      <section className="hero-panel rounded-[28px] p-7 sm:p-10">
        <p className="eyebrow">{t('demo.noticeTitle')}</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-[var(--ink)]">{t('login.title')}</h1>
        <p className="mt-4 max-w-2xl text-[var(--muted)]">{t('login.description')}</p>
        {isSupabaseConfigured ? (
          <div className="mt-7">
            <button
              type="button"
              onClick={() => setShowAgeConfirmation(true)}
              disabled={isSigningIn || ageRejected}
              aria-disabled={isSigningIn || ageRejected}
              aria-busy={isSigningIn}
              className="soft-button inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-5 py-3 font-semibold text-[var(--ink)] hover:border-[var(--accent)] aria-disabled:cursor-wait aria-disabled:opacity-70 sm:w-auto"
            >
              <span aria-hidden="true" className="text-xl font-bold text-[#4285f4]">G</span>
              {isSigningIn ? t('login.googleLoading') : t('login.googleAction')}
            </button>
            <span role="status" aria-live="polite" className="sr-only">
              {isSigningIn ? t('login.googleLoading') : ageRejected ? t('login.ageRejected') : ''}
            </span>
            {ageRejected ? <p role="alert" className="mt-4 max-w-md text-sm text-red-800">{t('login.ageRejected')}</p> : null}
          </div>
        ) : (
          <p className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 text-sm text-[var(--muted)]">
            {t('login.googleSetup')}
          </p>
        )}

        {!isSupabaseConfigured ? (
          <>
        <p className="mt-6 rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-4 text-sm leading-6 text-[var(--muted)]">
          {t('demo.notice')}
        </p>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => chooseDemoRole('user')}
            className="role-card text-left"
          >
            <span className="role-card-icon" aria-hidden="true">01</span>
            <span className="mt-5 block text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              {t('demo.userRole')}
            </span>
            <span className="mt-2 block text-xl font-semibold text-[var(--ink)]">{t('login.memberAction')}</span>
          </button>

          <button
            type="button"
            onClick={() => chooseDemoRole('admin')}
            className="role-card role-card-primary text-left"
          >
            <span className="role-card-icon" aria-hidden="true">02</span>
            <span className="mt-5 block text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
              {t('demo.adminRole')}
            </span>
            <span className="mt-2 block text-xl font-semibold text-white">{t('login.adminAction')}</span>
          </button>
        </div>
          </>
        ) : null}
      </section>
      {showAgeConfirmation ? (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={handleAgeConfirmation} className="w-full max-w-md border border-[var(--line)] bg-[var(--paper)] p-6 shadow-[0_20px_60px_rgba(0,0,0,0.3)]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent-deep)]">{t('login.confirmation')}</p>
            <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">{t('login.birthYearTitle')}</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{t('login.birthYearDescription')}</p>
            <label className="mt-5 flex flex-col gap-2 text-sm font-medium text-[var(--muted)]">
              <span>{t('login.birthYear')}</span>
              <input autoFocus required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={birthYear} onChange={(event) => setBirthYear(event.target.value)} className="min-h-12 border border-[var(--line)] bg-[var(--paper)] px-3 text-base text-[var(--ink)]" />
            </label>
            {ageError ? <p role="alert" className="mt-3 text-sm text-red-800">{ageError}</p> : null}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="submit" disabled={isSigningIn} className="min-h-11 bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--paper)] disabled:opacity-60">{t('login.continue')}</button>
              <button type="button" onClick={() => { setShowAgeConfirmation(false); setAgeError(null); setBirthYear(''); }} className="min-h-11 border border-[var(--line)] px-5 py-3 text-sm font-semibold text-[var(--ink)]">{t('login.cancel')}</button>
            </div>
          </form>
        </div>
      ) : null}
      {showBannedWarning ? (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 p-4">
          <div role="alertdialog" aria-modal="true" aria-labelledby="banned-warning-title" aria-describedby="banned-warning-message" className="w-full max-w-md border border-[var(--line)] bg-[var(--paper)] p-6 shadow-[0_20px_60px_rgba(0,0,0,0.3)]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-red-800">{t('login.bannedTitle')}</p>
            <h2 id="banned-warning-title" className="mt-3 text-2xl font-semibold text-[var(--ink)]">{t('login.bannedHeading')}</h2>
            <p id="banned-warning-message" className="mt-3 text-sm leading-6 text-[var(--muted)]">{t('login.bannedMessage')}</p>
            <button type="button" autoFocus onClick={() => setShowBannedWarning(false)} className="mt-6 min-h-11 bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--paper)] transition hover:bg-[var(--accent-deep)]">
              {t('login.dismiss')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
