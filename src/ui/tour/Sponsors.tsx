/** Sponsor contracts: what is on offer, what you have signed, and how far along you are. */

import type React from 'react';

import type { Career } from '../../career/career';
import { item } from '../../career/catalog';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { BRANDS, CONTRACTS, MAX_CONTRACTS, contractById, describeGoal } from '../../tour/sponsors';
import type { Contract } from '../../tour/sponsors';
import { contractProgress, offerState, reputation, reputationLabel, signingBonus, sponsorsOpen, weekOfDay } from '../../tour/tour';

function Offer(props: { c: Contract; career: Career }): React.ReactElement {
  const { c, career } = props;
  const sign = useCareer((s) => s.sign);
  const brand = BRANDS[c.brand];
  const state = offerState(career, c);
  const progress = contractProgress(career, c.id);
  const signed = career.tour.contracts.find((s) => s.id === c.id);
  const left = signed ? c.weeks - (weekOfDay(career.world.day) - signed.week) : c.weeks;
  const prize = c.item ? item(c.item) : undefined;
  return (
    <article className={`tr-deal is-${state}`} style={{ '--brand': brand.color } as React.CSSProperties}>
      <span className="tr-brand">
        {brand.name} <span className="cr-muted cr-small">{brand.makes}</span>
      </span>
      <h3 className="cr-card-title">{c.title}</h3>
      <p className="cr-muted cr-small">{c.blurb}</p>
      <p className="cr-strong">
        {describeGoal(c.goal)} in {c.weeks} weeks
      </p>
      <ul className="tr-terms">
        {!career.tour.fees.includes(c.id) && <li>{signingBonus(career, c)} cr to sign</li>}
        <li>{c.weekly} cr every week</li>
        <li>{c.bonus.toLocaleString()} cr bonus</li>
        {prize && <li className="cr-lime">Only here: {prize.label}</li>}
      </ul>
      {progress && (
        <div className="tr-progress">
          <span className="wd-train-track">
            <span style={{ width: `${(progress.have / progress.need) * 100}%` }} />
          </span>
          <span className="cr-small">
            {c.goal.kind === 'rank' ? 'Not there yet' : `${progress.have} of ${progress.need}`} · {left} {left === 1 ? 'week' : 'weeks'} left
          </span>
        </div>
      )}
      {state === 'open' ? (
        <button
          type="button"
          className="cr-btn cr-btn-lime cr-btn-block"
          onClick={() => {
            playUiClick();
            sign(c.id);
          }}
        >
          Sign
        </button>
      ) : (
        state !== 'signed' && (
          <span className="cr-locked-note">
            {state === 'done' && '✓ Completed'}
            {state === 'full' && `You already have ${MAX_CONTRACTS} contracts`}
            {state === 'reputation' && `Needs reputation ${c.reputation}`}
            {state === 'after' && c.after && `Finish “${contractById(c.after)?.title}” first`}
          </span>
        )
      )}
    </article>
  );
}

export function Sponsors(props: { career: Career }): React.ReactElement {
  const { career } = props;
  if (!sponsorsOpen(career)) {
    return <p className="cr-muted">No sponsors yet. They will find you in story chapter 2, in “First Offers”.</p>;
  }
  const value = reputation(career);
  const order = { signed: 0, open: 1, full: 2, reputation: 3, after: 4, done: 5 };
  const offers = [...CONTRACTS].sort((a, b) => order[offerState(career, a)] - order[offerState(career, b)]);
  return (
    <>
      <p className="cr-muted cr-gap">
        Reputation: <strong className="cr-lime">{value}</strong> of 100, {reputationLabel(value).toLowerCase()}. Hold up to{' '}
        {MAX_CONTRACTS} contracts at once. Missing a goal costs nothing, and you can sign again.
      </p>
      <div className="tr-deals">
        {offers.map((c) => (
          <Offer key={c.id} c={c} career={career} />
        ))}
      </div>
    </>
  );
}
