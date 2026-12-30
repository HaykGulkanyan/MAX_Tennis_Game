/**
 * Every 2D screen in the game: the menus, the lobby, the in-match HUD and the
 * end cards.
 *
 * These are presentational. They read from the store and call the callbacks the
 * host passes in; none of them start a match, open a peer connection or touch
 * the simulation themselves. That keeps the wiring in one place (App) and lets
 * these render in isolation.
 *
 * The one rule that is easy to break and expensive to debug: the HUD sits on
 * top of the WebGL canvas, so its root must not accept pointer events. Aiming
 * is done by moving the mouse over the canvas, and a full-screen overlay that
 * eats those events makes the game look broken rather than merely ugly. Every
 * interactive control inside the HUD opts back in explicitly.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CameraMode, PlayerProfile, PlayerSide } from '../game/types';
import { CAMERA_MODES, CAMERA_MODE_LABELS } from '../game/types';
import { SHIRT_COLORS } from '../game/constants';
import { gameScore, pointLabel } from '../game/tennisScore';
import { SHOT_SPECS, SURFACE_INFO, VENUE_SURFACE } from '../game/rules';
import type { SideStats } from '../game/types';
import { LineCheckPanel } from './LineCheckPanel';
import { useStore } from '../state/store';
import { inviteUrlFor } from '../net/peer';
import './ui.css';

/** A player's name with a sensible stand-in before they have entered one. */
function displayName(profile: PlayerProfile, side: PlayerSide): string {
  const trimmed = profile.name.trim();
  if (trimmed.length > 0) return trimmed;
  return side === 0 ? 'Player 1' : 'Player 2';
}

/**
 * Where an invite link points.
 *
 * This deliberately defers to the network layer rather than formatting the URL
 * here: the joiner parses the query with `roomCodeFromUrl`, so the two have to
 * agree on the parameter name exactly. Duplicating the format in the UI is how
 * you end up shipping invite links that silently never join.
 */
const inviteUrl = inviteUrlFor;

// --- Shared pieces ------------------------------------------------------

export function ScreenShell(props: {
  children: React.ReactNode;
  wide?: boolean;
}): React.ReactElement {
  return (
    <div className="screen">
      <div className={props.wide === true ? 'panel panel-wide' : 'panel'}>
        {props.children}
      </div>
    </div>
  );
}

function PlayerChip(props: {
  profile: PlayerProfile;
  side: PlayerSide;
  /** Marks this as the local player, so a lobby of two reads unambiguously. */
  you?: boolean;
}): React.ReactElement {
  return (
    <div className="chip">
      <span
        className="chip-dot"
        style={{ backgroundColor: props.profile.color }}
        aria-hidden="true"
      />
      <span className="chip-name">
        {displayName(props.profile, props.side)}
      </span>
      {props.you === true ? <span className="chip-you">you</span> : null}
    </div>
  );
}

// --- Profile ------------------------------------------------------------

