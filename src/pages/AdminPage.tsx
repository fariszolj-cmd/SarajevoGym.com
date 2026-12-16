import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { amenities, bestForOptions, defaultGymValues } from '@/features/gyms/data';
import { deleteGymPhotos, MAX_GYM_PHOTOS, uploadGymPhotos } from '@/features/gyms/photo-storage';
import {
  useGymVerificationRequestsQuery,
  useImportOsmGymsMutation,
  useAllGymsQuery,
  useRequestGymVerificationMutation,
  useRemoveGymMutation,
  useSaveGymMutation,
} from '@/features/gyms/queries';
import { gymSchema } from '@/features/gyms/schema';
import { fromPriceRows, newPriceRow, pricePlanLabels, toPriceRows, type PricePlan, type PriceRow } from '@/features/gyms/price-plans';
import { uniqueSlug } from '@/features/gyms/slug';
import type { Gym } from '@/features/gyms/types';
import { DraftReviewQueue } from '@/features/admin/DraftReviewQueue';
import { researchData } from '@/features/gyms/research-import';
import { getGoogleMapsUrl } from '@/features/gyms/utils';
import { business } from '@/lib/business';
import { isSupabaseConfigured } from '@/lib/env';

const emptyForm = {
  ...defaultGymValues,
  prosBsText: '',
  prosEnText: '',
  consBsText: '',
  consEnText: '',
  pricePlans: [{ plan: 'month', amount: '', label: pricePlanLabels.month }] as PriceRow[],
};

