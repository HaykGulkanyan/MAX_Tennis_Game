/**
 * Players: pick who you play as, fighting-game style. One player stands
 * large; the roster beside him switches who is shown. Choosing a player sets
 * your character for real (it is saved with the rest of your profile), so the
 * next match is played as him. Players the game does not have yet are shown
 * as coming soon. Below, your name and the way into the full Customize screen.
 */

import { useState } from 'react';
import type React from 'react';

import { useStore } from '../../state/store';
import { CourtLines, PageTitle } from './chrome';
import type { SiteActions } from './chrome';
import { ROSTER, isPlayable, rosterEntry } from './roster';

export function PlayersPage(props: { actions: SiteActions; initial: string | null }): React.ReactElement {
  const { actions } = props;
  const profile = useStore((s) => s.profile);
  const setAvatar = useStore((s) => s.setAvatar);
  const setProfile = useStore((s) => s.setProfile);
  const current = profile.avatar.character;

  // Whom the big picture shows: the one picked on Home, else who you play as.
  const [viewing, setViewing] = useState<string>(
    () => props.initial ?? (rosterEntry(current) ? current : 'max'),
  );

  const index = Math.max(0, ROSTER.findIndex((p) => p.id === viewing));
  const shown = ROSTER[index];
  const playable = isPlayable(shown.id);
  const chosen = current === shown.id;
  const short = shown.name.replace(/^The /, '');

  const choose = () => {
    if (isPlayable(shown.id)) setAvatar({ character: shown.id });
  };

  return (
    <>
      <section className="st-band st-select" aria-labelledby="players-title">
        <CourtLines variant="left" />
        <div className="st-wrap st-select-row">
          <div className="st-select-art">
            <span className="st-select-num" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="st-floor" aria-hidden="true" />
            <img key={shown.id} src={shown.image} alt={`${shown.name}, standing in tennis kit`} className="st-select-img" />
          </div>

          <div className="st-select-info">
            <p className="st-kicker">
              Choose your player · {String(index + 1).padStart(2, '0')} / {ROSTER.length}
            </p>
            <PageTitle id="players-title" className="st-select-name">
              {shown.name}
            </PageTitle>
            <p className="st-lead st-select-blurb" aria-live="polite">
              {shown.blurb}
            </p>

            <ul className="st-roster-grid" aria-label="Players">
              {ROSTER.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="st-thumb"
                    aria-pressed={p.id === shown.id}
                    aria-label={`${p.name}${p.id === current ? ', your player' : ''}${isPlayable(p.id) ? '' : ', coming soon'}`}
                    onClick={() => setViewing(p.id)}
                  >
                    <img src={p.image} alt="" />
                    {p.id === current && <span className="st-thumb-badge">You</span>}
                    {!isPlayable(p.id) && <span className="st-thumb-soon">Soon</span>}
                  </button>
                </li>
              ))}
            </ul>

            <div className="st-actions">
              {!playable ? (
                <button type="button" className="st-btn st-btn-lime st-btn-lg" disabled>
                  {short} is coming soon
                </button>
              ) : chosen ? (
                <button type="button" className="st-btn st-btn-lime st-btn-lg" onClick={() => actions.go('play')}>
                  Play as {short}
                </button>
              ) : (
                <button type="button" className="st-btn st-btn-lime st-btn-lg" onClick={choose}>
                  Choose {short}
                </button>
              )}
              {chosen && playable && <span className="st-chosen">Your player</span>}
            </div>
          </div>
        </div>
      </section>

      <section className="st-wrap st-section st-section-last st-locker" aria-labelledby="locker-title">
        <div className="st-locker-copy">
          <p className="st-kicker">Locker room</p>
          <h2 id="locker-title" className="st-display st-h2">
            Make it yours
          </h2>
          <p className="st-lead">
            Build your own player from scratch: hair, skin, shirt design, shoes, face, a cap or a headband, and your
            racket colour. Your look is saved in this browser, and your opponent sees it in online matches.
          </p>
        </div>
        <div className="st-card st-card-lime st-locker-card">
          <label className="st-field">
            <span>Name on the scoreboard</span>
            <input
              type="text"
              className="st-input st-input-name"
              value={profile.name}
              maxLength={16}
              placeholder="Player"
              autoComplete="nickname"
              onChange={(e) => setProfile({ name: e.target.value })}
            />
          </label>
          <div className={`st-custom-row ${current === 'custom' ? 'is-on' : ''}`}>
            <span className="st-custom-dot" style={{ backgroundColor: profile.color }} aria-hidden="true" />
            <span>
              <span className="st-strong st-block">Your own player</span>
              <span className="st-muted st-small">
                {current === 'custom' ? 'You are playing as your own player.' : 'Design every detail in the locker room.'}
              </span>
            </span>
          </div>
          <div className="st-actions">
            <button
              type="button"
              className="st-btn st-btn-lime"
              onClick={() => {
                setAvatar({ character: 'custom' });
                actions.onCustomize();
              }}
            >
              Create your own player
            </button>
            <button type="button" className="st-btn st-btn-outline-blue" onClick={actions.onCustomize}>
              Open customize
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
