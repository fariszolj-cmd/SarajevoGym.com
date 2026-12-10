import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type VerificationAction = 'request' | 'preview' | 'validate' | 'changes' | 'unsubscribe';

type RequestBody = {
  action?: VerificationAction;
  gymSlug?: string;
  token?: string;
  requestedChanges?: string;
  businessName?: string;
  businessEmail?: string;
  businessAddress?: string;
  siteUrl?: string;
};

type GymRow = {
  id: string;
  slug: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  website: string;
  instagram: string;
  contact_email: string;
  verification_email_opted_out: boolean;
  recommended: boolean;
  description: unknown;
  best_for: string[];
  opening_hours: Record<string, string>;
  gym_amenities: Array<{ amenity_id: string }> | null;
  gym_prices: Array<{ amount: number; currency: string; plan_type: string; friendly_label: unknown }> | null;
  gym_photos: Array<{ storage_path: string; sort_order: number }> | null;
  cover_photo: string | null;
  last_verified: string | null;
};

type VerificationRow = {
  id: string;
  gym_id: string;
  status: string;
  expires_at: string;
  gyms: Pick<GymRow, 'name' | 'address'>;
};

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';
const emailFrom = Deno.env.get('EMAIL_FROM') ?? '';
const configuredSiteUrl = Deno.env.get('PUBLIC_SITE_URL') ?? '';
const configuredOrigins = (Deno.env.get('APP_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function isAllowedOrigin(origin: string): boolean {
  return configuredOrigins.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin);
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function jsonResponse(origin: string, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  });
}

function htmlEscape(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function plainValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value && typeof value === 'object') {
    const values = Object.values(value as Record<string, unknown>).filter((item) => typeof item === 'string');
    return values.join(' / ');
  }
  return '';
}

function makeToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function verificationPageUrl(siteUrl: string, token: string, action: string): string {
  const base = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;
  const appUrl = new URL('verify-gym', base);
  appUrl.searchParams.set('token', token);
  appUrl.searchParams.set('action', action);
  return appUrl.toString();
}