function parseList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function AdminPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.language.startsWith('bs') ? 'bs' : 'en';
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [pendingCoverPhoto, setPendingCoverPhoto] = useState<{ file: File; previewUrl: string } | null>(null);
  const [pendingPhotos, setPendingPhotos] = useState<Array<{ file: File; previewUrl: string }>>([]);
  const [photoUploadPending, setPhotoUploadPending] = useState(false);
  const [geocodeState, setGeocodeState] = useState<{ pending: boolean; message: string }>({ pending: false, message: '' });
  const gymListHeadingRef = useRef<HTMLHeadingElement>(null);
  const errorSummaryRef = useRef<HTMLParagraphElement>(null);
  const pendingPhotoUrlsRef = useRef(new Set<string>());
  const gymsQuery = useAllGymsQuery();
  const verificationRequestsQuery = useGymVerificationRequestsQuery(isSupabaseConfigured);
  const requestGymVerificationMutation = useRequestGymVerificationMutation();
  const saveGymMutation = useSaveGymMutation();
  const removeGymMutation = useRemoveGymMutation();
  const importOsmMutation = useImportOsmGymsMutation();
  const currentGyms = gymsQuery.data ?? [];
  const sortedGyms = [...currentGyms].sort((left, right) => Number(left.status === 'published') - Number(right.status === 'published'));
  const isPublishing = form.status === 'published';
  const drafts = currentGyms.filter((gym) => gym.status === 'draft');
  const verificationRequests = verificationRequestsQuery.data ?? [];

  useEffect(() => {
    if (error) {
      errorSummaryRef.current?.focus();
    }
  }, [error]);

  useEffect(() => {
    if (selectedSlug) {
      document.getElementById('gym-form-heading')?.focus();
    }
  }, [selectedSlug]);

  useEffect(() => () => {
    pendingPhotoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    pendingPhotoUrlsRef.current.clear();
  }, []);

  const updateField = (field: string, value: unknown) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const clearPendingPhotos = () => {
    pendingPhotoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    pendingPhotoUrlsRef.current.clear();
    setPendingCoverPhoto(null);
    setPendingPhotos([]);
  };

  const chooseCoverPhoto = (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (pendingCoverPhoto) {
      URL.revokeObjectURL(pendingCoverPhoto.previewUrl);
      pendingPhotoUrlsRef.current.delete(pendingCoverPhoto.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    pendingPhotoUrlsRef.current.add(previewUrl);
    setPendingCoverPhoto({ file, previewUrl });
    setError(null);
  };

  const removeCoverPhoto = () => {
    if (pendingCoverPhoto) {
      URL.revokeObjectURL(pendingCoverPhoto.previewUrl);
      pendingPhotoUrlsRef.current.delete(pendingCoverPhoto.previewUrl);
      setPendingCoverPhoto(null);
    }
    updateField('coverPhoto', null);
  };

  const addPhotoFiles = (files: FileList | null) => {
    const selectedFiles = Array.from(files ?? []);
    const remainingSlots = Math.max(0, MAX_GYM_PHOTOS - form.photos.length - pendingPhotos.length);
    const acceptedFiles = selectedFiles.slice(0, remainingSlots);

    if (acceptedFiles.length < selectedFiles.length) {
      setError(t('admin.photoLimit', { count: MAX_GYM_PHOTOS }));
    } else {
      setError(null);
    }

    const additions = acceptedFiles.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      pendingPhotoUrlsRef.current.add(previewUrl);
      return { file, previewUrl };
    });
    setPendingPhotos((current) => [...current, ...additions]);
  };

  const removePendingPhoto = (previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    pendingPhotoUrlsRef.current.delete(previewUrl);
    setPendingPhotos((current) => current.filter((photo) => photo.previewUrl !== previewUrl));
  };

  const loadGym = (gym: Gym) => {
    clearPendingPhotos();
    setSelectedSlug(gym.slug);
    setForm({
      ...defaultGymValues,
      ...gym,
      slug: gym.slug,
      bestFor: gym.bestFor,
      amenities: gym.amenities,
      prosBsText: gym.pros.bs.join(', '),
      prosEnText: gym.pros.en.join(', '),
      consBsText: gym.cons.bs.join(', '),
      consEnText: gym.cons.en.join(', '),
      pricePlans: toPriceRows(gym.prices),
    });
  };

  const resetForm = () => {
    clearPendingPhotos();
    setSelectedSlug(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const priceResult = fromPriceRows(form.pricePlans);
    if ('duplicatePlan' in priceResult) {
      setError(t('admin.duplicatePricePlan', { plan: t(`admin.pricePlan.${priceResult.duplicatePlan}`) }));
      return;
    }

    const nextGym: Gym = {
      ...defaultGymValues,
      ...form,
      slug: selectedSlug ?? uniqueSlug(form.name, currentGyms),
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      phone: form.phone,
      website: form.website,
      instagram: form.instagram,
      bestFor: form.bestFor,
      amenities: form.amenities,
      // An empty amount means "unknown" (allowed for drafts), never a fake 0 KM price.
      prices: priceResult.prices,
      pros: {
        bs: parseList(form.prosBsText),
        en: parseList(form.prosEnText),
      },
      cons: {
        bs: parseList(form.consBsText),
        en: parseList(form.consEnText),
      },
      description: {
        bs: form.description.bs,
        en: form.description.en,
      },
      photos: form.photos,
      openingHours: form.openingHours,
      recommended: form.recommended,
      lastVerified: form.lastVerified,
    };

    const parsed = gymSchema.safeParse(nextGym);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.length ? `${issue.path.join('.')}: ` : '';
      const message = `${field}${issue?.message ?? 'The gym details are invalid.'}`;
      setError(message);
      return;
    }

    const previousGym = selectedSlug ? currentGyms.find((gym) => gym.slug === selectedSlug) : undefined;
    const previousPhotos = previousGym?.photos ?? [];
    const previousCoverPhoto = previousGym?.coverPhoto ?? null;
    let uploadedPhotoUrls: string[] = [];
    let uploadedCoverPhotoUrls: string[] = [];

    try {
      if (pendingCoverPhoto || pendingPhotos.length > 0) {
        setPhotoUploadPending(true);
      }
      if (pendingCoverPhoto) {
        uploadedCoverPhotoUrls = await uploadGymPhotos([pendingCoverPhoto.file]);
      }
      if (pendingPhotos.length > 0) {
        uploadedPhotoUrls = await uploadGymPhotos(pendingPhotos.map((photo) => photo.file));
      }

      const gymToSave = {
        ...parsed.data,
        coverPhoto: uploadedCoverPhotoUrls[0] ?? parsed.data.coverPhoto,
        photos: [...parsed.data.photos, ...uploadedPhotoUrls],
      };
      await saveGymMutation.mutateAsync(gymToSave);

      const removedPhotos = [
        ...previousPhotos.filter((photoUrl) => !gymToSave.photos.includes(photoUrl)),
        ...(previousCoverPhoto && previousCoverPhoto !== gymToSave.coverPhoto ? [previousCoverPhoto] : []),
      ];
      if (removedPhotos.length > 0) {
        try {
          await deleteGymPhotos(removedPhotos);
        } catch {
          setError(t('admin.photoCleanupWarning'));
        }
      }
      setSuccess(selectedSlug ? t('admin.updated') : t('admin.created'));
      resetForm();
    } catch (saveError) {
      await deleteGymPhotos([...uploadedPhotoUrls, ...uploadedCoverPhotoUrls]).catch(() => undefined);
      setError(saveError instanceof Error ? saveError.message : 'Could not save this gym.');
    } finally {
      setPhotoUploadPending(false);
    }
  };

  const handleDelete = async (gym: Gym) => {
    if (!window.confirm(t('admin.confirmDelete', { name: gym.name }))) {
      return;
    }

    setError(null);
    setSuccess(null);
    try {
      await removeGymMutation.mutateAsync(gym.slug);
      try {
        await deleteGymPhotos([...gym.photos, ...(gym.coverPhoto ? [gym.coverPhoto] : [])]);
      } catch {
        setError(t('admin.photoCleanupWarning'));
      }
      if (selectedSlug === gym.slug) {
        resetForm();
      }
      setSuccess(t('admin.removed'));
      gymListHeadingRef.current?.focus();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not remove this gym.');
    }
  };

  const handleRequestVerification = async (gym: Gym) => {
    setError(null);
    setSuccess(null);

    if (!gym.contactEmail) {
      setError(t('admin.verificationEmailRequired'));
      return;
    }
    if (!business.legal.address.trim()) {
      setError(t('admin.businessAddressRequired'));
      return;
    }
    if (!window.confirm(t('admin.confirmVerificationRequest', { name: gym.name, email: gym.contactEmail }))) {
      return;
    }

    try {
      await requestGymVerificationMutation.mutateAsync(gym.slug);
      setSuccess(t('admin.verificationRequested', { email: gym.contactEmail }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('admin.verificationRequestFailed'));
    }
  };

  const handleFindLocation = async () => {
    if (form.address.trim().length < 4) {
      setGeocodeState({ pending: false, message: t('admin.geocodeNeedAddress') });
      return;
    }
    setGeocodeState({ pending: true, message: t('admin.geocodeSearching') });
    try {
      // Loaded on demand so geocoding code stays out of the visitor bundle.
      const { geocodeAddress } = await import('@/features/gyms/geocode');
      const result = await geocodeAddress(form.address);
      if (!result) {
        setGeocodeState({ pending: false, message: t('admin.geocodeNotFound') });
        return;
      }
      setForm((current) => ({ ...current, latitude: result.latitude, longitude: result.longitude }));
      setGeocodeState({ pending: false, message: t('admin.geocodeFound', { label: result.label }) });
    } catch (geocodeError) {
      setGeocodeState({ pending: false, message: geocodeError instanceof Error ? geocodeError.message : t('admin.geocodeNotFound') });
    }
  };

  const handlePublishDraft = async (gym: Gym) => {
    setError(null);
    setSuccess(null);
    const parsed = gymSchema.safeParse({ ...gym, status: 'published', lastVerified: new Date().toISOString().slice(0, 10) });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(`${issue?.path.join('.') ?? ''}: ${issue?.message ?? ''}`);
      return;
    }
    try {
      await saveGymMutation.mutateAsync(parsed.data);
      setSuccess(t('admin.review.published', { name: gym.name }));
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : 'Could not publish this gym.');
    }
  };

  const handleImportOsm = async () => {
    setError(null);
    setSuccess(null);
    try {
      const result = await importOsmMutation.mutateAsync();
      setSuccess(t('admin.osmImportDone', { found: result.found, added: result.added, date: result.fetchedAt }));
      gymListHeadingRef.current?.focus();
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : t('admin.osmImportFailed'));
    }
  };

  return (
    <div className="admin-workspace page-shell mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <section className="mb-8 border border-[var(--line)] bg-[var(--panel)] p-8">
        <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Admin</p>
        <h1 className="mt-4 text-4xl font-semibold text-[var(--ink)]">{t('admin.title')}</h1>
        <p className="mt-4 max-w-2xl text-[var(--muted)]">{t('admin.description')}</p>
        <p className="mt-5 max-w-2xl border border-[var(--line)] bg-[var(--paper)] p-4 text-sm text-[var(--muted)]">
          {isSupabaseConfigured ? t('admin.databaseWarning') : t('admin.localWarning')}
        </p>
      </section>

      {success || error ? (
        <p role="status" className={`mb-6 border-l-4 p-3 text-sm ${error ? 'border-red-800 text-red-800' : 'border-green-800 text-green-800'}`}>{error ?? success}</p>
      ) : null}

      <DraftReviewQueue
        drafts={drafts}
        busy={saveGymMutation.isPending || removeGymMutation.isPending}
        onPublish={(gym) => void handlePublishDraft(gym)}
        onEdit={loadGym}
        onDelete={(gym) => void handleDelete(gym)}
      />

      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.4fr]">
        <aside className="border border-[var(--line)] bg-[var(--paper)] p-6">
          <h2 ref={gymListHeadingRef} tabIndex={-1} className="mb-4 text-xl font-semibold text-[var(--ink)]">Saved gyms</h2>
          {gymsQuery.isError ? (
            <p role="alert" className="mb-4 text-sm text-red-800">
              Could not load gyms. {gymsQuery.error.message}
            </p>
          ) : null}
          {gymsQuery.isPending ? <p role="status" className="mb-4 text-sm text-[var(--muted)]">Loading gyms…</p> : null}
          <div className="space-y-3">
            {sortedGyms.map((gym) => (
              <div key={gym.slug} className="flex items-center justify-between gap-3 border border-[var(--line)] bg-[var(--panel)] p-3">
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-[var(--ink)]">
                    {gym.status === 'draft' ? <span className="mr-2 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-deep)]">{t('admin.draftBadge')}</span> : null}
                    {gym.name}
                  </span>
                  {gym.source.startsWith('osm:') ? <span className="mt-1 block text-xs text-[var(--muted)]">{t('admin.fromOpenStreetMap')}</span> : null}
                  {gym.contactEmail ? <span className="mt-1 block break-all text-xs text-[var(--muted)]">{gym.contactEmail}</span> : null}
                  {isSupabaseConfigured ? (
                    <>
                      <button type="button" onClick={() => void handleRequestVerification(gym)} disabled={requestGymVerificationMutation.isPending} className="mt-2 min-h-11 px-2 text-left text-xs font-semibold text-[var(--accent-deep)] underline underline-offset-4 disabled:opacity-50">
                        {t('admin.requestVerification')}
                      </button>
                      {verificationRequests.find((request) => request.gyms.slug === gym.slug) ? (() => {
                        const verification = verificationRequests.find((request) => request.gyms.slug === gym.slug);
                        return verification ? (
                          <div className="mt-1 text-xs text-[var(--muted)]">
                            <span>{t(`admin.verificationStatus.${verification.status}`)} · {new Date(verification.created_at).toLocaleDateString()}</span>
                            {verification.requested_changes ? <p className="mt-1 max-w-xs whitespace-pre-wrap text-red-800">{verification.requested_changes}</p> : null}
                          </div>
                        ) : null;
                      })() : null}
                    </>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <button type="button" onClick={() => loadGym(gym)} aria-pressed={selectedSlug === gym.slug} className="min-h-11 px-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink)] underline underline-offset-4 transition-[box-shadow,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none">
                    {t('admin.edit')}
                  </button>
                  <button type="button" onClick={() => handleDelete(gym)} disabled={removeGymMutation.isPending} className="min-h-11 px-2 text-xs uppercase tracking-[0.12em] text-red-700 transition-[box-shadow,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none">
                    {t('admin.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-[var(--line)] pt-5">
            <h3 className="text-sm font-semibold text-[var(--ink)]">{t('admin.osmImportTitle')}</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">{t('admin.osmImportHelp')}</p>
            <button type="button" onClick={() => void handleImportOsm()} disabled={importOsmMutation.isPending} className="mt-3 min-h-11 bg-[var(--ink)] px-4 text-sm font-semibold uppercase tracking-[0.12em] text-[var(--paper)] disabled:cursor-wait disabled:opacity-60">
              {importOsmMutation.isPending ? t('admin.osmImporting') : t('admin.osmImportAction')}
            </button>
            <details className="mt-4 text-xs text-[var(--muted)]">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[var(--ink)]">{t('admin.review.leadsTitle', { count: researchData.leads.length })}</summary>
              <p className="mb-2">{t('admin.review.leadsHelp')}</p>
              <ul className="space-y-2">
                {researchData.leads.map((lead) => (
                  <li key={lead.name}>
                    <span className="font-semibold text-[var(--ink)]">{lead.name}</span>: {lead.note}{' '}
                    <a href={getGoogleMapsUrl({ name: lead.name, address: business.city, ...business.fallbackCenter })} target="_blank" rel="noreferrer" className="text-[var(--accent-deep)] underline">{t('gym.googleMaps')}</a>{' · '}
                    <a href={lead.source} target="_blank" rel="noreferrer" className="text-[var(--accent-deep)] underline">{t('admin.review.source')}</a>
                  </li>
                ))}
              </ul>
            </details>
          </div>
          <button type="button" onClick={resetForm} className="mt-5 border border-[var(--line)] bg-[var(--paper)] px-4 py-2 text-sm uppercase tracking-[0.12em] text-[var(--ink)]">
            {t('admin.newGym')}
          </button>
        </aside>

        <form onSubmit={handleSubmit} className="space-y-6 border border-[var(--line)] bg-[var(--paper)] p-6">
          <h2 id="gym-form-heading" tabIndex={-1} className="text-xl font-semibold text-[var(--ink)]">
            {selectedSlug ? `${t('admin.editing')} ${form.name}` : t('admin.newGym')}
          </h2>
          <p ref={errorSummaryRef} tabIndex={-1} role="alert" aria-live="assertive" className={error ? 'text-sm text-red-800' : 'sr-only'}>
            {error ?? ''}
          </p>
          <p role="status" aria-live="polite" aria-atomic="true" className={success || saveGymMutation.isPending || removeGymMutation.isPending || photoUploadPending ? 'text-sm text-green-800' : 'sr-only'}>
            {photoUploadPending ? t('admin.uploadingPhotos') : saveGymMutation.isPending ? 'Saving gym…' : removeGymMutation.isPending ? 'Removing gym…' : success ?? ''}
          </p>
          <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
            <span>Name</span>
            <input required value={form.name} onChange={(event) => updateField('name', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
          </label>

          <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
            <span>Address</span>
            <input required={isPublishing} value={form.address} onChange={(event) => updateField('address', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
          </label>
          <div className="-mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void handleFindLocation()} disabled={geocodeState.pending} className="min-h-11 border-2 border-[var(--ink)] px-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink)] disabled:cursor-wait disabled:opacity-60">
              {t('admin.geocodeAction')}
            </button>
            <p role="status" aria-live="polite" className="min-w-0 flex-1 text-xs text-[var(--muted)]">{geocodeState.message}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Latitude</span>
              <input type="number" step="0.0001" value={form.latitude} onChange={(event) => updateField('latitude', Number(event.target.value))} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Longitude</span>
              <input type="number" step="0.0001" value={form.longitude} onChange={(event) => updateField('longitude', Number(event.target.value))} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
          </div>

          <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
            <span>{t('admin.gymContactEmail')}</span>
            <input type="email" value={form.contactEmail} onChange={(event) => updateField('contactEmail', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Phone</span>
              <input required={isPublishing} value={form.phone} onChange={(event) => updateField('phone', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Instagram</span>
              <input value={form.instagram} onChange={(event) => updateField('instagram', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Website</span>
              <input value={form.website} onChange={(event) => updateField('website', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Last verified</span>
              <input type="date" value={form.lastVerified} onChange={(event) => updateField('lastVerified', event.target.value)} className="border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
          </div>

          <label className="flex min-h-11 items-start gap-3 border border-[var(--line)] bg-[var(--panel)] p-3 text-sm text-[var(--muted)]">
            <input type="checkbox" checked={isPublishing} onChange={(event) => updateField('status', event.target.checked ? 'published' : 'draft')} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
            <span>
              <span className="block font-semibold text-[var(--ink)]">{t('admin.publishLabel')}</span>
              <span className="block">{t('admin.publishHelp')}</span>
            </span>
          </label>

          <label className="flex items-center gap-3 text-sm text-[var(--muted)]">
            <input type="checkbox" checked={form.recommended} onChange={(event) => updateField('recommended', event.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Recommended gym
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <fieldset className="border border-[var(--line)] bg-[var(--panel)] p-4">
              <legend className="px-2 text-sm font-semibold text-[var(--ink)]">{t('admin.offerings')}</legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {Object.entries(amenities).map(([key, option]) => (
                  <label key={key} className="flex min-h-11 items-center gap-3 px-2 text-sm text-[var(--muted)] hover:bg-[var(--paper)]">
                    <input
                      type="checkbox"
                      checked={form.amenities.includes(key)}
                      onChange={(event) => updateField('amenities', event.target.checked
                        ? [...form.amenities, key]
                        : form.amenities.filter((item) => item !== key))}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span aria-hidden="true">{option.icon}</span>
                    <span>{option.label[language]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="border border-[var(--line)] bg-[var(--panel)] p-4">
              <legend className="px-2 text-sm font-semibold text-[var(--ink)]">{t('admin.bestForOptions')}</legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {Object.entries(bestForOptions).map(([key, option]) => (
                  <label key={key} className="flex min-h-11 items-center gap-3 px-2 text-sm text-[var(--muted)] hover:bg-[var(--paper)]">
                    <input
                      type="checkbox"
                      checked={form.bestFor.includes(key)}
                      onChange={(event) => updateField('bestFor', event.target.checked
                        ? [...form.bestFor, key]
                        : form.bestFor.filter((item) => item !== key))}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>{option.label[language]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <fieldset className="border border-[var(--line)] bg-[var(--panel)] p-4">
            <legend className="px-2 text-sm font-semibold text-[var(--ink)]">{t('admin.pricePlans')}</legend>
            <p className="mb-3 text-xs text-[var(--muted)]">{t('admin.pricePlansHelp')}</p>
            <div className="space-y-3">
              {form.pricePlans.map((row, index) => {
                const updateRow = (changes: Partial<PriceRow>) => updateField('pricePlans', form.pricePlans.map((item, itemIndex) => (itemIndex === index ? { ...item, ...changes } : item)));
                return (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_7rem_1fr_auto] sm:items-end">
                    <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                      <span>{t('admin.pricePlanType')}</span>
                      <select value={row.plan} onChange={(event) => {
                        const plan = event.target.value as PricePlan;
                        // Keep a custom label; replace only the default label of the previous plan.
                        updateRow({ plan, label: row.label === pricePlanLabels[row.plan] ? pricePlanLabels[plan] : row.label });
                      }} className="border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]">
                        {(Object.keys(pricePlanLabels) as PricePlan[]).map((plan) => <option key={plan} value={plan}>{t(`admin.pricePlan.${plan}`)}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                      <span>{t('admin.priceAmount')}</span>
                      <input type="number" min="0" step="1" inputMode="numeric" value={row.amount} onChange={(event) => updateRow({ amount: event.target.value })} className="border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]" />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                      <span>{t('admin.priceLabel')}</span>
                      <input value={row.label} onChange={(event) => updateRow({ label: event.target.value })} className="border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--ink)]" />
                    </label>
                    <button type="button" onClick={() => updateField('pricePlans', form.pricePlans.filter((_, itemIndex) => itemIndex !== index))} aria-label={t('admin.removePricePlan', { plan: t(`admin.pricePlan.${row.plan}`) })} className="min-h-11 px-3 text-xs font-semibold text-red-800 underline underline-offset-4">
                      {t('admin.removePriceAction')}
                    </button>
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => updateField('pricePlans', [...form.pricePlans, newPriceRow(form.pricePlans)])} className="mt-3 min-h-11 border-2 border-[var(--ink)] px-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink)]">
              {t('admin.addPricePlan')}
            </button>
          </fieldset>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>BS description</span>
              <textarea value={form.description.bs} onChange={(event) => updateField('description', { ...form.description, bs: event.target.value })} className="min-h-28 border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>EN description</span>
              <textarea value={form.description.en} onChange={(event) => updateField('description', { ...form.description, en: event.target.value })} className="min-h-28 border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
          </div>

          <section className="space-y-4 border border-[var(--line)] bg-[var(--panel)] p-4">
            <div>
              <h3 className="font-semibold text-[var(--ink)]">{t('admin.coverPhoto')}</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">{t('admin.coverPhotoDescription')}</p>
            </div>
            {pendingCoverPhoto || form.coverPhoto ? (
              <figure className="max-w-lg overflow-hidden border border-[var(--line)] bg-[var(--paper)]">
                <img src={pendingCoverPhoto?.previewUrl ?? form.coverPhoto ?? ''} alt={`${form.name || t('admin.newGym')} ${t('admin.coverPhoto')}`} className="aspect-[16/7] w-full object-cover" />
                <button type="button" onClick={removeCoverPhoto} className="min-h-11 w-full border-t border-[var(--line)] px-3 text-left text-xs font-semibold text-[var(--accent-deep)] hover:bg-[var(--accent-soft)]">
                  {t('admin.removeCoverPhoto')}
                </button>
              </figure>
            ) : null}
            {isSupabaseConfigured ? (
              <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
                <span>{t('admin.chooseCoverPhoto')}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoUploadPending || saveGymMutation.isPending} onChange={(event) => { chooseCoverPhoto(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} className="w-full border border-[var(--line)] bg-[var(--paper)] p-2 text-[var(--ink)] file:mr-3 file:min-h-10 file:border-0 file:bg-[var(--ink)] file:px-3 file:text-sm file:font-semibold file:text-[var(--paper)] disabled:opacity-60" />
              </label>
            ) : (
              <p className="border-l-2 border-[var(--accent)] pl-3 text-sm text-[var(--muted)]">{t('admin.photoStorageRequired')}</p>
            )}
          </section>

          <section className="space-y-4 border border-[var(--line)] bg-[var(--panel)] p-4">
            <div>
              <h3 className="font-semibold text-[var(--ink)]">{t('admin.photos')}</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">{t('admin.photoDescription', { count: MAX_GYM_PHOTOS })}</p>
            </div>
            {form.photos.length + pendingPhotos.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {form.photos.map((photoUrl, index) => (
                  <figure key={photoUrl} className="min-w-0 overflow-hidden border border-[var(--line)] bg-[var(--paper)]">
                    <img src={photoUrl} alt={`${form.name || t('admin.newGym')} ${index + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    <button type="button" onClick={() => updateField('photos', form.photos.filter((item) => item !== photoUrl))} aria-label={t('admin.removePhoto', { name: form.name, count: index + 1 })} className="min-h-11 w-full border-t border-[var(--line)] px-2 text-xs font-semibold text-[var(--accent-deep)] hover:bg-[var(--accent-soft)]">
                      {t('admin.removePhotoAction')}
                    </button>
                  </figure>
                ))}
                {pendingPhotos.map((photo, index) => (
                  <figure key={photo.previewUrl} className="min-w-0 overflow-hidden border border-[var(--line)] bg-[var(--paper)]">
                    <img src={photo.previewUrl} alt={photo.file.name} className="aspect-[4/3] w-full object-cover" />
                    <button type="button" onClick={() => removePendingPhoto(photo.previewUrl)} aria-label={t('admin.removePhoto', { name: photo.file.name, count: index + 1 })} className="min-h-11 w-full border-t border-[var(--line)] px-2 text-xs font-semibold text-[var(--accent-deep)] hover:bg-[var(--accent-soft)]">
                      {t('admin.removePhotoAction')}
                    </button>
                  </figure>
                ))}
              </div>
            ) : null}
            {isSupabaseConfigured ? (
              <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
                <span>{t('admin.addPhotos')}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photoUploadPending || saveGymMutation.isPending || form.photos.length + pendingPhotos.length >= MAX_GYM_PHOTOS} onChange={(event) => { addPhotoFiles(event.currentTarget.files); event.currentTarget.value = ''; }} className="w-full border border-[var(--line)] bg-[var(--paper)] p-2 text-[var(--ink)] file:mr-3 file:min-h-10 file:border-0 file:bg-[var(--ink)] file:px-3 file:text-sm file:font-semibold file:text-[var(--paper)] disabled:opacity-60" />
              </label>
            ) : (
              <p className="border-l-2 border-[var(--accent)] pl-3 text-sm text-[var(--muted)]">{t('admin.photoStorageRequired')}</p>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Pros (BS)</span>
              <textarea value={form.prosBsText} onChange={(event) => updateField('prosBsText', event.target.value)} className="min-h-24 border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Pros (EN)</span>
              <textarea value={form.prosEnText} onChange={(event) => updateField('prosEnText', event.target.value)} className="min-h-24 border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Cons (BS)</span>
              <textarea value={form.consBsText} onChange={(event) => updateField('consBsText', event.target.value)} className="min-h-24 border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
            <label className="flex flex-col gap-2 text-sm text-[var(--muted)]">
              <span>Cons (EN)</span>
              <textarea value={form.consEnText} onChange={(event) => updateField('consEnText', event.target.value)} className="min-h-24 border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-[var(--ink)]" />
            </label>
          </div>

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {success ? <p className="text-sm text-green-700">{success}</p> : null}

          <div className="flex gap-3">
            <button type="submit" disabled={photoUploadPending || saveGymMutation.isPending} className="bg-[var(--ink)] px-4 py-3 text-sm uppercase tracking-[0.12em] text-[var(--paper)] disabled:cursor-wait disabled:opacity-60">
              {selectedSlug ? t('admin.saveChanges') : t('admin.createGym')}
            </button>
            <button type="button" onClick={resetForm} disabled={photoUploadPending || saveGymMutation.isPending} className="border border-[var(--line)] bg-[var(--paper)] px-4 py-3 text-sm uppercase tracking-[0.12em] text-[var(--ink)] disabled:cursor-wait disabled:opacity-60">
              Reset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
