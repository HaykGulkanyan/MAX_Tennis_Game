/**
 * How to play: the controls, the scoring, the umpire, and a few questions.
 */

import type React from 'react';

import { useStore } from '../../state/store';
import { PageTitle } from './chrome';
import type { SiteActions } from './chrome';
import { rosterEntry } from './roster';

const CONTROLS: [string, string][] = [
  ['W A S D', 'Move your player'],
  ['Mouse', 'Aim the marker on the court'],
  ['Left click', 'Hit the ball (or serve)'],
  ['Hold right', 'Hold right click to charge power'],
  ['Shift', 'Hold for a slice (on a serve: slice serve)'],
  ['Space', 'Hold for a lob'],
  ['Q', 'Hold for a drop shot'],
  ['E', 'Hold for a flat drive (on a serve: big flat serve)'],
  ['C', 'Switch camera view'],
  ['V', "Umpire's calls on or off"],
];

const LADDER: [string, string][] = [
  ['0', 'Love'],
  ['15', '1 point'],
  ['30', '2 points'],
  ['40', '3 points'],
];

export function GuidePage(props: { actions: SiteActions }): React.ReactElement {
  const name = useStore((s) => s.profile.name.trim()) || 'Max';
  return (
    <>
      <section className="st-band" aria-labelledby="guide-title">
        <div className="st-wrap st-band-row">
          <div className="st-band-copy">
            <p className="st-kicker">The basics in 2 minutes</p>
            <PageTitle id="guide-title">How to play</PageTitle>
            <p className="st-lead">
              Move with the keyboard, aim and hit with the mouse. Where you point the marker is where the ball goes,
              so aiming matters as much as timing.
            </p>
          </div>
          <img src={rosterEntry('headband')?.image} alt="" className="st-band-player" />
        </div>
      </section>

      <div className="st-wrap st-page-body">
        <section className="st-controls-row" aria-labelledby="controls-title">
          <div className="st-controls">
            <h2 id="controls-title" className="st-display st-h2 st-h2-gap">
              Controls
            </h2>
            <ul className="st-keys">
              {CONTROLS.map(([key, what]) => (
                <li key={key}>
                  <kbd>{key}</kbd>
                  <span>{what}</span>
                </li>
              ))}
            </ul>
          </div>
          <aside className="st-tip">
            <p className="st-tip-kicker">Pro tip</p>
            <p className="st-display st-tip-title">Click when the ball is about a racket's length away.</p>
            <p>
              A perfectly timed click hits harder and lands closer to your marker. Late, stretched or on-the-run
              shots wander, and can go out. Miss the click and an auto-swing still gets it back, but safely and
              softly.
            </p>
          </aside>
        </section>

        <section aria-labelledby="scoring-title">
          <h2 id="scoring-title" className="st-display st-h2">
            Scoring
          </h2>
          <p className="st-lead st-muted st-below-h2">
            Real tennis rules. Serve from behind the baseline into the box diagonally opposite, switching sides each
            point. Miss it and you get a second serve; miss that too and it is a double fault. A serve that clips the
            net and lands in is a let, and is played again. One player serves a whole game, then the serve switches.
            Win a set by reaching the set's games with a two-game lead; at games-all a tie-break (first to 7, two
            clear) decides it. Pick the match length on the Play page.
          </p>
          <ol className="st-ladder" aria-label="Points in a game">
            {LADDER.map(([pts, label]) => (
              <li key={pts}>
                <span className="st-ladder-pts">{pts}</span>
                <span className="st-muted">{label}</span>
              </li>
            ))}
            <li className="is-game">
              <span className="st-ladder-pts">Game</span>
              <span>Win the next point</span>
            </li>
          </ol>
          <div className="st-grid-3">
            <div className="st-card st-card-orange">
              <p className="st-rule st-orange">Deuce</p>
              <p className="st-soft">40 all. Nobody can win the game from here with one point.</p>
            </div>
            <div className="st-card st-card-blue">
              <p className="st-rule st-blue">Advantage</p>
              <p className="st-soft">Win the point after deuce to get the advantage. Win the next one too and the game is yours.</p>
            </div>
            <div className="st-card st-card-green">
              <p className="st-rule st-green">Back to deuce</p>
              <p className="st-soft">Lose the point while you have the advantage and it is deuce again, as many times as it takes.</p>
            </div>
          </div>
        </section>

        <section className="st-umpire" aria-labelledby="umpire-title">
          <div>
            <h2 id="umpire-title" className="st-display st-h2">
              Hear the umpire
            </h2>
            <p className="st-soft">
              Every point is called the way it is at a Grand Slam, server&apos;s score first, in the best voice your
              device has. Press <kbd className="st-kbd-inline">V</kbd> to mute it.
            </p>
          </div>
          <ul className="st-calls">
            <li>&ldquo;Fifteen, love.&rdquo;</li>
            <li>&ldquo;Thirty all.&rdquo;</li>
            <li className="st-orange">&ldquo;Deuce!&rdquo;</li>
            <li className="st-blue">&ldquo;Advantage, {name}!&rdquo;</li>
            <li>&ldquo;Game, {name}. {name} leads, two games to one.&rdquo;</li>
            <li className="is-final">&ldquo;Game, set and match, {name}!&rdquo;</li>
          </ul>
        </section>

        <section aria-labelledby="faq-title">
          <h2 id="faq-title" className="st-display st-h2 st-h2-gap">
            Questions
          </h2>
          <div className="st-faq">
            <details open>
              <summary>Can I play on a phone or tablet?</summary>
              <p>Not yet. The game needs a keyboard to move and a mouse to aim and hit.</p>
            </details>
            <details>
              <summary>Do I need an account to play online?</summary>
              <p>No. Open a room and share the link. The two browsers connect directly, with no game server in between.</p>
            </details>
            <details>
              <summary>Someone tried to join and the room was full. Why?</summary>
              <p>
                A room takes two players. It leaves the lobby the moment someone joins, so a second person who clicked
                at the same time is told it is full.
              </p>
            </details>
          </div>
        </section>

        <div className="st-cta">
          <p className="st-display st-cta-title">Ready for your first match?</p>
          <button type="button" className="st-btn st-btn-lime st-btn-lg" onClick={() => props.actions.go('play')}>
            Play now
          </button>
        </div>
      </div>
    </>
  );
}