async function sendEmail(to: string, subject: string, html: string, unsubscribeUrl: string): Promise<void> {
  if (!resendApiKey || !emailFrom) {
    throw new Error('Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM in Supabase Function secrets.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: emailFrom,
      to: [to],
      subject,
      html,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Email delivery failed (${response.status}). Check the Resend sender configuration.`);
  }
}

async function requireAdmin(request: Request) {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    throw new Error('Sign in as an admin to request verification.');
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) {
    throw new Error('Your sign-in session is invalid. Sign in again.');
  }

  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  if (profileError || profile?.role !== 'admin') {
    throw new Error('Only an admin can request gym verification.');
  }

  return user;
}

async function findVerification(serviceClient: ReturnType<typeof createClient>, token: string) {
  const { data, error } = await serviceClient
    .from('gym_verification_requests')
    .select('id, gym_id, status, expires_at, gyms!inner(name, address)')
    .eq('token_hash', await hashToken(token))
    .maybeSingle();

  if (error || !data) {
    throw new Error('This verification link is invalid or has expired.');
  }

  const row = data as unknown as VerificationRow;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    throw new Error('This verification link has expired. Contact SarajevoGym for a new request.');
  }

  return row;
}

async function handleRequest(body: RequestBody, request: Request): Promise<Response> {
  const user = await requireAdmin(request);
  const gymSlug = body.gymSlug?.trim();
  const businessName = body.businessName?.trim();
  const businessEmail = body.businessEmail?.trim();
  const businessAddress = body.businessAddress?.trim();
  const siteUrl = body.siteUrl?.trim();

  if (!gymSlug || !businessName || !businessEmail || !businessAddress || !siteUrl) {
    throw new Error('Add the business address and public site URL before sending verification emails.');
  }
  if (!configuredSiteUrl || new URL(siteUrl).origin !== new URL(configuredSiteUrl).origin) {
    throw new Error('The public site URL does not match the configured verification link domain.');
  }

  const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey);
  const { data: gymData, error: gymError } = await serviceClient
    .from('gyms')
    .select('id, slug, name, address, latitude, longitude, phone, website, instagram, contact_email, verification_email_opted_out, recommended, description, best_for, opening_hours, gym_amenities(amenity_id), gym_prices(amount, currency, plan_type, friendly_label), gym_photos(storage_path, sort_order), cover_photo, last_verified')
    .eq('slug', gymSlug)
    .single();
  if (gymError || !gymData) {
    throw new Error('Could not load this gym from the database.');
  }

  const gym = gymData as unknown as GymRow;
  if (!gym.contact_email) {
    throw new Error('Add this gym’s contact email in Admin before requesting verification.');
  }
  if (gym.verification_email_opted_out) {
    throw new Error('This gym has unsubscribed from verification emails. Update its contact email before trying again.');
  }

  const token = makeToken();
  const tokenHash = await hashToken(token);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const { data: inserted, error: insertError } = await serviceClient
    .from('gym_verification_requests')
    .insert({
      gym_id: gym.id,
      token_hash: tokenHash,
      recipient_email: gym.contact_email,
      requested_by: user.id,
      business_name: businessName,
      business_address: businessAddress,
      business_email: businessEmail,
      expires_at: expiresAt,
    })
    .select('id')
    .single();
  if (insertError || !inserted) {
    throw new Error('Could not create the verification request.');
  }

  const validateUrl = verificationPageUrl(siteUrl, token, 'validate');
  const changesUrl = verificationPageUrl(siteUrl, token, 'changes');
  const unsubscribeUrl = verificationPageUrl(siteUrl, token, 'unsubscribe');
  const prices = (gym.gym_prices ?? []).map((price) => `${price.plan_type}: ${price.amount} ${price.currency} (${plainValue(price.friendly_label)})`).join('\n') || 'No prices listed';
  const amenitiesList = (gym.gym_amenities ?? []).map((item) => item.amenity_id).join(', ') || 'None listed';
  const photos = [gym.cover_photo, ...(gym.gym_photos ?? []).sort((a, b) => a.sort_order - b.sort_order).map((photo) => photo.storage_path)].filter(Boolean).join('\n') || 'None';
  const details = [
    ['Gym', gym.name],
    ['Address', gym.address],
    ['Phone', gym.phone],
    ['Website', gym.website],
    ['Instagram', gym.instagram],
    ['Recommended', gym.recommended ? 'Yes' : 'No'],
    ['Last verified', gym.last_verified ?? 'Not set'],
    ['Opening hours', Object.entries(gym.opening_hours ?? {}).map(([day, hours]) => `${day}: ${hours}`).join('\n') || 'Not listed'],
    ['Prices', prices],
    ['Facilities and services', amenitiesList],
    ['Training focus', (gym.best_for ?? []).join(', ') || 'None listed'],
    ['Description', plainValue(gym.description) || 'Not listed'],
    ['Photos', photos],
  ];
  const detailsHtml = details.map(([label, value]) => `<p><strong>${htmlEscape(label)}:</strong><br>${htmlEscape(value).replace(/\n/g, '<br>')}</p>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;max-width:680px;color:#171717;line-height:1.55"><h1>Review your gym listing</h1><p>Hello,</p><p>Please verify that the following SarajevoGym listing is accurate. Choose an option below.</p>${detailsHtml}<p><a href="${htmlEscape(validateUrl)}" style="display:inline-block;padding:12px 18px;background:#171717;color:#fff;text-decoration:none">Validate listing</a></p><p><a href="${htmlEscape(changesUrl)}">Request changes and describe corrections</a></p><hr><p>${htmlEscape(businessName)}<br>${htmlEscape(businessAddress)}<br><a href="mailto:${htmlEscape(businessEmail)}">${htmlEscape(businessEmail)}</a></p><p style="font-size:12px;color:#666">This verification link expires in 14 days. <a href="${htmlEscape(unsubscribeUrl)}">Unsubscribe from verification emails</a>.</p></div>`;

  try {
    await sendEmail(gym.contact_email, `${businessName}: please verify ${gym.name}`, html, unsubscribeUrl);
  } catch (error) {
    await serviceClient.from('gym_verification_requests').delete().eq('id', inserted.id);
    throw error;
  }

  return jsonResponse(request.headers.get('origin') ?? '', 200, { id: inserted.id, status: 'pending' });
}

async function handleOwnerResponse(body: RequestBody, request: Request): Promise<Response> {
  const token = body.token?.trim();
  if (!token || token.length !== 64) {
    throw new Error('This verification link is invalid or has expired.');
  }

  const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey);
  const verification = await findVerification(serviceClient, token);
  if (body.action === 'preview') {
    return jsonResponse(request.headers.get('origin') ?? '', 200, {
      gymName: verification.gyms.name,
      gymAddress: verification.gyms.address,
      status: verification.status,
      expiresAt: verification.expires_at,
    });
  }

  if (verification.status !== 'pending') {
    throw new Error('This verification request has already been answered.');
  }

  if (body.action === 'unsubscribe') {
    const { error } = await serviceClient
      .from('gyms')
      .update({ verification_email_opted_out: true })
      .eq('id', verification.gym_id);
    if (error) throw new Error('Could not save your unsubscribe request.');

    await serviceClient
      .from('gym_verification_requests')
      .update({ status: 'unsubscribed', responded_at: new Date().toISOString() })
      .eq('id', verification.id);
    return jsonResponse(request.headers.get('origin') ?? '', 200, { status: 'unsubscribed' });
  }

  if (body.action === 'validate') {
    const { error: gymError } = await serviceClient
      .from('gyms')
      .update({ last_verified: new Date().toISOString().slice(0, 10) })
      .eq('id', verification.gym_id);
    if (gymError) throw new Error('Could not update the listing verification date.');

    const { error } = await serviceClient
      .from('gym_verification_requests')
      .update({ status: 'validated', responded_at: new Date().toISOString() })
      .eq('id', verification.id);
    if (error) throw new Error('Could not record your validation.');
    return jsonResponse(request.headers.get('origin') ?? '', 200, { status: 'validated' });
  }

  if (body.action === 'changes') {
    const requestedChanges = body.requestedChanges?.trim() ?? '';
    if (requestedChanges.length < 10 || requestedChanges.length > 2000) {
      throw new Error('Please describe the corrections in 10 to 2,000 characters.');
    }

    const { error } = await serviceClient
      .from('gym_verification_requests')
      .update({ status: 'changes_requested', requested_changes: requestedChanges, responded_at: new Date().toISOString() })
      .eq('id', verification.id);
    if (error) throw new Error('Could not record the requested changes.');
    return jsonResponse(request.headers.get('origin') ?? '', 200, { status: 'changes_requested' });
  }

  throw new Error('Unsupported verification response.');
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  if (request.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) return new Response('Forbidden', { status: 403 });
    return new Response('ok', { headers: corsHeaders(origin) });
  }
  if (request.method !== 'POST' || !isAllowedOrigin(origin)) {
    return jsonResponse(origin, 403, { error: 'Request origin or method is not allowed.' });
  }

  try {
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      throw new Error('Supabase function secrets are not configured.');
    }
    const body = await request.json() as RequestBody;
    if (body.action === 'request') return await handleRequest(body, request);
    return await handleOwnerResponse(body, request);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Verification request failed.';
    const status = message.includes('Only an admin') || message.includes('Sign in as an admin') ? 403 : 400;
    return jsonResponse(origin, status, { error: message });
  }
});