import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/features/auth/useAuth';
import { useFavoriteSlugsQuery, useGymsQuery } from '@/features/gyms/queries';

export function ProfilePage() {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const favoritesQuery = useFavoriteSlugsQuery();
  const gymsQuery = useGymsQuery();
  const favoriteSlugs = favoritesQuery.data ?? [];
  const favoriteGyms = (gymsQuery.data ?? []).filter((gym) => favoriteSlugs.includes(gym.slug));

  if (!isAuthenticated || !user) {
    return (
      <div className="page-shell mx-auto max-w-3xl px-4 py-12">
        <section className="border border-[var(--line)] bg-[var(--paper)] p-6 sm:p-8">
          <h1 className="text-3xl font-semibold text-[var(--ink)]">{t('profile.signInTitle')}</h1>
          <p className="mt-3 text-[var(--muted)]">{t('profile.signInDescription')}</p>
          <Link to="/login" className="mt-6 inline-flex min-h-11 items-center bg-[var(--ink)] px-5 py-3 text-sm font-semibold text-[var(--paper)]">{t('profile.signIn')}</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-8 border-b border-[var(--line)] pb-6">
        <p className="eyebrow">{t('profile.eyebrow')}</p>
        <h1 className="mt-3 text-3xl font-semibold text-[var(--ink)]">{t('profile.title')}</h1>
        <p className="mt-2 text-[var(--muted)]">{user.name}</p>
      </header>

      <section aria-labelledby="profile-details-heading" className="border border-[var(--line)] bg-[var(--paper)] p-5 sm:p-7">
        <h2 id="profile-details-heading" className="text-xl font-semibold text-[var(--ink)]">{t('profile.accountDetails')}</h2>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="border-t border-[var(--line)] pt-3">
            <dt className="text-xs font-semibold uppercase text-[var(--muted)]">{t('profile.name')}</dt>
            <dd className="mt-1 break-words text-[var(--ink)]">{user.name || t('profile.notAvailable')}</dd>
          </div>
          <div className="border-t border-[var(--line)] pt-3">
            <dt className="text-xs font-semibold uppercase text-[var(--muted)]">{t('profile.email')}</dt>
            <dd className="mt-1 break-all text-[var(--ink)]">{user.email || t('profile.notAvailable')}</dd>
          </div>
          <div className="border-t border-[var(--line)] pt-3">
            <dt className="text-xs font-semibold uppercase text-[var(--muted)]">{t('profile.role')}</dt>
            <dd className="mt-1 text-[var(--ink)]">{user.role === 'admin' ? t('profile.admin') : t('profile.member')}</dd>
          </div>
          <div className="border-t border-[var(--line)] pt-3">
            <dt className="text-xs font-semibold uppercase text-[var(--muted)]">{t('profile.memberSince')}</dt>
            <dd className="mt-1 text-[var(--ink)]">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : t('profile.notAvailable')}</dd>
          </div>
          <div className="border-t border-[var(--line)] pt-3 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase text-[var(--muted)]">{t('profile.accountId')}</dt>
            <dd className="mt-1 break-all font-mono text-sm text-[var(--ink)]">{user.id}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="profile-favorites-heading" className="mt-8 border border-[var(--line)] bg-[var(--paper)] p-5 sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="profile-favorites-heading" className="text-xl font-semibold text-[var(--ink)]">{t('profile.savedGyms')}</h2>
          <span className="text-sm text-[var(--muted)]">{t('profile.savedCount', { count: favoriteGyms.length })}</span>
        </div>
        {favoritesQuery.isPending || gymsQuery.isPending ? (
          <p role="status" className="mt-4 text-sm text-[var(--muted)]">{t('profile.loading')}</p>
        ) : favoritesQuery.isError || gymsQuery.isError ? (
          <p role="alert" className="mt-4 text-sm text-red-800">{t('profile.savedLoadError')}</p>
        ) : favoriteGyms.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--muted)]">{t('profile.noSavedGyms')}</p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--line)]">
            {favoriteGyms.map((gym) => (
              <li key={gym.slug} className="py-3 first:pt-0 last:pb-0">
                <Link to={`/gyms/${gym.slug}`} className="font-medium text-[var(--accent-deep)] underline underline-offset-4">{gym.name}</Link>
                <p className="mt-1 text-sm text-[var(--muted)]">{gym.address}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}