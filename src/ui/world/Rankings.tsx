/** The world rankings, with you in them. Shown at the tennis center and on the phone. */

import type React from 'react';

import type { Career } from '../../career/career';
import { rankings, worldRank } from '../../world/world';

export function Rankings(props: { career: Career }): React.ReactElement {
  const rank = worldRank(props.career);
  return (
    <>
      <p className="cr-muted cr-gap">
        {rank === null ? (
          'You are not ranked yet. Win a match to get on the list.'
        ) : (
          <>
            Your world ranking: <strong className="cr-lime">#{rank}</strong>. Every win helps, and tournaments help most.
          </>
        )}
      </p>
      <ol className="wd-ranks">
        {rankings(props.career).map((r) => (
          <li key={r.id} className={r.you ? 'is-you' : ''}>
            <span>#{r.rank}</span>
            {r.name}
            {r.you && ' (you)'}
          </li>
        ))}
      </ol>
    </>
  );
}
