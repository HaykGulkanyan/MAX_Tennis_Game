import type { AiStyle } from '../../game/ai';
import type { AttributeKey } from '../../game/rules';

/** How each AI style is described to the player. */
export const STYLE_LABELS: Record<AiStyle, string> = {
  'all-round': 'All-rounder',
  power: 'Power hitter',
  defender: 'Defender',
  strategist: 'Strategist',
  'serve-volley': 'Serve & volley',
};

export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  forehand: 'Forehand',
  backhand: 'Backhand',
  serve: 'Serve',
  volley: 'Volley',
  speed: 'Speed',
  stamina: 'Stamina',
  accuracy: 'Accuracy',
  power: 'Power',
  reflexes: 'Reflexes',
  consistency: 'Consistency',
};

/** Colour of an attribute value: grey, blue, lime, gold. */
export function attributeTone(value: number): string {
  return value >= 85 ? 'gold' : value >= 70 ? 'lime' : value >= 50 ? 'blue' : 'grey';
}
