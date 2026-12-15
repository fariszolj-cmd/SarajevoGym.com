import { z } from 'zod';
import { getSupabaseClient } from '@/lib/supabase';
import type { Gym } from './types';
import type { FavoriteRepository } from './favorites';
import type { GymRepository } from './repository';

const localizedTextSchema = z.union([
  z.string(),
  z.object({ bs: z.string().optional(), en: z.string().optional() }),
]).nullable();

const gymRecordSchema = z.object({
  slug: z.string(),
  // 'archived' rows are treated as drafts: neither is visible to visitors.
  status: z.enum(['draft', 'published', 'archived']).optional().default('published'),
  source: z.string().optional().default('manual'),
  name: z.string(),
  address: z.string(),
  latitude: z.coerce.number(),
  longitude: z.coerce.number(),
  phone: z.string(),
  website: z.string(),
  instagram: z.string(),
  contact_email: z.string().optional().default(''),
  cover_photo: z.string().nullable().optional().default(null),
  recommended: z.boolean(),
  description: z.unknown(),
  best_for: z.array(z.string()),
  opening_hours: z.record(z.string(), z.string()),
  pros: z.unknown(),
  cons: z.unknown(),
  last_verified: z.string().nullable(),
  gym_photos: z.array(z.object({ storage_path: z.string(), sort_order: z.number() })).nullable().default([]),
  gym_amenities: z.array(z.object({ amenity_id: z.string() })).nullable().default([]),
  gym_prices: z.array(z.object({
    amount: z.coerce.number(),
    currency: z.literal('BAM'),
    plan_type: z.string(),
    friendly_label: localizedTextSchema,
  })).nullable().default([]),
});

function localizedText(value: unknown): { bs: string; en: string } {
  const parsed = localizedTextSchema.safeParse(value);
  if (!parsed.success || parsed.data === null) {
    return { bs: '', en: '' };
  }

  if (typeof parsed.data === 'string') {
    return { bs: parsed.data, en: parsed.data };
  }

  return {
    bs: parsed.data.bs ?? '',
    en: parsed.data.en ?? '',
  };
}

function localizedLists(value: unknown): { bs: string[]; en: string[] } {
  const parsed = z.object({ bs: z.array(z.string()).optional(), en: z.array(z.string()).optional() }).safeParse(value);
  return parsed.success
    ? { bs: parsed.data.bs ?? [], en: parsed.data.en ?? [] }
    : { bs: [], en: [] };
}

export function mapSupabaseGym(value: unknown): Gym {
  const row = gymRecordSchema.parse(value);
  return {
    slug: row.slug,
    status: row.status === 'published' ? 'published' : 'draft',
    source: row.source,
    name: row.name,
    address: row.address,
    latitude: row.latitude,
    longitude: row.longitude,
    phone: row.phone,
    website: row.website,
    instagram: row.instagram,
    contactEmail: row.contact_email,
    coverPhoto: row.cover_photo ?? null,
    photos: (row.gym_photos ?? [])
      .sort((first, second) => first.sort_order - second.sort_order)
      .map((photo) => photo.storage_path),
    recommended: row.recommended,
    lastVerified: row.last_verified ?? '',
    description: localizedText(row.description),
    bestFor: row.best_for,
    amenities: (row.gym_amenities ?? []).map(({ amenity_id }) => amenity_id),
    prices: (row.gym_prices ?? []).map((price) => ({
      plan: price.plan_type,
      amount: price.amount,
      currency: price.currency,
      friendlyLabel: localizedText(price.friendly_label).bs || price.plan_type,
    })),
    openingHours: row.opening_hours,
    pros: localizedLists(row.pros),
    cons: localizedLists(row.cons),
  };
}

function throwIfError(error: { message: string } | null): void {
  if (error) {
    throw new Error(error.message);
  }
}

const gymRelations = `
  *,
  gym_photos(storage_path, sort_order),
  gym_amenities(amenity_id),
  gym_prices(amount, currency, plan_type, friendly_label)
`;

