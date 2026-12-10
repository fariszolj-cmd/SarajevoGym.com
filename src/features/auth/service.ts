import type { AppUser, UserRole } from './types';
import type { User } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';
import { isSupabaseConfigured } from '@/lib/env';

const STORAGE_KEY = 'sarajevogym-auth-user';

export const demoUsers: Record<UserRole, AppUser> = {
  user: {
    id: 'user-1',
    email: 'member@sarajevogym.com',
    name: 'Sarajevo Member',
    role: 'user',
    isAuthenticated: true,
  },
  admin: {
    id: 'admin-1',
    email: 'admin@sarajevogym.com',
    name: 'Gym Admin',
    role: 'admin',
    isAuthenticated: true,
  },
};

export function getStoredUser(): AppUser | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const user = JSON.parse(raw) as AppUser;
    return user && user.email ? user : null;
  } catch {
    return null;
  }
}

export function persistUser(user: AppUser | null): void {
  if (typeof window === 'undefined') {
    return;
  }

  if (!user) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function signIn(role: UserRole): AppUser {
  const nextUser = demoUsers[role];
  persistUser(nextUser);
  return nextUser;
}

export function signOut(): void {
  persistUser(null);
}

export async function signInWithGoogle(): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Google sign-in is not configured for this app yet.');
  }

  const { error } = await getSupabaseClient().auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}login`,
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error) {
    throw error;
  }
}

export async function confirmAccountAge(): Promise<string> {
  if (!isSupabaseConfigured) {
    return new Date().toISOString();
  }

  const { data, error } = await getSupabaseClient().rpc('confirm_account_age');
  if (error) {
    throw new Error(`Could not save your age confirmation. Apply the age-confirmation migration first. ${error.message}`);
  }

  return typeof data === 'string' ? data : new Date().toISOString();
}

export async function getAuthenticatedUser(authUser: User): Promise<AppUser> {
  const client = getSupabaseClient();
  const result = await client
    .from('profiles')
    .select('display_name, role, created_at, age_confirmed_at')
    .eq('id', authUser.id)
    .single();
  let profile = result.data as {
    display_name: string;
    role: UserRole;
    created_at: string;
    age_confirmed_at?: string | null;
  } | null;
  let profileError = result.error;

  if (profileError?.message.includes('age_confirmed_at')) {
    const fallbackResult = await client
      .from('profiles')
      .select('display_name, role, created_at')
      .eq('id', authUser.id)
      .single();
    profileError = fallbackResult.error;
    profile = fallbackResult.data
      ? { ...fallbackResult.data, age_confirmed_at: null } as typeof profile
      : null;
  }

  if (profileError || !profile) {
    throw new Error(`Could not load your account profile: ${profileError?.message ?? 'Profile not found.'}`);
  }

  if (profile.role !== 'user' && profile.role !== 'admin') {
    throw new Error('Your account has an unsupported role. Contact the site administrator.');
  }

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    name: profile.display_name || authUser.user_metadata.name || authUser.email || 'SarajevoGym member',
    role: profile.role,
    createdAt: profile.created_at,
    ageConfirmedAt: profile.age_confirmed_at ?? null,
    isAuthenticated: true,
  };
}
