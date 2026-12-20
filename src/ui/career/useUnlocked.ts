import { useMemo } from 'react';

import { EMPTY_RECORD, progressOf } from '../../career/career';
import { isMet } from '../../career/requirements';
import type { Progress } from '../../career/requirements';
import { ROSTER_PLAYERS } from '../../career/roster';
import { useCareer } from '../../career/useCareer';

const NO_CAREER: Progress = { level: 1, record: EMPTY_RECORD, chapter: 1 };

/**
 * Which roster players are open: those the career has unlocked, or without a
 * career the starting line-up. Also the progress used for "how far along",
 * and the players unlocked since the collection was last opened.
 */
export function useUnlocked(): { unlocked: Set<string>; progress: Progress; fresh: Set<string> } {
  const career = useCareer((s) => s.career);
  return useMemo(() => {
    const progress = career ? progressOf(career) : NO_CAREER;
    const unlocked = new Set<string>(
      career ? career.unlockedPlayers : ROSTER_PLAYERS.filter((p) => isMet(p.unlock, NO_CAREER)).map((p) => p.id),
    );
    return { unlocked, progress, fresh: new Set(career?.newPlayers ?? []) };
  }, [career]);
}
