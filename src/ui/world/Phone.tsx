/** The phone: messages, the Rally feed, the calendar, and rankings with your stats. */

import { useEffect, useRef, useState } from 'react';
import type React from 'react';

import type { Career } from '../../career/career';
import { careerOverall } from '../../career/career';
import { fullName, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { BOND_MAX, bondLabel, storyCharacter } from '../../story/characters';
import { bondOf, currentMainMission, fillText } from '../../story/story';
import { ACCOUNTS, POSTS } from '../../world/phone';
import { ENTRY_DAYS, LEVELS, eventsInWeek } from '../../tour/events';
import { WEEKDAYS, isShowdownDay, messageById, unreadCount, weekOf, weekday } from '../../world/world';
import { Rankings } from './Rankings';
import { CITY_NAME, PLACE_NAME } from './places';

const APPS = ['Messages', 'Rally', 'Calendar', 'Stats'] as const;
type App = (typeof APPS)[number];

/** Name and handle of whoever wrote it. */
function author(id: string): { name: string; handle: string; color: string } {
  const c = storyCharacter(id);
  const name = c?.name ?? ACCOUNTS[id]?.name ?? id;
  return { name, handle: ACCOUNTS[id]?.handle ?? `@${name.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}`, color: c?.color ?? '#6ea8ff' };
}

function Badge(props: { id: string }): React.ReactElement {
  const a = author(props.id);
  return (
    <span className="wd-avatar" style={{ backgroundColor: a.color }} aria-hidden="true">
      {a.name[0]}
    </span>
  );
}

function Messages(props: { career: Career }): React.ReactElement {
  const { career } = props;
  const { inbox } = career.world;
  const readThread = useCareer((s) => s.readThread);
  const reply = useCareer((s) => s.reply);
  const [open, setOpen] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const items = inbox.flatMap((e) => {
    const m = messageById(e.id);
    return m ? [{ ...e, m }] : [];
  });
  useEffect(() => {
    // In braces on purpose: newer browsers return a promise here, which is not a clean-up.
    void end.current?.scrollIntoView({ block: 'end' });
  }, [open, inbox]);

  if (open) {
    const c = storyCharacter(open);
    return (
      <div className="wd-thread">
        <div className="wd-thread-head">
          <button type="button" className="cr-back" onClick={() => setOpen(null)}>
            ← All
          </button>
          <strong>{author(open).name}</strong>
          {c && (
            <span className="cr-muted cr-small">
              {bondLabel(c, bondOf(career, c.id))} · {bondOf(career, c.id)}/{BOND_MAX}
            </span>
          )}
        </div>
        {items
          .filter((i) => i.m.from === open)
          .map(({ m, day, reply: chosen }) => (
            <div key={m.id} className="wd-msgs">
              <span className="wd-msg-day">Day {day}</span>
              <p className="wd-msg">{fillText(m.text, career)}</p>
              {chosen !== null && m.replies?.[chosen] && (
                <>
                  <p className="wd-msg is-me">{m.replies[chosen].text}</p>
                  <p className="wd-msg">{fillText(m.replies[chosen].answer, career)}</p>
                </>
              )}
              {chosen === null && m.replies && (
                <div className="wd-replies">
                  {m.replies.map((r, i) => (
                    <button
                      key={r.text}
                      type="button"
                      onClick={() => {
                        playUiClick();
                        reply(m.id, i);
                      }}
                    >
                      {r.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        <div ref={end} />
      </div>
    );
  }

  const senders = [...new Set([...items].reverse().map((i) => i.m.from))];
  if (!senders.length) return <p className="cr-muted wd-empty">No messages yet. Play the story and people will write.</p>;
  return (
    <ul className="wd-threads">
      {senders.map((id) => {
        const mine = items.filter((i) => i.m.from === id);
        const last = mine[mine.length - 1];
        const unread = mine.filter((i) => !i.read).length;
        return (
          <li key={id}>
            <button
              type="button"
              className={unread ? 'is-unread' : ''}
              onClick={() => {
                playUiClick();
                setOpen(id);
                readThread(id);
              }}
            >
              <Badge id={id} />
              <span className="wd-thread-text">
                <strong>{author(id).name}</strong>
                <span>{fillText(last.m.text, career)}</span>
              </span>
              {unread > 0 && <span className="hub-dot">{unread}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Rally(props: { career: Career }): React.ReactElement {
  const { career } = props;
  const posts = [...career.world.feed].reverse().flatMap((e) => {
    const p = POSTS.find((x) => x.id === e.id);
    return p ? [{ ...p, day: e.day }] : [];
  });
  const me = career.identity.nickname || career.identity.firstName;
  const last = career.history[career.history.length - 1];
  const rival = last ? rosterPlayer(last.opponentId) : undefined;
  return (
    <ul className="wd-feed">
      {last && rival && (
        <li>
          <span className="wd-avatar" style={{ backgroundColor: rival.color }} aria-hidden="true">
            {rival.firstName[0]}
          </span>
          <div>
            <strong>{fullName(rival)}</strong> <span className="cr-muted cr-small">latest match</span>
            <p>
              {last.won
                ? `Lost to ${me} today. Too good. I’ll be back.`
                : `Good win over ${me} today. Closer than it looked.`}{' '}
              {last.sets.map(([a, b]) => `${b}-${a}`).join(', ')}
            </p>
          </div>
        </li>
      )}
      {posts.map((p) => {
        const a = author(p.who);
        return (
          <li key={p.id}>
            <Badge id={p.who} />
            <div>
              <strong>{a.name}</strong> <span className="cr-muted cr-small">{a.handle} · day {p.day}</span>
              <p>{fillText(p.text, career)}</p>
              <span className="cr-muted cr-small">♥ {p.likes.toLocaleString()}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Calendar(props: { career: Career }): React.ReactElement {
  const { day, energy, city, showdownDay } = props.career.world;
  const first = (weekOf(day) - 1) * 7 + 1;
  const next = currentMainMission(props.career);
  return (
    <div className="wd-cal">
      <p className="cr-strong">
        {weekday(day)}, day {day} · {CITY_NAME[city]}
      </p>
      <div className="wd-cal-grid">
        {WEEKDAYS.map((d) => (
          <span key={d} className="wd-cal-head">
            {d}
          </span>
        ))}
        {Array.from({ length: 21 }, (_, i) => first + i).map((d) => (
          <span key={d} className={`wd-cal-day ${d < day ? 'is-past' : ''} ${d === day ? 'is-today' : ''} ${isShowdownDay(d) ? 'is-show' : ''} ${ENTRY_DAYS.includes(((d - 1) % 7) + 1) ? 'is-tour' : ''}`}>
            {d}
            {isShowdownDay(d) && <small>{d === showdownDay ? 'Played' : 'Showdown'}</small>}
          </span>
        ))}
      </div>
      <ul className="wd-agenda">
        <li>
          <strong>Energy today</strong> {energy} of 100
        </li>
        {next && (
          <li>
            <strong>Next in the story</strong> {next.title}, at {PLACE_NAME[city][next.location]}. It waits for you.
          </li>
        )}
        {[0, 1, 2].map((i) => {
          const w = weekOf(day) + i;
          return (
            <li key={w}>
              <strong>{i === 0 ? 'Tournaments this week' : `Week ${w}`}</strong>
              {eventsInWeek(w)
                .map((e) => `${e.name} (${LEVELS[e.level].label}, ${CITY_NAME[e.city]})`)
                .join(' and ')}
            </li>
          );
        })}
        <li>
          <strong>Sunday Showdown</strong> Every Sunday at the stadium, for double prize money.
        </li>
      </ul>
    </div>
  );
}

function Stats(props: { career: Career }): React.ReactElement {
  const r = props.career.record;
  const facts: [string, string | number][] = [
    ['Overall', careerOverall(props.career)],
    ['Won', r.wins],
    ['Lost', r.losses],
    ['Win rate', r.matches ? `${Math.round((r.wins / r.matches) * 100)}%` : '-'],
    ['Titles', r.tournamentsWon],
    ['Best streak', r.bestStreak],
  ];
  return (
    <>
      <div className="wd-facts">
        {facts.map(([label, value]) => (
          <span key={label}>
            <strong>{value}</strong>
            {label}
          </span>
        ))}
      </div>
      {props.career.history.length > 0 && (
        <ul className="hub-history wd-gap-bottom">
          {props.career.history
            .slice(-5)
            .reverse()
            .map((h, i) => {
              const p = rosterPlayer(h.opponentId);
              return (
                <li key={`${h.date}-${i}`} className={h.won ? 'is-win' : 'is-loss'}>
                  <span className="hub-history-result">{h.won ? 'W' : 'L'}</span>
                  <span>{p ? fullName(p) : h.opponentId}</span>
                  <span className="cr-muted">{h.sets.map(([a, b]) => `${a}-${b}`).join(' ')}</span>
                </li>
              );
            })}
        </ul>
      )}
      <Rankings career={props.career} />
    </>
  );
}

export function Phone(props: { career: Career; onClose: () => void }): React.ReactElement {
  const { career, onClose } = props;
  const [app, setApp] = useState<App>('Messages');
  const unread = unreadCount(career);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, [onClose]);

  return (
    <div className="wd-phone-back" onClick={onClose}>
      <div ref={box} className="wd-phone" role="dialog" aria-modal="true" aria-label="Phone" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="wd-phone-top">
          <span>
            {weekday(career.world.day)} · Day {career.world.day}
          </span>
          <button type="button" className="cr-back" onClick={onClose} aria-label="Close phone">
            ✕
          </button>
        </div>
        <div className="wd-phone-body" key={app}>
          <h2>{app}</h2>
          {app === 'Messages' && <Messages career={career} />}
          {app === 'Rally' && <Rally career={career} />}
          {app === 'Calendar' && <Calendar career={career} />}
          {app === 'Stats' && <Stats career={career} />}
        </div>
        <nav className="wd-apps" aria-label="Apps">
          {APPS.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={app === a}
              className={app === a ? 'is-on' : ''}
              onClick={() => {
                playUiClick();
                setApp(a);
              }}
            >
              {a}
              {a === 'Messages' && unread > 0 && <span className="hub-dot">{unread}</span>}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
