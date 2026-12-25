/** The six places of each city: names, where they are on the map, and who you find there. */

import type { Career } from '../../career/career';
import type { Venue } from '../../game/venues';
import { MISSIONS } from '../../story/missions';
import { missionStatus } from '../../story/story';
import type { Location, Mission, SetId } from '../../story/types';
import { hasMet } from '../../world/world';

export const CITY_NAME: Record<Venue, string> = { beach: 'Port Solano', paris: 'Paris', sydney: 'Sydney' };

export const PLACE_NAME: Record<Venue, Record<Location, string>> = {
  beach: {
    home: 'Home', academy: 'Solano Academy', center: 'Tennis Center', store: 'Ortiz Sports', stadium: 'Solano Stadium', training: 'Training Courts',
  },
  paris: {
    home: 'Hotel', academy: 'Practice Club', center: 'Press Center', store: 'Ortiz Pop-up', stadium: 'Lumière Stadium', training: 'Training Lawns',
  },
  sydney: {
    home: 'Hotel', academy: 'Practice Club', center: 'Press Center', store: 'Ortiz Pop-up', stadium: 'Harbour Arena', training: 'Harbour Courts',
  },
};

export const PLACE_BLURB: Record<Location, string> = {
  home: 'Sleep, and change your outfit',
  academy: 'Practice matches',
  center: 'Rankings, records and collection',
  store: 'Rackets and outfits',
  stadium: 'Tournaments and the Sunday Showdown',
  training: 'Drills that raise your attributes',
};

/** Centre of each place on the 1200 x 620 map. */
export const PLACE_AT: Record<Location, [number, number]> = {
  home: [165, 415],
  store: [395, 290],
  academy: [385, 495],
  center: [640, 385],
  training: [865, 510],
  stadium: [935, 285],
};
export const PLACES = Object.keys(PLACE_AT) as Location[];

const COURT: Record<Venue, SetId> = { beach: 'court-solano', paris: 'court-paris', sydney: 'court-sydney' };
export const placeSet = (place: Location, city: Venue): SetId =>
  place === 'home' ? 'home' : place === 'store' ? 'store' : place === 'center' ? 'press' : COURT[city];

/** Missions you can play at a place now, the main one first. */
export const missionsAt = (career: Career, place: Location): Mission[] =>
  MISSIONS.filter((m) => m.location === place && ['available', 'active'].includes(missionStatus(career, m)));

const PEOPLE: Record<Location, { id: string; lines: string[] }[]> = {
  home: [
    { id: 'sam', lines: ['Your fridge has one lemon in it. We need to talk about that.', 'Sleep is training for people lying down.', 'I tidied up. By which I mean I moved things.'] },
  ],
  academy: [
    { id: 'rosa', lines: ['Pick someone better than you. That is how it works.', 'Win or lose, tell me one thing you learned.', 'You are early. Good.'] },
    { id: 'teo', lines: ['I swept court three for you.', 'Mind the lines. They are fresh.'] },
  ],
  center: [
    { id: 'priya', lines: ['Anything on the record today?', 'I have your first-serve numbers. Want to see them?', 'Rankings update after every match. So do my notes.'] },
    { id: 'teo', lines: ['So many photographs. I am in one. Only the elbow.'] },
  ],
  store: [
    { id: 'dani', lines: ['Try it before you buy it. Then buy it.', 'Strings are like shoes. Change them before they change you.', 'If it’s on the wall, it’s for sale. Except the clock.'] },
  ],
  stadium: [
    { id: 'marlowe', lines: ['Hear that? That’s the sound of ticket sales.', 'Sundays are double prize money. I love Sundays.'] },
    { id: 'tomas', lines: ['Sunday, full crowd, double money. Best day of the week.', 'One day they put my name on this place.'] },
  ],
  training: [
    { id: 'rosa', lines: ['Fresh legs learn. Tired legs only suffer.', 'Again. Slower. Then again, faster.'] },
    { id: 'sam', lines: ['I’ll count. You run. That’s teamwork.'] },
  ],
};

/** Someone you have met, if anyone is around; who and what they say changes with the day. */
export function whoIsHere(career: Career, place: Location): { id: string; line: string } | null {
  const around = PEOPLE[place].filter((p) => hasMet(career, p.id));
  if (!around.length) return null;
  const { day } = career.world;
  const p = around[day % around.length];
  return { id: p.id, line: p.lines[day % p.lines.length] };
}
