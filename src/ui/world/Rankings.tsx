/** The world rankings, with you in them. Shown at the tennis center and on the phone. */

import type React from 'react';

import type { Career } from '../../career/career';
import { rankings, reputation, reputationLabel, worldRank } from '../../tour/tour';

export function Rankings(props: { career: Career }): React.ReactElement {
  const rank = worldRank(props.career);
  return (
    <>
      <p className="cr-muted cr-gap">
        {rank === null ? (
          'You are not ranked yet. Win a match to get on the list.'
        ) : (
          <>
            Your world ranking: <strong className="cr-lime">#{rank}</strong>, with {Math.round(props.career.tour.mine)} points.
            Tournaments earn the most. Points fade a little each week, for everybody.
          </>
        )}{' '}
        Reputation: {reputationLabel(reputation(props.career)).toLowerCase()}.
      </p>
      <ol className="wd-ranks">
        {rankings(props.career).map((r) => (
          <li key={r.id} className={r.you ? 'is-you' : ''}>
            <span>#{r.rank}</span>
            {r.name}
            {r.you && ' (you)'}
            <span className={`tr-moved ${r.moved > 0 ? 'is-up' : r.moved < 0 ? 'is-down' : ''}`}>
              {r.moved > 0 ? `▲ ${r.moved}` : r.moved < 0 ? `▼ ${-r.moved}` : ''} {r.points.toLocaleString()} pts
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
