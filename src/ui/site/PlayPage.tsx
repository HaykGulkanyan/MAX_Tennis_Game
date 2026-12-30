/**
 * Play: the three ways into a match, then the live online lobby.
 *
 * Every control is the real one: the difficulty, the public/private switch
 * for your own room, the live room list and its Join buttons, and joining by
 * a code someone read out to you.
 */

import { useState } from 'react';
import type React from 'react';

import type { Difficulty } from '../../game/types';
import { FORMATS, FORMAT_IDS } from '../../game/rules';
import { useStore } from '../../state/store';
import { CourtLines, PageTitle, PlayIcon } from './chrome';
import type { SiteActions } from './chrome';
import { PlayerArt } from './art';
import { guest } from './guests';
import { fullName, rosterPlayer } from '../../career/roster';

/** Who plays whom in a quick match, as picked in the collection. */
function Lineup(props: { onChange: () => void }): React.ReactElement {
  const quickAs = useStore((s) => s.quickAs);
  const quickVs = useStore((s) => s.quickVs);
  const profile = useStore((s) => s.profile);
  const setQuickVs = useStore((s) => s.setQuickVs);
  const setQuickAs = useStore((s) => s.setQuickAs);
  const as = quickAs ? rosterPlayer(quickAs) : undefined;
  const vs = quickVs ? rosterPlayer(quickVs) : undefined;
  const character = profile.avatar.character;
  const me = as ? fullName(as) : character !== 'custom' ? (guest(character)?.name ?? 'Max') : profile.name.trim() || 'Your player';
  return (
    <div className="st-lineup">
      <p className="st-label">Line-up</p>
      <p className="st-small">
        <span className="st-strong">{me}</span>
        {as && (
          <button type="button" className="st-textlink st-x" aria-label="Play as your own player" onClick={() => setQuickAs(null)}>
            ×
          </button>
        )}{' '}
        vs <span className="st-strong">{vs ? fullName(vs) : 'Computer'}</span>
        {vs && (
          <button type="button" className="st-textlink st-x" aria-label="Play the generic computer" onClick={() => setQuickVs(null)}>
            ×
          </button>
        )}
      </p>
      <button type="button" className="st-textlink st-small" onClick={props.onChange}>
        Pick players from the collection →
      </button>
    </div>
  );
}

const DIFFICULTIES: { value: Difficulty; label: string; note: string }[] = [
  { value: 'easy', label: 'Easy', note: 'The computer is slow to react and aims down the middle.' },
  { value: 'medium', label: 'Medium', note: 'A fair rally partner who goes for the lines now and then.' },
  { value: 'hard', label: 'Hard', note: 'Quick, accurate and aims for the corners.' },
];

