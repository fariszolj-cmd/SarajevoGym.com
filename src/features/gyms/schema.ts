import { z } from 'zod';

export const gymPriceSchema = z.object({
  plan: z.enum(['day', 'week', 'month', '3month', 'year', 'student_month']).default('month'),
  amount: z.number().min(0, 'Price must be 0 or higher'),
  currency: z.literal('BAM').default('BAM'),
  friendlyLabel: z.string().min(1, 'Price label is required'),
});

// Drafts (e.g. OpenStreetMap imports) are hidden from visitors by RLS, so they may be incomplete.
// Publishing needs only what proves the gym exists: a confirmed address and a verification date.
// Price, phone and descriptions are shown as "not listed" when missing.
const gymFieldsSchema = z.object({
  slug: z.string().min(2, 'Slug is required'),
  status: z.enum(['draft', 'published']).default('published'),
  source: z.string().min(1).default('manual'),
  name: z.string().min(2, 'Name is required'),
  address: z.string(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  phone: z.string(),
  website: z.string().url('Website must be a valid URL').or(z.literal('')),
  instagram: z.string(),
  contactEmail: z.string().email('Gym contact email must be valid').or(z.literal('')).default(''),
  coverPhoto: z.string().url().nullable().default(null),
  photos: z.array(z.string().url()).max(6, 'A gym can have up to 6 photos').default([]),
  recommended: z.boolean().default(false),
  lastVerified: z.string(),
  description: z.object({
    bs: z.string(),
    en: z.string(),
  }),
  bestFor: z.array(z.string()).default([]),
  amenities: z.array(z.string()).default([]),
  prices: z.array(gymPriceSchema),
  openingHours: z.record(z.string(), z.string()).default({}),
  pros: z.object({
    bs: z.array(z.string()).default([]),
    en: z.array(z.string()).default([]),
  }),
  cons: z.object({
    bs: z.array(z.string()).default([]),
    en: z.array(z.string()).default([]),
  }),
});

const publishedRequirements: Array<{ path: (string | number)[]; isMissing: (gym: z.infer<typeof gymFieldsSchema>) => boolean; message: string }> = [
  { path: ['address'], isMissing: (gym) => gym.address.trim().length < 4, message: 'Address is required' },
  { path: ['lastVerified'], isMissing: (gym) => !gym.lastVerified, message: 'Verification date is required' },
];

export const gymSchema = gymFieldsSchema.superRefine((gym, context) => {
  if (gym.status !== 'published') {
    return;
  }
  for (const requirement of publishedRequirements) {
    if (requirement.isMissing(gym)) {
      context.addIssue({ code: 'custom', path: requirement.path, message: requirement.message });
    }
  }
});

export type GymFormValues = z.infer<typeof gymSchema>;
