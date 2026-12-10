import { z } from 'zod';
import { business } from '@/lib/business';
import { getSupabaseClient } from '@/lib/supabase';

const requestResultSchema = z.object({ id: z.string(), status: z.string() });
const previewResultSchema = z.object({
  gymName: z.string(),
  gymAddress: z.string(),
  status: z.string(),
  expiresAt: z.string(),
});
const responseResultSchema = z.object({ status: z.string() });
const requestListSchema = z.array(z.object({
  id: z.string(),
  status: z.string(),
  requested_changes: z.string(),
  created_at: z.string(),
  responded_at: z.string().nullable(),
  recipient_email: z.string(),
  gyms: z.object({ slug: z.string(), name: z.string() }),
}));

function throwFunctionError(error: { message: string } | null): void {
  if (error) {
    throw new Error(error.message);
  }
}

export async function requestGymVerification(gymSlug: string) {
  if (!business.legal.address.trim()) {
    throw new Error('Add the real business address in src/lib/business.ts before sending verification emails.');
  }

  const { data, error } = await getSupabaseClient().functions.invoke('gym-verification', {
    body: {
      action: 'request',
      gymSlug,
      businessName: business.legal.name,
      businessEmail: business.legal.contactEmail,
      businessAddress: business.legal.address,
      siteUrl: `${window.location.origin}${import.meta.env.BASE_URL}`,
    },
  });
  throwFunctionError(error);
  return requestResultSchema.parse(data);
}

export async function getGymVerificationRequests() {
  const { data, error } = await getSupabaseClient()
    .from('gym_verification_requests')
    .select('id, status, requested_changes, created_at, responded_at, recipient_email, gyms!inner(slug, name)')
    .order('created_at', { ascending: false })
    .limit(50);

  throwFunctionError(error);
  return requestListSchema.parse(data);
}

export async function getGymVerificationPreview(token: string) {
  const { data, error } = await getSupabaseClient().functions.invoke('gym-verification', {
    body: { action: 'preview', token },
  });
  throwFunctionError(error);
  return previewResultSchema.parse(data);
}

export async function respondToGymVerification(
  token: string,
  action: 'validate' | 'changes' | 'unsubscribe',
  requestedChanges = '',
) {
  const { data, error } = await getSupabaseClient().functions.invoke('gym-verification', {
    body: { action, token, requestedChanges },
  });
  throwFunctionError(error);
  return responseResultSchema.parse(data);
}