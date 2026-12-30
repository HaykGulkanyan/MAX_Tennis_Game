/** "You left a match unfinished": the score so far, and a way back in. */

import type React from 'react';

import { useCareer } from '../career/useCareer';
import { VENUE_INFO } from '../game/venues';
import { careerKey, useMatchSaves } from '../state/matchSave';
import type { SavedKind, SavedMatch } from '../state/matchSave';

/** The saved match of this kind, if it can still be resumed. */
export function useResumable(kind: SavedKind): SavedMatch | null {
  const saved = useMatchSaves((s) => s[kind]);
  const career = useCareer((s) => s.career);
  if (!saved) return null;
  if (kind === 'career' && (!career || saved.careerKey !== careerKey(career))) return null;
  return saved;
}

export function scoreLine(m: SavedMatch): string {
  const sets = [...m.snapshot.match.setScores, m.snapshot.match.games];
  return sets.map(([a, b]) => `${a}-${b}`).join('  ');
}

export function ResumeMatch(props: { kind: SavedKind; onResume: (kind: SavedKind) => void }): React.ReactElement | null {
  const saved = useResumable(props.kind);
  const drop = useMatchSaves((s) => s.drop);
  if (!saved) return null;
  return (
    <div className="rs" role="status">
      <div className="rs-text">
        <span className="rs-kicker">{props.kind === 'career' ? 'Career match in progress' : 'Match in progress'}</span>
        <span className="rs-title">
          vs {saved.profiles[1].name || 'Computer'} · {scoreLine(saved)}
        </span>
        <span className="rs-meta">{VENUE_INFO[saved.venue].name}</span>
      </div>
      <button type="button" className="rs-go" onClick={() => props.onResume(props.kind)}>
        Resume match
      </button>
      <button type="button" className="rs-drop" onClick={() => drop(props.kind)}>
        Discard
      </button>
    </div>
  );
}
