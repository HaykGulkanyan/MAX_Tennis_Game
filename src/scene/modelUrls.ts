/** Where the 3D models live. Kept apart so loading and drawing agree on them. */

import type { Character } from '../game/avatar';
import type { Venue } from '../game/venues';

export function modelUrl(character: Character): string {
  return `${import.meta.env.BASE_URL}models/${character === 'custom' ? 'player' : character}.glb`;
}

export function venueUrl(venue: Venue): string {
  return `${import.meta.env.BASE_URL}models/venue_${venue}.glb`;
}
