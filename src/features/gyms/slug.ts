import type { Gym } from './types';

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

export function uniqueSlug(name: string, gyms: Pick<Gym, 'slug'>[]): string {
  const baseSlug = slugify(name);
  let candidate = baseSlug;
  let suffix = 2;

  while (gyms.some((gym) => gym.slug === candidate)) {
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}
