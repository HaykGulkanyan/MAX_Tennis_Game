/**
 * A player picture for the menu pages: Max, or one of the roster, rendered
 * from the game model.
 */

import type React from 'react';

import { DEFAULT_AVATAR } from '../../game/avatar';
import { rosterPlayer } from '../../career/roster';
import { Portrait } from '../portraits';
import type { Framing } from '../portraitStore';

export const MAX_COLOR = '#e8503a';

export function PlayerArt(props: { id: string; className?: string; framing?: Framing; alt?: string }): React.ReactElement | null {
  const p = rosterPlayer(props.id);
  const color = p ? p.color : MAX_COLOR;
  const avatar = p ? p.avatar : DEFAULT_AVATAR;
  return <Portrait color={color} avatar={avatar} framing={props.framing ?? 'full'} className={props.className} alt={props.alt} />;
}
