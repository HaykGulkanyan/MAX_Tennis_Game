/**
 * Home: the headline and the quickest way into a match, then a taste of
 * every other page (the players, the three ways to play, the venues).
 */

import type React from 'react';

import { VENUES, VENUE_INFO } from '../../game/venues';
import { useStore } from '../../state/store';
import { CourtLines, PageTitle, PlayIcon } from './chrome';
import type { SiteActions } from './chrome';
import { ROSTER, SURFACE_COLOR, VENUE_IMAGE, isPlayable, rosterEntry } from './roster';

const MODES = [
  { num: '01', title: 'vs Computer', text: 'Easy, Medium or Hard. First to 3 games takes the match.', tone: 'lime' },
  { num: '02', title: 'Play a friend', text: 'Open a room and send the link, or join one from the lobby.', tone: 'blue' },
  { num: '03', title: 'Practice', text: 'No score, no pressure. Groove your aim and your timing.', tone: 'orange' },
] as const;

const TICKER = [
  'Real tennis scoring',
  'Chair umpire on every point',
  '3 venues',
  'Pick your player',
  'Play friends online',
  'No account needed',
];

function image(id: string): string {
  return rosterEntry(id)?.image ?? '';
}

export function HomePage(props: { actions: SiteActions; onPickPlayer: (id: string) => void }): React.ReactElement {
  const { actions } = props;
  const name = useStore((s) => s.profile.name.trim());
  const newPlayers = ROSTER.filter((p) => p.id !== 'max' && isPlayable(p.id)).length;
  const kicker = newPlayers > 0 ? `New · ${newPlayers} players join the tour` : 'New players arriving soon';

  return (
    <>
      <section className="st-band st-hero" aria-labelledby="home-title">
        <CourtLines />
        <div className="st-wrap st-hero-row">
          <div className="st-hero-copy">
            <p className="st-tag">{kicker}</p>
            <PageTitle id="home-title" className="st-hero-title">
              Aim it.
              <br />
              Charge it.
              <br />
              <span className="st-lime">Win the point.</span>
            </PageTitle>
            <p className="st-lead">
              Arcade tennis in your browser. Real scoring, a chair umpire who calls every point, and a crowd that
              roars. No account, no download.
            </p>
            <div className="st-actions">
              <button type="button" className="st-btn st-btn-lime st-btn-lg" onClick={actions.onPlayAi}>
                <PlayIcon />
                Play vs computer
              </button>
              <button type="button" className="st-btn st-btn-ghost st-btn-lg" onClick={() => actions.go('play')}>
                Play a friend
              </button>
            </div>
          </div>
          <div className="st-hero-art">
            <span className="st-floor" aria-hidden="true" />
            <img src={image('nadal')} alt="" className="st-hero-side st-hero-left" />
            <img src={image('novak')} alt="" className="st-hero-side st-hero-right" />
            <img
              src={image('federer')}
              alt="Three players standing on court: one in white in front, one in orange and one in red behind"
              className="st-hero-main"
            />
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
            <p className="st-kicker">The roster</p>
            <h2 id="roster-title" className="st-display st-h2">
              Pick your player
            </h2>
          </div>
          <button type="button" className="st-textlink st-more" onClick={() => actions.go('players')}>
            Meet all the players →
          </button>
        </div>
        <ul className="st-roster-strip">
          {ROSTER.map((p, i) => (
            <li key={p.id}>
              <button type="button" className="st-roster-card" onClick={() => props.onPickPlayer(p.id)}>
                <span className="st-roster-num" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <img src={p.image} alt="" loading="lazy" />
                <span className="st-roster-name">{p.name}</span>
                {!isPlayable(p.id) && <span className="st-soon">Soon</span>}
              </button>
            </li>
          ))}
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
            <img src={image('cap')} alt="" className="st-serve-a" />
            <img src={image('sleeveless')} alt="" className="st-serve-b" />
          </div>
        </div>
      </section>
    </>
  );
}
