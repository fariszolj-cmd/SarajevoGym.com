export type UserRole = 'user' | 'admin';

export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: string;
  ageConfirmedAt?: string | null;
  isAuthenticated: boolean;
};
