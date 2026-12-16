import { useTranslation } from 'react-i18next';
import { findResearchEntry } from '@/features/gyms/research-import';
import type { Gym } from '@/features/gyms/types';
import { getAppleMapsUrl, getGoogleMapsUrl } from '@/features/gyms/utils';

type DraftReviewQueueProps = {
  drafts: Gym[];
  busy: boolean;
  onPublish: (gym: Gym) => void;
  onEdit: (gym: Gym) => void;
  onDelete: (gym: Gym) => void;
};

const linkClass = 'inline-flex min-h-11 items-center border border-[var(--line)] px-3 text-xs font-semibold text-[var(--ink)] underline underline-offset-4 hover:border-[var(--ink)]';

function missingDetails(gym: Gym): string[] {
  return [
    gym.address.trim().length < 4 ? 'address' : '',
    gym.phone ? '' : 'phone',
    gym.prices.length ? '' : 'price',
    gym.description.bs || gym.description.en ? '' : 'description',
    Object.keys(gym.openingHours).length ? '' : 'hours',
    gym.coverPhoto || gym.photos.length ? '' : 'photos',
  ].filter(Boolean);
}

/** One card per draft: check the facts and sources, then publish, edit or delete in one click. */
export function DraftReviewQueue({ drafts, busy, onPublish, onEdit, onDelete }: DraftReviewQueueProps) {
  const { t } = useTranslation();

  if (drafts.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="draft-review-title" className="mb-8 border-2 border-[var(--ink)] bg-[var(--paper)] p-6">
      <h2 id="draft-review-title" className="text-2xl font-semibold text-[var(--ink)]">{t('admin.review.title', { count: drafts.length })}</h2>
      <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">{t('admin.review.help')}</p>
      <ul className="mt-5 grid gap-4 lg:grid-cols-2">
        {drafts.map((gym) => {
          const research = findResearchEntry(gym.name);
          const missing = missingDetails(gym);
          const canPublish = !missing.includes('address');
          return (
            <li key={gym.slug} className="flex flex-col border border-[var(--line)] bg-[var(--panel)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-lg font-semibold text-[var(--ink)]">{gym.name}</h3>
                <span className="bg-[var(--ink)] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--paper)]">
                  {research ? t(`admin.review.confidence.${research.confidence}`) : gym.source.startsWith('osm:') ? 'OpenStreetMap' : t('admin.draftBadge')}
                </span>
              </div>
              <p className="mt-1 text-sm text-[var(--ink)]">{gym.address || t('admin.review.noAddress')}</p>
              {research?.locationApproximate ? <p className="mt-1 text-xs font-semibold text-[var(--accent-deep)]">⚠ {t('admin.review.approximate')}</p> : null}
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                {gym.phone ? <><dt>{t('gym.phone')}</dt><dd className="text-[var(--ink)]">{gym.phone}</dd></> : null}
                {gym.website ? <><dt>{t('gym.website')}</dt><dd className="break-all"><a href={gym.website} target="_blank" rel="noreferrer" className="text-[var(--accent-deep)] underline">{gym.website}</a></dd></> : null}
                {gym.instagram ? <><dt>Instagram</dt><dd className="text-[var(--ink)]">{gym.instagram}</dd></> : null}
                {gym.prices.length ? <><dt>{t('gym.plans')}</dt><dd className="text-[var(--ink)]">{gym.prices.map((price) => `${price.friendlyLabel} ${price.amount} KM`).join(' · ')}</dd></> : null}
                {gym.openingHours.monday ? <><dt>{t('admin.review.hours')}</dt><dd className="text-[var(--ink)]">{t('admin.review.weekdays')} {gym.openingHours.monday}</dd></> : null}
              </dl>
              {research ? (
                <div className="mt-3 border-l-4 border-[var(--accent)] pl-3 text-xs text-[var(--muted)]">
                  <p>{research.note}</p>
                  <p className="mt-1">
                    {t('admin.review.sources')}{' '}
                    {research.sources.map((source, index) => (
                      <a key={source} href={source} target="_blank" rel="noreferrer" className="mr-2 text-[var(--accent-deep)] underline">[{index + 1}] {new URL(source).hostname}</a>
                    ))}
                  </p>
                </div>
              ) : null}
              {missing.length > 0 ? (
                <p className="mt-3 text-xs text-[var(--muted)]">{t('admin.review.missing')} {missing.map((item) => t(`admin.review.field.${item}`)).join(', ')}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={getGoogleMapsUrl(gym)} target="_blank" rel="noreferrer" className={linkClass}>{t('gym.googleMaps')}</a>
                <a href={getAppleMapsUrl(gym)} target="_blank" rel="noreferrer" className={linkClass}>{t('gym.appleMaps')}</a>
              </div>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <button type="button" disabled={busy || !canPublish} onClick={() => onPublish(gym)} className="min-h-11 flex-1 bg-[var(--accent-deep)] px-4 text-sm font-semibold text-[var(--paper)] hover:bg-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50">
                  ✓ {t('admin.review.publish')}
                </button>
                <button type="button" disabled={busy} onClick={() => onEdit(gym)} className="min-h-11 border-2 border-[var(--ink)] px-4 text-sm font-semibold text-[var(--ink)] disabled:opacity-50">
                  {t('admin.edit')}
                </button>
                <button type="button" disabled={busy} onClick={() => onDelete(gym)} className="min-h-11 px-3 text-sm font-semibold text-red-800 underline underline-offset-4 disabled:opacity-50">
                  {t('admin.delete')}
                </button>
              </div>
              {!canPublish ? <p className="mt-2 text-xs text-red-800">{t('admin.review.needsAddress')}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
