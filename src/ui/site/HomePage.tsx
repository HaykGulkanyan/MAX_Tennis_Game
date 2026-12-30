/**
 * Home: the headline and the quickest way into a match, then a taste of
 * every other page (the players, the three ways to play, the venues).
 */

import type React from 'react';

import { VENUES, VENUE_INFO } from '../../game/venues';
import { useStore } from '../../state/store';
import { CourtLines, PageTitle } from './chrome';
import type { SiteActions } from './chrome';
import { SURFACE_COLOR, VENUE_IMAGE } from './roster';
import { PlayerArt } from './art';
import { ROSTER_PLAYERS, TIER_INFO, fullName } from '../../career/roster';
import { displayName, xpToNext } from '../../career/career';
import { useCareer } from '../../career/useCareer';
import { ResumeMatch } from '../ResumeMatch';
import { Portrait } from '../portraits';
import { useUnlocked } from '../career/useUnlocked';

const MODES = [
  { num: '01', title: 'vs Computer', text: 'Easy, Medium or Hard. Real sets, tie-breaks and serves.', tone: 'lime' },
  { num: '02', title: 'Play a friend', text: 'Open a room and send the link, or join one from the lobby.', tone: 'blue' },
  { num: '03', title: 'Practice', text: 'No score, no pressure. Groove your aim and your timing.', tone: 'orange' },
] as const;

const TICKER = [
  'Real tennis scoring',
  'Chair umpire on every point',
  '3 venues',
  'Career mode',
  '24 players to unlock',
  'Play friends online',
  'No account needed',
];

/** The main menu: the five ways in, with your career at the top when you have one. */
function MainMenu(props: { actions: SiteActions }): React.ReactElement {
  const { actions } = props;
  const career = useCareer((s) => s.career);
  const loadStatus = useCareer((s) => s.loadStatus);
  return (
    <nav className="mm" aria-label="Main menu">
      {career ? (
        <button type="button" className="mm-continue" onClick={actions.onContinueCareer}>
          <Portrait color={career.color} avatar={career.avatar} className="mm-continue-face" />
          <span className="mm-continue-text">
            <span className="mm-kicker">Continue career</span>
            <span className="mm-continue-name">{displayName(career)}</span>
            <span className="mm-continue-meta">
              Level {career.level} · {career.record.wins}–{career.record.losses} · {career.xp}/{xpToNext(career.level)} XP
            </span>
          </span>
          <span className="mm-arrow" aria-hidden="true">
            →
          </span>
        </button>
      ) : null}
      {loadStatus === 'corrupt' && (
        <p className="cr-warning" role="alert">
          Your saved career could not be read, and neither could its backup. You can start a new one.
        </p>
      )}
      <ResumeMatch kind="ai" onResume={actions.onResumeMatch} />
      <ResumeMatch kind="career" onResume={actions.onResumeMatch} />
      <div className="mm-grid">
        <button type="button" className={`mm-item ${career ? '' : 'mm-item-lime'}`} onClick={actions.onNewCareer}>
          <span className="mm-label">New career</span>
          <span className="mm-sub">Build your player and turn pro</span>
        </button>
        <button type="button" className="mm-item" onClick={actions.onPlayAi}>
          <span className="mm-label">Quick match</span>
          <span className="mm-sub">vs the computer, any court</span>
        </button>
        <button type="button" className="mm-item" onClick={() => actions.go('players')}>
          <span className="mm-label">Player collection</span>
          <span className="mm-sub">24 players to unlock</span>
        </button>
        <button type="button" className="mm-item" onClick={() => actions.go('play')}>
          <span className="mm-label">Play a friend</span>
          <span className="mm-sub">Online rooms</span>
        </button>
        <button type="button" className="mm-item" onClick={() => actions.go('settings')}>
          <span className="mm-label">Settings</span>
          <span className="mm-sub">Sound, camera, match length</span>
        </button>
      </div>
    </nav>
  );
}

