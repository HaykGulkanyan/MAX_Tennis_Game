/**
 * The walk-on before a match: the event and venue, then a card for each player
 * while the match camera visits them. The match is paused until it ends. Any
 * key or click goes straight to the first serve.
 */

import { useEffect, useRef, useState } from 'react';
import type React from 'react';

import { ENTRANCE, entrancePart } from '../../scene/director';
import type { EntrancePart } from '../../scene/director';

export type EntranceCard = { name: string; color: string; lines: string[] };
export type EntranceInfo = { event: string; round: string; venue: string; you: EntranceCard; rival: EntranceCard };

function Card(props: { card: EntranceCard; right?: boolean }): React.ReactElement {
  return (
    <div className={`ci-card ${props.right ? 'is-right' : ''}`} style={{ '--who': props.card.color } as React.CSSProperties}>
      <p className="ci-card-name">{props.card.name}</p>
      {props.card.lines.map((line) => (
        <p key={line} className="ci-card-line">{line}</p>
      ))}
    </div>
  );
}

export function Entrance(props: { info: EntranceInfo; clock: () => number; onDone: () => void }): React.ReactElement {
  const [part, setPart] = useState<EntrancePart>('stadium');
  const { clock, info } = props;
  // Held in a ref, so a new callback from the parent never restarts the timer.
  const finish = useRef(props.onDone);
  useEffect(() => {
    finish.current = props.onDone;
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const t = clock();
      setPart(entrancePart(t));
      if (t >= ENTRANCE.end) finish.current();
    }, 80);
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) finish.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [clock]);

  return (
    <div className="ci-entrance" onClick={() => finish.current()}>
      <div className="ci-bars" aria-hidden="true" />
      {part === 'stadium' && (
        <div className="ci-event">
          <p className="ci-event-round">{info.round}</p>
          <p className="ci-event-name">{info.event}</p>
          <p className="ci-event-venue">{info.venue}</p>
        </div>
      )}
      {part === 'you' && <Card card={info.you} />}
      {part === 'rival' && <Card card={info.rival} right />}
      <button type="button" className="ci-skip">Skip ▸▸</button>
    </div>
  );
}