export const supabaseGymRepository: GymRepository = {
  async getAll() {
    const { data, error } = await getSupabaseClient()
      .from('gyms')
      .select(gymRelations)
      .order('name', { ascending: true });

    throwIfError(error);
    return z.array(z.unknown()).parse(data).map(mapSupabaseGym);
  },

  async getBySlug(slug) {
    const { data, error } = await getSupabaseClient()
      .from('gyms')
      .select(gymRelations)
      .eq('slug', slug)
      .maybeSingle();

    throwIfError(error);
    return data ? mapSupabaseGym(data) : null;
  },

  async upsert(gym) {
    const { coverPhoto, contactEmail, status, source, ...gymData } = gym;
    const client = getSupabaseClient();
    const statusResult = await client.rpc('save_gym_with_status', {
      p_gym: gymData,
      p_cover_photo: coverPhoto,
      p_contact_email: contactEmail,
      p_status: status,
      p_source: source,
    });
    if (statusResult.error?.code !== 'PGRST202' && statusResult.error?.code !== '42883') {
      throwIfError(statusResult.error);
      return;
    }
    if (status !== 'published' || source !== 'manual') {
      throw new Error('Draft and imported gyms are not enabled in the database yet. Apply the gym draft-status migration first.');
    }

    const { error } = await client.rpc('save_gym_with_verification_contact', {
      p_gym: gymData,
      p_cover_photo: coverPhoto,
      p_contact_email: contactEmail,
    });

    if (error?.code === 'PGRST202' || error?.code === '42883') {
      if (contactEmail) {
        throw new Error('Gym email storage is not enabled yet. Apply the gym verification migration first.');
      }
      if (coverPhoto) {
        const coverResult = await client.rpc('save_gym_with_cover_photo', { p_gym: gymData, p_cover_photo: coverPhoto });
        if (coverResult.error?.code !== 'PGRST202' && coverResult.error?.code !== '42883') {
          throwIfError(coverResult.error);
          return;
        }
        throw new Error('Main photo support is not enabled in the database yet. Apply the gym cover-photo migration before saving a main photo.');
      }

      const fallbackResult = await client.rpc('save_gym', { p_gym: gymData });
      throwIfError(fallbackResult.error);
      return;
    }

    throwIfError(error);
  },

  async remove(slug) {
    const { error } = await getSupabaseClient().from('gyms').delete().eq('slug', slug);
    throwIfError(error);
  },
};

async function getCurrentUserId(): Promise<string | null> {
  const { data, error } = await getSupabaseClient().auth.getUser();
  if (error && error.name !== 'AuthSessionMissingError') {
    throw new Error(`Could not verify the current account: ${error.message}`);
  }
  return data.user?.id ?? null;
}

export const supabaseFavoriteRepository: FavoriteRepository = {
  async getAll() {
    const userId = await getCurrentUserId();
    if (!userId) {
      return [];
    }

    const { data, error } = await getSupabaseClient()
      .from('favorites')
      .select('gym_id, gyms!inner(slug)')
      .eq('user_id', userId);

    throwIfError(error);
    return z.array(z.object({
      gym_id: z.string(),
      gyms: z.object({ slug: z.string() }),
    })).parse(data).map(({ gyms }) => gyms.slug);
  },

  async toggle(slug) {
    const userId = await getCurrentUserId();
    if (!userId) {
      throw new Error('Sign in with Google to save gyms to your account.');
    }

    const client = getSupabaseClient();
    const { data: gym, error: gymError } = await client
      .from('gyms')
      .select('id')
      .eq('slug', slug)
      .single();

    throwIfError(gymError);
    if (!gym) {
      throw new Error('This gym is unavailable for saving.');
    }

    const { data: favorite, error: favoriteError } = await client
      .from('favorites')
      .select('gym_id')
      .eq('user_id', userId)
      .eq('gym_id', gym.id)
      .maybeSingle();

    throwIfError(favoriteError);

    if (favorite) {
      const { error } = await client
        .from('favorites')
        .delete()
        .eq('user_id', userId)
        .eq('gym_id', gym.id);
      throwIfError(error);
    } else {
      const { error } = await client
        .from('favorites')
        .insert({ user_id: userId, gym_id: gym.id });
      throwIfError(error);
    }

    return this.getAll();
  },
};