export function HomePage(props: { actions: SiteActions; onPickPlayer: (id: string) => void }): React.ReactElement {
  const { actions } = props;
  const name = useStore((s) => s.profile.name.trim());
  const { unlocked } = useUnlocked();
  const kicker = 'New · Career mode and 24 players to unlock';

  return (
    <>
      <section className="st-band st-hero" aria-labelledby="home-title">
        <CourtLines />
        <div className="st-wrap st-hero-row">
          <div className="st-hero-copy">
            <p className="st-tag">{kicker}</p>
            <PageTitle id="home-title" className="st-hero-title">
              MAX Tennis
              <br />
              <span className="st-lime">The road to legend</span>
            </PageTitle>
            <p className="st-lead">
              Build a player, climb from the amateur circuit to the top of the tour, and unlock 24 rivals on the way.
              Real scoring, a chair umpire on every point. No account, no download.
            </p>
            <MainMenu actions={actions} />
          </div>
          <div className="st-hero-art">
            <span className="st-floor" aria-hidden="true" />
            <PlayerArt id="nia-okafor" className="st-hero-side st-hero-left" />
            <PlayerArt id="leo-brandt" className="st-hero-side st-hero-right" />
            <PlayerArt id="max" className="st-hero-main" alt="Max, standing on court in his kit, with two other players behind him" />
            {/* The in-game scoreboard, mid-game, so the scoring reads at a glance. */}
            <div className="st-scorebug" aria-hidden="true">
              <span className="st-scorebug-serve">●</span>
              <span>{(name || 'You').toUpperCase()}</span>
              <span className="st-scorebug-pts">40</span>
              <span />
              <span>COMPUTER</span>
              <span className="st-scorebug-pts">AD</span>
            </div>
          </div>
        </div>
      </section>

      <div className="st-ticker" aria-hidden="true">
        <div>{TICKER.concat(TICKER).join('  ●  ')}</div>
      </div>

      <section className="st-wrap st-section" aria-labelledby="roster-title">
        <div className="st-section-head">
          <div>
            <p className="st-kicker">The collection</p>
            <h2 id="roster-title" className="st-display st-h2">
              Unlock the tour
            </h2>
          </div>
          <button type="button" className="st-textlink st-more" onClick={() => actions.go('players')}>
            See the whole collection →
          </button>
        </div>
        <ul className="st-roster-strip">
          {ROSTER_PLAYERS.filter((p) => p.tier !== 'legend').map((p, i) => {
            const open = unlocked.has(p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className="st-roster-card"
                  aria-label={open ? fullName(p) : `Locked ${TIER_INFO[p.tier].label} player`}
                  onClick={() => props.onPickPlayer(p.id)}
                >
                  <span className="st-roster-num" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <Portrait color={p.color} avatar={p.avatar} framing="full" silhouette={!open} />
                  <span className="st-roster-name">{open ? p.firstName : '???'}</span>
                  <span className="st-soon" style={{ color: TIER_INFO[p.tier].color }}>
                    {TIER_INFO[p.tier].label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="st-wrap st-section" aria-labelledby="modes-title">
        <h2 id="modes-title" className="st-display st-h2 st-h2-gap">
          Three ways to play
        </h2>
        <div className="st-grid-3">
          {MODES.map((m) => (
            <button key={m.num} type="button" className={`st-card st-card-${m.tone} st-mode`} onClick={() => actions.go('play')}>
              <span className="st-num">{m.num}</span>
              <span className="st-card-title">{m.title}</span>
              <span className="st-muted">{m.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="st-wrap st-section" aria-labelledby="courts-title">
        <div className="st-section-head">
          <h2 id="courts-title" className="st-display st-h2">
            Pick your court
          </h2>
          <button type="button" className="st-textlink st-more" onClick={() => actions.go('venues')}>
            See the venues →
          </button>
        </div>
        <div className="st-grid-3">
          {VENUES.map((v) => (
            <button key={v} type="button" className="st-court-card" onClick={() => actions.go('venues')}>
              <img src={VENUE_IMAGE[v]} alt="" loading="lazy" />
              <span className="st-court-label">
                <span className="st-court-surface" style={{ color: SURFACE_COLOR[v] }}>
                  {VENUE_INFO[v].surface.replace(' court', '')}
                </span>
                <span className="st-court-name">{VENUE_INFO[v].name}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="st-wrap st-section st-section-last" aria-labelledby="serve-title">
        <div className="st-serve">
          <CourtLines variant="flat" />
          <div className="st-serve-copy">
            <h2 id="serve-title" className="st-display st-serve-title">
              Your serve.
            </h2>
            <p className="st-lead st-serve-lead">Pick a player, pick a court and play your first match in under a minute.</p>
            <div>
              <button type="button" className="st-btn st-btn-lime st-btn-lg" onClick={() => actions.go('play')}>
                Play now
              </button>
            </div>
          </div>
          <div className="st-serve-art" aria-hidden="true">
            <PlayerArt id="kai-moana" className="st-serve-a" />
            <PlayerArt id="zara-quinn" className="st-serve-b" />
          </div>
        </div>
      </section>
    </>
  );
}