export function ProfileScreen(props: {
  /** Set when arriving via an invite link; shows "joining <code>". */
  joiningCode: string | null;
  onConfirm: () => void;
  onBack: () => void;
  onCustomize: () => void;
}): React.ReactElement {
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const connection = useStore((s) => s.connection);
  /*
   * Joining leaves this screen up until the host starts the match, so without
   * feedback the button looks dead and people click it again. Lock it while
   * the connection is being made or is waiting on the host.
   */
  const joining =
    props.joiningCode !== null &&
    (connection === 'connecting' || connection === 'connected');
  const ready = profile.name.trim().length > 0 && !joining;
  const joinError = useStore((s) => s.joinError);

  const submit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (ready) props.onConfirm();
    },
    [ready, props],
  );

  return (
    <ScreenShell>
      <header className="brand brand-compact">
        <h1 className="brand-title">Who are you?</h1>
        {props.joiningCode !== null ? (
          <p className="brand-sub">
            Joining room <strong className="mono">{props.joiningCode}</strong>
          </p>
        ) : (
          <p className="brand-sub">Pick a name and a shirt.</p>
        )}
      </header>

      <form className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Your name</span>
          <input
            className="input"
            type="text"
            value={profile.name}
            maxLength={16}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. Max"
            onChange={(event) => setProfile({ name: event.target.value })}
          />
        </label>

        <fieldset className="field">
          <legend className="field-label">Shirt colour</legend>
          <div className="swatches">
            {SHIRT_COLORS.map((color) => {
              const selected = profile.color === color;
              return (
                <button
                  key={color}
                  type="button"
                  className={selected ? 'swatch swatch-on' : 'swatch'}
                  style={{ backgroundColor: color }}
                  aria-label={`Shirt colour ${color}`}
                  aria-pressed={selected}
                  onClick={() => setProfile({ color })}
                />
              );
            })}
          </div>
        </fieldset>

        <button type="button" className="btn btn-secondary" onClick={props.onCustomize}>
          Customize your look
        </button>

        {props.joiningCode !== null && connection === 'error' && joinError ? (
          <p className="form-error" role="alert">
            {joinError}
          </p>
        ) : null}

        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={props.onBack}>
            Back
          </button>
          <button type="submit" className="btn btn-primary" disabled={!ready}>
            {props.joiningCode === null
              ? 'Continue'
              : connection === 'connecting'
                ? 'Connecting...'
                : connection === 'connected'
                  ? 'Waiting for host...'
                  : 'Join match'}
          </button>
        </div>
      </form>
    </ScreenShell>
  );
}

// --- Lobby --------------------------------------------------------------

