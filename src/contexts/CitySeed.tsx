'use client';

import type { ReactNode } from 'react';
import { seedCities } from '@/config/cities.config';

/**
 * Wraps the city pages and hands the server's city registry to the client-side
 * city config before anything below it renders, on the server pass and in the
 * browser alike. Seeding during render (not in an effect) is the point: the
 * children read getCityConfig() while rendering, and an effect would be too late.
 */
export default function CitySeed({ cities, children }: { cities: readonly unknown[]; children: ReactNode }) {
  seedCities(cities);
  return <>{children}</>;
}
