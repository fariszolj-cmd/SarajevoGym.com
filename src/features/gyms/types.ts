export type GymPrice = {
  plan: 'day' | 'week' | 'month' | '3month' | 'year' | 'student_month' | string;
  amount: number;
  currency: 'BAM';
  friendlyLabel: string;
};

export type GymStatus = 'draft' | 'published';

export type Gym = {
  slug: string;
  status: GymStatus;
  /** 'manual' for admin-entered gyms, 'osm:<type>/<id>' for OpenStreetMap imports. */
  source: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  website: string;
  instagram: string;
  contactEmail: string;
  coverPhoto: string | null;
  photos: string[];
  recommended: boolean;
  lastVerified: string;
  description: {
    bs: string;
    en: string;
  };
  bestFor: string[];
  amenities: string[];
  prices: GymPrice[];
  openingHours: Record<string, string>;
  pros: {
    bs: string[];
    en: string[];
  };
  cons: {
    bs: string[];
    en: string[];
  };
};

export type SortOption = 'distance' | 'price' | 'recommended';
