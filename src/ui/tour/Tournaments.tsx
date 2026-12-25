/** At the stadium: the tournament you are in, what you can enter this week, and the weeks ahead. */

import { useState } from 'react';
import type React from 'react';

import type { Career } from '../../career/career';
import { fullName, overall, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { LEVELS, eventsInWeek } from '../../tour/events';
import type { TourEvent } from '../../tour/events';
import { activeEvent, entryState, playerName, roundLabel, roundsIn, weekOfDay } from '../../tour/tour';
import type { EntryState } from '../../tour/tour';
import { CITY_CHAPTER, cityOpen } from '../../world/world';
import { Portrait } from '../portraits';
import { CITY_NAME } from '../world/places';

const WEEKS_AHEAD = 7;

function Travel(props: { career: Career; event: TourEvent }): React.ReactElement {
  const travel = useCareer((s) => s.travel);
  const { event } = props;
  return cityOpen(props.career, event.city) ? (
    <button
      type="button"
      className="cr-btn cr-btn-ghost"
      onClick={() => {
        playUiClick();
        travel(event.city);
      }}
    >
      Fly to {CITY_NAME[event.city]} · takes a day
    </button>
  ) : (
    <span className="cr-muted">{CITY_NAME[event.city]} opens in story chapter {CITY_CHAPTER[event.city]}</span>
  );
}

function Bracket(props: { career: Career; rounds: string[][]; event: TourEvent; round: number }): React.ReactElement {
  const { career, rounds, event, round } = props;
  const me = career.identity.nickname || career.identity.firstName;
  return (
    <div className="tr-bracket" role="group" aria-label="Draw">
      {rounds.slice(0, -1).map((players, r) => (
        <ol key={r}>
          <li className="tr-round">{roundLabel(event, r)}</li>
          {players.map((id, i) => {
            // Later rounds show only what has been decided.
            const known = r <= round;
            const out = known && r < round && !rounds[r + 1].includes(id);
            return (
              <li key={i} className={`${known && id === 'you' ? 'is-you' : ''} ${out ? 'is-out' : ''} ${i % 2 ? 'is-second' : ''}`}>
                {known ? (id === 'you' ? me : playerName(id)) : '…'}
              </li>
            );
          })}
        </ol>
      ))}
    </div>
  );
}

function Active(props: { career: Career; onPlay: (opponentId: string, kind: 'tour') => void }): React.ReactElement | null {
  const { career } = props;
  const withdraw = useCareer((s) => s.withdraw);
  const [leaving, setLeaving] = useState(false);
  const a = activeEvent(career);
  const p = a ? rosterPlayer(a.opponent) : undefined;
  if (!a || !p) return null;
  const level = LEVELS[a.event.level];
  return (
    <article className="tr-active">
      <div className="tr-active-head">
        <div>
          <span className="cr-label">
            {level.label} · {CITY_NAME[a.event.city]} · Week {a.week}
          </span>
          <h3 className="tr-name">{a.event.name}</h3>
        </div>
        <span className="cr-muted">
          Champion: {level.points} points, {level.money.toLocaleString()} cr
        </span>
      </div>
      <div className="tr-next">
        <Portrait color={p.color} avatar={p.avatar} alt={fullName(p)} className="tr-next-img" />
        <div>
          <span className="cr-lime cr-strong">{roundLabel(a.event, a.round)}</span>
          <h4 className="hub-opponent-name">{fullName(p)}</h4>
          <p className="cr-muted cr-small">
            Overall {overall(p.attributes)} · {a.final ? 'Best of three sets' : 'One set'}
          </p>
          <div className="tr-actions">
            {career.world.city === a.event.city ? (
              <button type="button" className="cr-btn cr-btn-lime" onClick={() => props.onPlay(a.opponent, 'tour')}>
                Play the {roundLabel(a.event, a.round).toLowerCase()}
              </button>
            ) : (
              <Travel career={career} event={a.event} />
            )}
            {leaving ? (
              <>
                <button type="button" className="cr-btn cr-btn-danger" onClick={() => withdraw()}>
                  Withdraw for good
                </button>
                <button type="button" className="cr-btn cr-btn-ghost" onClick={() => setLeaving(false)}>
                  Stay in
                </button>
              </>
            ) : (
              <button type="button" className="hub-tab hub-tab-quiet" onClick={() => setLeaving(true)}>
                Withdraw
              </button>
            )}
          </div>
        </div>
      </div>
      <Bracket career={career} rounds={a.rounds} event={a.event} round={a.round} />
    </article>
  );
}

function why(state: EntryState, event: TourEvent, career: Career): string {
  switch (state) {
    case 'played': {
      const log = [...career.tour.history].reverse().find((h) => h.eventId === event.id);
      return career.tour.active?.eventId === event.id ? 'You are in this one' : log ? `Played: ${log.result}` : 'Played';
    }
    case 'over': return 'Entries are closed';
    case 'rank': return `For the world top ${LEVELS[event.level].entryRank}`;
    case 'later': return 'Entries open on Wednesday';
    case 'busy': return 'Finish your current tournament first';
    case 'story': return 'Opens after the Summer Cup in the story';
    default: return '';
  }
}

function EventRow(props: { career: Career; event: TourEvent; week: number }): React.ReactElement {
  const { career, event, week } = props;
  const enter = useCareer((s) => s.enterEvent);
  const level = LEVELS[event.level];
  const state = entryState(career, event, week);
  return (
    <li className={`tr-event is-${event.level}`}>
      <span className="tr-level">{level.label}</span>
      <span className="tr-event-text">
        <strong>{event.name}</strong>
        <span className="cr-muted cr-small">
          {CITY_NAME[event.city]} · {roundsIn(event)} rounds · {level.points} points · {level.money.toLocaleString()} cr
        </span>
      </span>
      {state !== 'open' ? (
        <span className="cr-muted cr-small tr-why">{why(state, event, career)}</span>
      ) : career.world.city === event.city ? (
        <button
          type="button"
          className="cr-btn cr-btn-lime"
          onClick={() => {
            playUiClick();
            enter(event.id);
          }}
        >
          Enter
        </button>
      ) : (
        <Travel career={career} event={event} />
      )}
    </li>
  );
}

export function Tournaments(props: { career: Career; onPlay: (opponentId: string, kind: 'tour') => void }): React.ReactElement {
  const { career } = props;
  const week = weekOfDay(career.world.day);
  return (
    <section className="tr-tour">
      <Active career={career} onPlay={props.onPlay} />
      <h3 className="cr-label">This week</h3>
      <ul className="tr-events">
        {eventsInWeek(week).map((e) => (
          <EventRow key={e.id} career={career} event={e} week={week} />
        ))}
      </ul>
      <p className="cr-note">
        Enter from Wednesday to Saturday. Once you are in, your rounds wait until you are ready to play them.
      </p>
      <h3 className="cr-label cr-gap-top">Coming up</h3>
      <ul className="tr-ahead">
        {Array.from({ length: WEEKS_AHEAD }, (_, i) => week + 1 + i).map((w) => {
          const e = eventsInWeek(w)[1];
          const { label, entryRank } = LEVELS[e.level];
          return (
            <li key={w}>
              <span className="cr-muted">Week {w}</span>
              <strong>{e.name}</strong>
              <span className="cr-muted cr-small">
                {label} · {CITY_NAME[e.city]}
                {entryRank && ` · top ${entryRank}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function TournamentHistory(props: { career: Career }): React.ReactElement {
  const { history } = props.career.tour;
  if (!history.length) return <p className="cr-muted">No tour tournaments yet. Enter one at the stadium.</p>;
  return (
    <ul className="tr-history">
      {[...history].reverse().map((h, i) => {
        const event = eventsInWeek(h.week).find((e) => e.id === h.eventId);
        return (
          <li key={`${h.eventId}-${h.week}-${i}`} className={h.result === 'Champion' ? 'is-title' : ''}>
            <span className="cr-muted">Week {h.week}</span>
            <strong>{event?.name ?? h.eventId}</strong>
            <span>{h.result === 'Champion' ? '🏆 Champion' : `Out in the ${h.result.toLowerCase()}`}</span>
            <span className="cr-muted cr-small">
              +{h.points} pts · +{h.money.toLocaleString()} cr
              {h.champion !== 'you' && ` · won by ${playerName(h.champion)}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
