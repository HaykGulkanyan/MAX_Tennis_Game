/** Covers a match while its court and players load, so nobody sees an empty screen. */

import { useEffect, useState } from 'react';
import type React from 'react';

import { VENUE_INFO } from '../../game/venues';
import { useStore } from '../../state/store';

const TIPS = [
  'Hold right click to charge a harder shot.',
  'Press C to change the camera.',
  'Aim with the mouse: the marker shows where your shot will go.',
  'Hold Shift for a slice, or Space for a lob.',
  'Hold Q for a drop shot when your opponent is far back.',
];

/** After this long, say that it is still working. */
const SLOW_MS = 6000;

export function MatchLoading(): React.ReactElement {
  const venue = VENUE_INFO[useStore((s) => s.venue)];
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  // Clicks stop here, so an impatient one is not also the first serve.
  return (
    <div className="ml" role="status" onMouseDown={(e) => e.stopPropagation()}>
      <div className="ml-ball" aria-hidden="true" />
      <p className="ml-surface">{venue.surface}</p>
      <p className="ml-title">{venue.name}</p>
      <p className="ml-note">{slow ? 'Almost there. The first match takes the longest.' : 'Getting the court ready…'}</p>
      <div className="ml-bar" aria-hidden="true"><span /></div>
      <p className="ml-tip">{tip}</p>
    </div>
  );
}
