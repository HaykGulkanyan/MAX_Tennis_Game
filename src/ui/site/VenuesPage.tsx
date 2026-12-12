/**
 * Venues: the three courts, each a full-width picture with a player in front,
 * and how the online vote picks one before every match.
 */

import type React from 'react';

import { VENUES, VENUE_INFO } from '../../game/venues';
import type { Venue } from '../../game/venues';
import { PageTitle, PlayIcon } from './chrome';
import type { SiteActions } from './chrome';
import { SURFACE_COLOR, VENUE_IMAGE, VENUE_PLAYER, rosterEntry } from './roster';

const MORE: Record<Venue, string> = {
  beach: 'Warm sand, a sea breeze and colourful beach huts. The stands sit right on the shore.',
  paris: 'A grass court in a leafy square, with the Eiffel Tower over the rooftops.',
  sydney: 'A bright blue hard court on the water, with the Opera House, the Harbour Bridge and ferries going past.',
};

const ALT: Record<Venue, string> = {
  beach: 'Clay court on a beach with palm trees, beach huts and the sea',
  paris: 'Grass court in a Paris square with a fountain and a tree-lined street',
  sydney: 'Blue hard court on the harbour front with ferries on the water',
};

export function VenuesPage(props: { actions: SiteActions }): React.ReactElement {
  const { actions } = props;
  return (
    <div className="st-wrap st-page-body st-page-top">
      <div className="st-section-head">
        <div className="st-band-copy">
          <p className="st-kicker">3 venues · 3 surfaces</p>
          <PageTitle id="venues-title">Where do you want to play?</PageTitle>
          <p className="st-lead">
            The venue sets the scenery, the court colour and the crowd. It never changes the rules or how the ball
            plays. You pick the court before every match.
          </p>
        </div>
        <button type="button" className="st-btn st-btn-lime st-btn-lg" onClick={actions.onPlayAi}>
          <PlayIcon />
          Play vs computer
        </button>
      </div>

      <div className="st-venues">
        {VENUES.map((v) => (
          <article key={v} className="st-venue" aria-labelledby={`venue-${v}`}>
            <img src={VENUE_IMAGE[v]} alt={ALT[v]} className="st-venue-img" loading="lazy" />
            <img src={rosterEntry(VENUE_PLAYER[v])?.image} alt="" className="st-venue-player" loading="lazy" />
            <div className="st-venue-panel">
              <p className="st-venue-surface" style={{ color: SURFACE_COLOR[v] }}>
                {VENUE_INFO[v].surface}
              </p>
              <h2 id={`venue-${v}`} className="st-display st-venue-name">
                {VENUE_INFO[v].name}
              </h2>
              <p className="st-soft">{MORE[v]}</p>
            </div>
          </article>
        ))}
      </div>

      <section className="st-section-tight" aria-labelledby="vote-title">
        <h2 id="vote-title" className="st-display st-h2 st-h2-gap">
          How the online vote works
        </h2>
        <ol className="st-grid-3 st-steps">
          <li className="st-card">
            <span className="st-num" aria-hidden="true">15s</span>
            <strong>Both players vote</strong>
            <span className="st-muted">Before every match and every rematch.</span>
          </li>
          <li className="st-card">
            <span className="st-num" aria-hidden="true">=</span>
            <strong>Agree? That is the court</strong>
            <span className="st-muted">If you pick different courts, a coin flip chooses one of the two.</span>
          </li>
          <li className="st-card">
            <span className="st-num" aria-hidden="true">0:00</span>
            <strong>Out of time?</strong>
            <span className="st-muted">The votes cast so far decide. Against the computer you just pick.</span>
          </li>
        </ol>
      </section>
    </div>
  );
}