export function LobbyScreen(props: {
  onStart: () => void;
  onCancel: () => void;
}): React.ReactElement {
  const roomCode = useStore((s) => s.roomCode);
  const connection = useStore((s) => s.connection);
  const profiles = useStore((s) => s.profiles);
  const side = useStore((s) => s.side);
  const roomPublic = useStore((s) => s.roomPublic);
  const setRoomPublic = useStore((s) => s.setRoomPublic);

  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  const url = useMemo(
    () => (roomCode === null ? '' : inviteUrl(roomCode)),
    [roomCode],
  );

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const copy = useCallback(() => {
    if (url === '') return;
    const done = (): void => {
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    };
    // Clipboard access can be refused (insecure origin, denied permission), so
    // fall back to selecting the text and letting the player copy it manually.
    void navigator.clipboard
      ?.writeText(url)
      .then(done)
      .catch(() => {
        const input = document.getElementById('invite-url');
        if (input instanceof HTMLInputElement) input.select();
      });
  }, [url]);

  const opponentReady = connection === 'connected';
  const status =
    connection === 'connected'
      ? 'Your friend is here. Start when you are ready.'
      : connection === 'error'
        ? 'Something went wrong setting up the room.'
        : connection === 'closed'
          ? 'The room closed.'
          : 'Waiting for your friend to join...';

  return (
    <ScreenShell>
      <header className="brand brand-compact">
        <h1 className="brand-title">Your room</h1>
        <p className="brand-sub">Send the link, then start the match.</p>
      </header>

      <div className="code-block">
        <span className="code-label">Room code</span>
        <span className="code-value mono">{roomCode ?? '......'}</span>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="invite-url">
          Invite link
        </label>
        <div className="copy-row">
          <input
            id="invite-url"
            className="input mono"
            type="text"
            readOnly
            value={url}
            onFocus={(event) => event.target.select()}
          />
          <button
            type="button"
            className="btn btn-secondary btn-copy"
            onClick={copy}
            disabled={url === ''}
          >
            {copied ? 'Copied!' : 'Copy link'}
          </button>
        </div>
        <p className="status" role="status">
          {!opponentReady ? <span className="spinner" aria-hidden="true" /> : null}
          {status}
        </p>
      </div>

      <label className="toggle">
        <input
          type="checkbox"
          checked={roomPublic}
          onChange={(event) => setRoomPublic(event.target.checked)}
        />
        <span>
          Show in online rooms
          <span className="toggle-note">
            {roomPublic
              ? 'Anyone online can see and join this room.'
              : 'Hidden: only people with the link can join.'}
          </span>
        </span>
      </label>

      <div className="lobby-players">
        <PlayerChip profile={profiles[0]} side={0} you={side === 0} />
        <span className="vs">vs</span>
        {opponentReady ? (
          <PlayerChip profile={profiles[1]} side={1} you={side === 1} />
        ) : (
          <div className="chip chip-empty">
            <span className="chip-name">Empty seat</span>
          </div>
        )}
      </div>

      <div className="row">
        <button type="button" className="btn btn-ghost" onClick={props.onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={props.onStart}
          disabled={!opponentReady}
        >
          Start match
        </button>
      </div>
    </ScreenShell>
  );
}

// --- HUD ----------------------------------------------------------------

/** A small tennis ball beside whoever is serving the current game. */
function ServeMarker({ show }: { show: boolean }): React.ReactElement {
  return (
    <span
      className={show ? 'serve-marker is-serving' : 'serve-marker'}
      title={show ? 'Serving' : undefined}
      aria-hidden="true"
    />
  );
}

export function Hud(props: {
  /** Open the pause menu. */
  onPause?: () => void;
  /** Ask for the bird's-eye check of the last ball; matches against the computer only. */
  onCheck?: () => void;
  onSkipCheck?: () => void;
  /** Reads this player's shot charge, 0..1. Omitted for a spectator. */
  getCharge?: () => number;
}): React.ReactElement {
  const profiles = useStore((s) => s.profiles);
  const scores = useStore((s) => s.scores);
  const games = useStore((s) => s.games);
  const phase = useStore((s) => s.phase);
  const server = useStore((s) => s.server);
  const callout = useStore((s) => s.callout);
  const side = useStore((s) => s.side);
  const mode = useStore((s) => s.mode);
  const connection = useStore((s) => s.connection);
  const latencyMs = useStore((s) => s.latencyMs);
  const detail = useStore((s) => s.detail);
  const shot = useStore((s) => s.shot);
  // Both players know the venue from the vote, so this is right from the
  // first frame, before the first snapshot has been mirrored.
  const venue = useStore((s) => s.venue);
  const tiebreak = detail.tiebreak;
  const setsFor = (who: PlayerSide) => detail.setScores.map((score) => score[who]);

  const networked = mode === 'host' || mode === 'guest' || mode === 'spectator';
  // The store mirrors phase but not the server, so the side that is behind on
  // the clock is not knowable here; "your serve" keys off the local side only
  // while serving, which is the moment the hint is actually useful.
  const serving = phase === 'serving';
  const waiting = connection === 'waiting-for-rejoin';

  return (
    <div className={detail.review ? 'hud is-review' : 'hud'} aria-live="polite">
      <div
        className="scoreboard"
        aria-label={`Sets ${detail.sets[0]} to ${detail.sets[1]}; games ${games[0]} to ${games[1]}; points ${pointLabel(scores, 0, tiebreak)} to ${pointLabel(scores, 1, tiebreak)}`}
      >
        <div className="score-side">
          <span
            className="score-dot"
            style={{ backgroundColor: profiles[0].color }}
            aria-hidden="true"
          />
          <span className="score-name">{displayName(profiles[0], 0)}</span>
          <ServeMarker show={server === 0} />
          {setsFor(0).map((g, i) => (
            <span key={i} className="score-set" title={`Set ${i + 1}`}>{g}</span>
          ))}
          <span className="score-games" title="Games">{games[0]}</span>
          <span className="score-value">{pointLabel(scores, 0, tiebreak)}</span>
        </div>
        <span className="score-sep" aria-hidden="true">
          {tiebreak ? (
            <span className="score-deuce">TIE-BREAK</span>
          ) : gameScore(scores).kind === 'deuce' ? (
            <span className="score-deuce">DEUCE</span>
          ) : (
            ':'
          )}
        </span>
        <div className="score-side score-side-right">
          <span className="score-value">{pointLabel(scores, 1, tiebreak)}</span>
          <span className="score-games" title="Games">{games[1]}</span>
          {setsFor(1).map((g, i) => (
            <span key={i} className="score-set" title={`Set ${i + 1}`}>{g}</span>
          ))}
          <ServeMarker show={server === 1} />
          <span className="score-name">{displayName(profiles[1], 1)}</span>
          <span
            className="score-dot"
            style={{ backgroundColor: profiles[1].color }}
            aria-hidden="true"
          />
        </div>
      </div>

      {detail.pressure && mode !== 'practice' ? (
        <div
          key={`${detail.pressure.kind}${detail.pressure.side}`}
          className={`pressure ${detail.pressure.kind === 'match' ? 'is-match' : ''} ${detail.pressure.side === side ? '' : 'is-theirs'}`}
        >
          {{ match: 'Match point', set: 'Set point', break: 'Break point' }[detail.pressure.kind]}
        </div>
      ) : null}

      {serving ? (
        <p className="serve-hint">
          {server === side
            ? detail.serveNumber === 2
              ? 'Second serve: play it safe'
              : 'Your serve, click to hit'
            : `${displayName(profiles[server], server)} to serve${detail.serveNumber === 2 ? ' (second serve)' : ''}`}
        </p>
      ) : null}

      {mode !== 'spectator' ? (
        <div className="shot-panel" aria-live="off">
          <div className="shot-row">
            <span className="shot-label">Shot</span>
            <span className="shot-current">
              {serving && server === side
                ? shot === 'flat'
                  ? 'Flat serve'
                  : shot === 'slice'
                    ? 'Slice serve'
                    : 'Kick serve'
                : SHOT_SPECS[shot].label}
            </span>
          </div>
          <div className="shot-keys">
            <span className={shot === 'slice' ? 'is-on' : ''}><kbd>Shift</kbd> slice</span>
            <span className={shot === 'lob' ? 'is-on' : ''}><kbd>Space</kbd> lob</span>
            <span className={shot === 'drop' ? 'is-on' : ''}><kbd>Q</kbd> drop</span>
            <span className={shot === 'flat' ? 'is-on' : ''}><kbd>E</kbd> flat</span>
          </div>
          <div className="stamina-row" title="Stamina">
            <span className="shot-label">Stamina</span>
            <span className="stamina-bar">
              <span
                className={`stamina-fill ${detail.stamina[side] < 0.35 ? 'is-low' : ''}`}
                style={{ width: `${Math.round(detail.stamina[side] * 100)}%` }}
              />
            </span>
          </div>
          <div className="surface-tag">{SURFACE_INFO[VENUE_SURFACE[venue]].label} court</div>
        </div>
      ) : null}

      <CameraSwitcher />

      {props.onPause && !detail.review && (
        <button type="button" className="hud-pause" onMouseDown={(e) => e.stopPropagation()} onClick={props.onPause}>
          Pause <kbd>Esc</kbd>
        </button>
      )}
      {detail.review && detail.call ? (
        <LineCheckPanel call={detail.call} onSkip={props.onSkipCheck} />
      ) : detail.call && props.onCheck ? (
        <button type="button" className="lc-ask" onMouseDown={(e) => e.stopPropagation()} onClick={props.onCheck}>
          Line check <kbd>B</kbd>
        </button>
      ) : null}

      {props.getCharge && mode !== 'spectator' ? (
        <PowerMeter getCharge={props.getCharge} />
      ) : null}

      {networked ? (
        <div className="net-indicator">
          <span
            className={
              connection === 'connected'
                ? 'net-dot net-dot-ok'
                : 'net-dot net-dot-bad'
            }
            aria-hidden="true"
          />
          <span>{Math.round(latencyMs)} ms</span>
        </div>
      ) : null}

      {callout !== null && callout !== '' ? (
        <div className="callout" key={callout}>
          {callout}
        </div>
      ) : null}

      {waiting ? (
        <div className="hud-blocker">
          <div className="panel panel-tight">
            <span className="spinner spinner-lg" aria-hidden="true" />
            <p className="waiting-text">
              Opponent disconnected, waiting for them to rejoin...
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// --- Match over ---------------------------------------------------------

export function MatchOverScreen(props: {
  onRematch: () => void;
  onExit: () => void;
  /** Career matches: one way on, to the rewards, instead of rematch and exit. */
  career?: boolean;
}): React.ReactElement {
  const winner = useStore((s) => s.winner);
  const profiles = useStore((s) => s.profiles);
  const games = useStore((s) => s.games);
  const side = useStore((s) => s.side);
  const detail = useStore((s) => s.detail);
  // Show finished sets when there are any (every format ends on a set now);
  // fall back to the games score for a match that ended some other way.
  const sets = detail.setScores.length > 0 ? detail.setScores : [games];

  const youWon = winner !== null && winner === side;
  const heading =
    winner === null
      ? 'Match over'
      : youWon
        ? 'You win!'
        : `${displayName(profiles[winner], winner)} wins`;

  // The buttons appear after the winner's shot, so focus follows them then.
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = window.setTimeout(() => next.current?.focus(), 3200);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <>
    {winner !== null && (
      <div className="mo-banner" aria-hidden="true">
        <p className="mo-banner-main">{displayName(profiles[winner], winner)}</p>
        <p className="mo-banner-sub">Game, set and match · {sets.map((s) => `${s[winner]}-${s[winner === 0 ? 1 : 0]}`).join('  ')}</p>
      </div>
    )}
    <div className="mo-wait">
    <ScreenShell>
      <header className="brand brand-compact">
        <h1 className="brand-title">{heading}</h1>
      </header>

      <div className="final-score">
        <div className="final-side">
          <span
            className="score-dot"
            style={{ backgroundColor: profiles[0].color }}
            aria-hidden="true"
          />
          <span className="final-name">{displayName(profiles[0], 0)}</span>
          {sets.map((set, i) => (
            <span key={i} className="final-value">{set[0]}</span>
          ))}
        </div>
        <div className="final-side">
          <span
            className="score-dot"
            style={{ backgroundColor: profiles[1].color }}
            aria-hidden="true"
          />
          <span className="final-name">{displayName(profiles[1], 1)}</span>
          {sets.map((set, i) => (
            <span key={i} className="final-value">{set[1]}</span>
          ))}
        </div>
      </div>

      <MatchStats stats={detail.stats} names={[displayName(profiles[0], 0), displayName(profiles[1], 1)]} />

      <div className="row">
        {props.career ? (
          <button type="button" className="btn btn-primary" onClick={props.onRematch} ref={next}>
            See rewards
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" onClick={props.onExit}>
              Exit to menu
            </button>
            <button type="button" className="btn btn-primary" onClick={props.onRematch} ref={next}>
              Rematch
            </button>
          </>
        )}
      </div>
    </ScreenShell>
    </div>
    </>
  );
}

/** The end-of-match numbers, side by side, the better figure highlighted. */
function MatchStats(props: { stats: [SideStats, SideStats]; names: [string, string] }): React.ReactElement {
  const [a, b] = props.stats;
  const pct = (s: SideStats) => (s.firstServes > 0 ? Math.round((100 * s.firstServesIn) / s.firstServes) : 0);
  const rows: { label: string; values: [number, number]; suffix?: string; lowerIsBetter?: boolean }[] = [
    { label: 'Points won', values: [a.pointsWon, b.pointsWon] },
    { label: 'Aces', values: [a.aces, b.aces] },
    { label: 'Double faults', values: [a.doubleFaults, b.doubleFaults], lowerIsBetter: true },
    { label: '1st serve in', values: [pct(a), pct(b)], suffix: '%' },
    { label: 'Winners', values: [a.winners, b.winners] },
    { label: 'Errors', values: [a.errors, b.errors], lowerIsBetter: true },
    { label: 'Perfect shots', values: [a.perfectShots, b.perfectShots] },
  ];
  return (
    <table className="match-stats" aria-label="Match statistics">
      <thead>
        <tr>
          <th scope="col">{props.names[0]}</th>
          <th scope="col" />
          <th scope="col">{props.names[1]}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const [x, y] = row.values;
          const better = x === y ? -1 : (row.lowerIsBetter ? x < y : x > y) ? 0 : 1;
          return (
            <tr key={row.label}>
              <td className={better === 0 ? 'is-better' : ''}>{x}{row.suffix ?? ''}</td>
              <th scope="row">{row.label}</th>
              <td className={better === 1 ? 'is-better' : ''}>{y}{row.suffix ?? ''}</td>
            </tr>
          );
        })}
        <tr>
          <td colSpan={3} className="st-muted">Longest rally: {Math.max(a.longestRally, b.longestRally)} shots</td>
        </tr>
      </tbody>
    </table>
  );
}

// --- Unsupported --------------------------------------------------------

export function UnsupportedScreen(): React.ReactElement {
  return (
    <ScreenShell>
      <header className="brand brand-compact">
        <h1 className="brand-title">MAX Tennis</h1>
        <p className="brand-sub">Nice to see you; this one needs a desktop.</p>
      </header>
      <p className="body-text">
        The game is played with <strong>WASD</strong> to move and the mouse to
        aim, so it needs a computer with a keyboard and a mouse or trackpad.
      </p>
      <p className="body-text">
        Open this link again on a laptop or desktop and you are good to go.
      </p>
    </ScreenShell>
  );
}


/**
 * Camera picker, shown during a match.
 *
 * Needs `pointer-events: auto` because the HUD root disables them so the
 * mouse can reach the court for aiming.
 */
/**
 * Shot power bar. Charge changes every frame while right mouse is held, so this
 * runs its own animation loop and writes straight to the DOM; routing it
 * through React state would re-render the whole HUD sixty times a second.
 */
function PowerMeter(props: { getCharge: () => number }): React.ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const { getCharge } = props;

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const charge = Math.max(0, Math.min(1, getCharge()));
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${charge})`;
      if (rootRef.current) {
        rootRef.current.classList.toggle('is-charging', charge > 0);
        rootRef.current.classList.toggle('is-full', charge >= 0.999);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [getCharge]);

  return (
    <div className="power-meter" ref={rootRef} aria-hidden="true">
      <span className="power-label">Power</span>
      <div className="power-track">
        <div className="power-fill" ref={fillRef} />
      </div>
      <span className="power-hint">hold right click</span>
    </div>
  );
}

function CameraSwitcher(): React.ReactElement {
  const cameraMode = useStore((s) => s.cameraMode);
  const setCameraMode = useStore((s) => s.setCameraMode);

  return (
    <div className="camera-switcher" role="radiogroup" aria-label="Camera view">
      {CAMERA_MODES.map((mode: CameraMode) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={cameraMode === mode}
          className={cameraMode === mode ? 'cam-btn is-active' : 'cam-btn'}
          onClick={() => setCameraMode(mode)}
        >
          {CAMERA_MODE_LABELS[mode]}
        </button>
      ))}
      <span className="cam-hint">press C</span>
      <UmpireToggle />
    </div>
  );
}

/** Turns the chair umpire's score calls on or off. Sits with the view controls. */
function UmpireToggle(): React.ReactElement {
  const umpireVoice = useStore((s) => s.umpireVoice);
  const setUmpireVoice = useStore((s) => s.setUmpireVoice);
  return (
    <>
      <span className="cam-divider" aria-hidden="true" />
      <button
        type="button"
        aria-pressed={umpireVoice}
        className={umpireVoice ? 'cam-btn is-active' : 'cam-btn'}
        onClick={() => setUmpireVoice(!umpireVoice)}
        title="Umpire calls the score (V)"
      >
        Umpire {umpireVoice ? 'on' : 'off'}
      </button>
    </>
  );
}
