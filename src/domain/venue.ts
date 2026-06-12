import type { Entity, Country } from './common.js';

export interface Venue extends Entity {
  name: string | null;
  city: string | null;
  country: Country | null;
  capacity: number | null;
  surface: string | null; // grass / artificial
  image: string | null;
}