/** Room codes are six letters and digits; typed codes are tidied the same way the link's are. */
const CODE_LENGTH = 6;
function tidyCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function Lobby(props: { onJoin: (code: string) => void }): React.ReactElement {
  const rooms = useStore((s) => s.rooms);
  const status = useStore((s) => s.directoryStatus);
  const online = useStore((s) => s.onlineCount);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const joinByCode = (event: React.FormEvent) => {
    event.preventDefault();
    const tidy = tidyCode(code);
    if (tidy.length !== CODE_LENGTH) {
      setCodeError(`A room code has ${CODE_LENGTH} letters and numbers.`);
      return;
    }
    setCodeError(null);
    props.onJoin(tidy);
  };

  return (
    <section className="st-section-tight" aria-labelledby="lobby-title">
      <div className="st-section-head">
        <div>
          <h2 id="lobby-title" className="st-display st-h2">
            Online lobby
          </h2>
          <p className="st-muted">Rooms waiting for an opponent. A room leaves the list as soon as someone joins.</p>
        </div>
        <p className="st-online" role="status">
          <span className={`st-online-dot ${status === 'online' ? 'is-on' : ''}`} aria-hidden="true" />
          {status === 'online'
            ? `${online} ${online === 1 ? 'player' : 'players'} online`
            : status === 'connecting'
              ? 'Connecting…'
              : 'Room list offline'}
        </p>
      </div>

      {rooms.length > 0 ? (
        <ul className="st-rooms" aria-label="Open rooms">
          {rooms.map((room) => (
            <li key={room.code} className="st-room">
              <span className="st-room-dot" style={{ backgroundColor: room.color }} aria-hidden="true">
                {(room.name || '?').charAt(0).toUpperCase()}
              </span>
              <span className="st-room-text">
                <span className="st-room-name">{room.name ? `${room.name}'s room` : 'Open room'}</span>
                <span className="st-muted st-small">
                  Room <span className="st-mono">{room.code}</span> · waiting for an opponent
                </span>
              </span>
              <span className="st-pill">Court by vote</span>
              <button type="button" className="st-btn st-btn-lime" onClick={() => props.onJoin(room.code)}>
                Join
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="st-rooms-empty">
          {status === 'offline'
            ? 'The room list is unavailable right now. Invite links and room codes still work.'
            : status === 'connecting'
              ? 'Looking for open rooms…'
              : 'No open rooms right now. Open one and it shows up here for everyone.'}
        </p>
      )}

      <form className="st-code-form" onSubmit={joinByCode} noValidate>
        <label className="st-field">
          <span>Have a room code?</span>
          <input
            type="text"
            className="st-input st-mono"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. K7Q2XM"
            maxLength={12}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={codeError ? true : undefined}
            aria-describedby={codeError ? 'code-error' : undefined}
          />
        </label>
        <button type="submit" className="st-btn st-btn-outline-blue">
          Join by code
        </button>
        {codeError && (
          <p id="code-error" className="st-error" role="alert">
            {codeError}
          </p>
        )}
      </form>
    </section>
  );
}

export function PlayPage(props: { actions: SiteActions }): React.ReactElement {
  const { actions } = props;
  const difficulty = useStore((s) => s.difficulty);
  // Your own design has no picture of its own here, so Max stands in for it.
  const myCharacter = useStore((s) => (s.profile.avatar.character === 'custom' ? 'max' : s.profile.avatar.character));
  const setDifficulty = useStore((s) => s.setDifficulty);
  const roomPublic = useStore((s) => s.roomPublic);
  const setRoomPublic = useStore((s) => s.setRoomPublic);
  const note = DIFFICULTIES.find((d) => d.value === difficulty)?.note ?? '';
  const format = useStore((s) => s.format);
  const setFormat = useStore((s) => s.setFormat);
  const quickAs = useStore((s) => s.quickAs);
  const quickVs = useStore((s) => s.quickVs);

  return (
    <>
      <section className="st-band" aria-labelledby="play-title">
        <CourtLines variant="left" />
        <div className="st-wrap st-band-row">
          <div className="st-band-copy">
            <p className="st-kicker">{FORMATS[format].label}</p>
            <PageTitle id="play-title">Choose your match</PageTitle>
            <p className="st-lead">
              Real tennis rules: service boxes, faults and second serves, deuce, tie-breaks and sets. Clay, grass and
              hard courts each play differently.
            </p>
            <label className="st-field st-format-field">
              <span>Match length (vs Computer and your own rooms)</span>
              <select className="st-input" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                {FORMAT_IDS.map((id) => (
                  <option key={id} value={id}>
                    {FORMATS[id].label}: {FORMATS[id].blurb}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="st-vs" aria-hidden="true">
            <PlayerArt id={quickAs ?? myCharacter} />
            <span className="st-vs-badge">VS</span>
            <PlayerArt id={quickVs ?? 'nia-okafor'} />
          </div>
        </div>
      </section>

      <div className="st-wrap st-page-body">
        <div className="st-grid-3">
          <section className="st-card st-card-lime st-mode-card" aria-labelledby="solo-title">
            <span className="st-num">01</span>
            <h2 id="solo-title" className="st-card-title">
              vs Computer
            </h2>
            <div>
              <p id="diff-label" className="st-label">
                Difficulty
              </p>
              <div className="st-segmented" role="group" aria-labelledby="diff-label">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={difficulty === d.value}
                    onClick={() => setDifficulty(d.value)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="st-muted st-small st-note" aria-live="polite">
                {note}
              </p>
            </div>
            <Lineup onChange={() => actions.go('players')} />
            <button type="button" className="st-btn st-btn-lime st-btn-block" onClick={actions.onPlayAi}>
              <PlayIcon />
              Pick a court and play
            </button>
          </section>

          <section className="st-card st-card-blue st-mode-card" aria-labelledby="friend-title">
            <span className="st-num">02</span>
            <h2 id="friend-title" className="st-card-title">
              Play a friend
            </h2>
            <p className="st-muted">Open a room, then send the link or wait for someone in the lobby below.</p>
            <div className="st-switch-row">
              <span>
                <span id="public-label" className="st-strong">
                  Show in online rooms
                </span>
                <span className="st-muted st-small st-block">
                  {roomPublic ? 'Anyone in the lobby can join.' : 'Private: only people with your link.'}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={roomPublic}
                aria-labelledby="public-label"
                className="st-switch"
                onClick={() => setRoomPublic(!roomPublic)}
              >
                <span />
              </button>
            </div>
            <button type="button" className="st-btn st-btn-blue st-btn-block" onClick={actions.onHost}>
              Open a room
            </button>
          </section>

          <section className="st-card st-card-orange st-mode-card" aria-labelledby="practice-title">
            <span className="st-num">03</span>
            <h2 id="practice-title" className="st-card-title">
              Practice
            </h2>
            <p className="st-muted">
              An endless rally with no score. Learn the aiming marker and the power bar before your first match.
            </p>
            <button type="button" className="st-btn st-btn-outline-orange st-btn-block" onClick={actions.onPractice}>
              Start practice
            </button>
          </section>
        </div>

        <Lobby onJoin={actions.onJoinRoom} />
      </div>
    </>
  );
}
