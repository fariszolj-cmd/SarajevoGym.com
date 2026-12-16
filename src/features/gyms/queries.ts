import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repositories } from './repositories';
import type { Gym } from './types';
import { getGymVerificationRequests, requestGymVerification } from './verification';

export const gymQueryKeys = {
  all: ['gyms'] as const,
  detail: (slug: string) => ['gyms', slug] as const,
};

export const favoriteQueryKeys = {
  all: ['favorites'] as const,
};

export const verificationQueryKeys = {
  all: ['gym-verification-requests'] as const,
};

const selectPublished = (gyms: Gym[]) => gyms.filter((gym) => gym.status === 'published');

/** Gyms visitors may see. Admins also receive drafts from the database, so filter here too. */
export function useGymsQuery() {
  return useQuery({
    queryKey: gymQueryKeys.all,
    queryFn: () => repositories.gyms.getAll(),
    select: selectPublished,
  });
}

/** Every gym the current account can read, drafts included (admin workspace). */
export function useAllGymsQuery() {
  return useQuery({
    queryKey: gymQueryKeys.all,
    queryFn: () => repositories.gyms.getAll(),
  });
}

export function useGymQuery(slug: string | undefined) {
  return useQuery({
    queryKey: gymQueryKeys.detail(slug ?? ''),
    queryFn: () => (slug ? repositories.gyms.getBySlug(slug) : Promise.resolve(null)),
    enabled: Boolean(slug),
  });
}

export function useFavoriteSlugsQuery() {
  return useQuery({
    queryKey: favoriteQueryKeys.all,
    queryFn: () => repositories.favorites.getAll(),
  });
}

export function useToggleFavoriteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (slug: string) => repositories.favorites.toggle(slug),
    onSuccess: (slugs) => {
      queryClient.setQueryData(favoriteQueryKeys.all, slugs);
    },
  });
}

export function useSaveGymMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (gym: Parameters<typeof repositories.gyms.upsert>[0]) => repositories.gyms.upsert(gym),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: gymQueryKeys.all });
    },
  });
}

export function useRemoveGymMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (slug: string) => repositories.gyms.remove(slug),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: gymQueryKeys.all });
    },
  });
}

export function useGymVerificationRequestsQuery(enabled = true) {
  return useQuery({
    queryKey: verificationQueryKeys.all,
    queryFn: getGymVerificationRequests,
    enabled,
  });
}

export function useRequestGymVerificationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (slug: string) => requestGymVerification(slug),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: verificationQueryKeys.all });
    },
  });
}

export type OsmImportResult = { found: number; added: number; fetchedAt: string };

export function useImportOsmGymsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<OsmImportResult> => {
      // Loaded on demand so the importer never ships in the visitor bundle.
      const [{ loadOsmSnapshot, planOsmImport }, { planResearchImport, planResearchUpdates, researchData }] = await Promise.all([
        import('./osm-import'),
        import('./research-import'),
      ]);
      const { fetchedAt, elements } = loadOsmSnapshot();
      const existingGyms = await repositories.gyms.getAll();
      const osmDrafts = planOsmImport(elements, existingGyms);
      const drafts = [
        ...osmDrafts,
        ...planResearchImport(researchData.gyms, [...existingGyms, ...osmDrafts]),
        ...planResearchUpdates(researchData.gyms, existingGyms),
      ];
      let added = 0;
      try {
        // Sequential saves keep the error message tied to one gym; each save is atomic in the database.
        for (const draft of drafts) {
          await repositories.gyms.upsert(draft);
          added += 1;
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`Imported ${added} of ${drafts.length} new gyms, then stopped: ${reason}`, { cause: error });
      } finally {
        await queryClient.invalidateQueries({ queryKey: gymQueryKeys.all });
      }
      return { found: elements.length + researchData.gyms.length, added, fetchedAt };
    },
  });
}
