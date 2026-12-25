/** The career's working parts, shown at the places on the city map: matches, attributes, gear, achievements. */

import { useMemo, useState } from 'react';
import type React from 'react';

import { ACHIEVEMENTS, ATTRIBUTE_CAP, canUpgrade, careerOverall, suggestOpponents, upgradeCost } from '../../career/career';
import type { Career } from '../../career/career';
import { ITEMS, item, nationality } from '../../career/catalog';
import type { Item } from '../../career/catalog';
import { describe, progressToward } from '../../career/requirements';
import { TIER_INFO, fullName, overall, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { Portrait } from '../portraits';
import { AttributeBars } from './controls';
import { ATTRIBUTE_LABELS, STYLE_LABELS } from './labels';

const nameOf = (id: string) => {
  const p = rosterPlayer(id);
  return p ? fullName(p) : id;
};

const OPPONENT_LABEL = ['Warm-up', 'Even match', 'Stretch'];

export function NextMatch(props: { career: Career; onPlay: (opponentId: string) => void }): React.ReactElement {
  const picks = useMemo(() => suggestOpponents(props.career), [props.career]);
  const me = careerOverall(props.career);
  return (
    <>
      <p className="cr-muted cr-gap">
        Your overall is <strong>{me}</strong>. Stronger opponents pay more XP and prize money. Free matches are a single
        short set: first to 4 games.
      </p>
      <div className="hub-opponents">
        {picks.map((id, i) => {
          const p = rosterPlayer(id);
          if (!p) return null;
          const ovr = overall(p.attributes);
          return (
            <article key={id} className="hub-opponent">
              <span className="hub-opponent-tag">{OPPONENT_LABEL[i] ?? 'Match'}</span>
              <Portrait color={p.color} avatar={p.avatar} alt={fullName(p)} className="hub-opponent-img" />
              <div className="hub-opponent-info">
                <span className="tier-pill" style={{ color: TIER_INFO[p.tier].color }}>
                  {TIER_INFO[p.tier].label}
                </span>
                <h3 className="hub-opponent-name">{fullName(p)}</h3>
                <p className="cr-muted cr-small">
                  {nationality(p.nationality).flag} {STYLE_LABELS[p.style]} · OVR {ovr}
                </p>
                <p className="hub-quote">&ldquo;{p.quote}&rdquo;</p>
                <button
                  type="button"
                  className="cr-btn cr-btn-lime cr-btn-block"
                  onClick={() => props.onPlay(id)}
                >
                  Play {p.firstName}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {props.career.history.length > 0 && (
        <>
          <h3 className="cr-label cr-gap-top">Recent results</h3>
          <ul className="hub-history">
            {props.career.history
              .slice(-6)
              .reverse()
              .map((h, i) => (
                <li key={`${h.date}-${i}`} className={h.won ? 'is-win' : 'is-loss'}>
                  <span className="hub-history-result">{h.won ? 'W' : 'L'}</span>
                  <span>{nameOf(h.opponentId)}</span>
                  <span className="cr-muted">{h.sets.map(([a, b]) => `${a}-${b}`).join(' ')}</span>
                  <span className="cr-muted">+{h.xp} XP</span>
                </li>
              ))}
          </ul>
        </>
      )}
    </>
  );
}

export function Training(props: { career: Career }): React.ReactElement {
  const upgrade = useCareer((s) => s.upgrade);
  const { career } = props;
  const bonus = item(career.equippedRacket)?.bonus ?? {};
  return (
    <>
      <p className="cr-muted cr-gap">
        You have <strong className="cr-lime">{career.devPoints}</strong> development point
        {career.devPoints === 1 ? '' : 's'}. You earn {3} each level. Raising an attribute costs more as it gets higher:
        1 point below 60, 2 below 75, 3 below 90, then 4. The cap is {ATTRIBUTE_CAP}.
      </p>
      <AttributeBars
        attributes={career.attributes}
        bonus={bonus}
        action={(key) => {
          const value = career.attributes[key];
          const maxed = value >= ATTRIBUTE_CAP;
          return (
            <button
              type="button"
              className="cr-plus-btn"
              disabled={!canUpgrade(career, key)}
              aria-label={`Raise ${ATTRIBUTE_LABELS[key]}${maxed ? ' (maxed)' : `, costs ${upgradeCost(value)}`}`}
              onClick={() => {
                playUiClick();
                upgrade(key);
              }}
            >
              {maxed ? 'MAX' : `+1 · ${upgradeCost(value)}`}
            </button>
          );
        }}
      />
      {Object.keys(bonus).length > 0 && <p className="cr-note">Lighter segments and +/- numbers are your racket&rsquo;s bonus.</p>}
    </>
  );
}

function ItemCard(props: { it: Item; career: Career }): React.ReactElement {
  const { it, career } = props;
  const buy = useCareer((s) => s.buy);
  const equip = useCareer((s) => s.equipRacket);
  const wear = useCareer((s) => s.wearOutfit);
  const [message, setMessage] = useState<string | null>(null);
  const owned = career.ownedItems.includes(it.id);
  const equipped = it.kind === 'racket' && career.equippedRacket === it.id;
  const progress = { level: career.level, record: career.record, chapter: career.story.chapter };
  const req = it.unlock ? progressToward(it.unlock, progress) : null;
  const swatch = it.outfit?.color ?? (it.racketModel ? undefined : undefined);

  let action: React.ReactNode;
  if (owned) {
    action =
      it.kind === 'racket' ? (
        <button type="button" className="cr-btn cr-btn-ghost cr-btn-block" disabled={equipped} onClick={() => equip(it.id)}>
          {equipped ? 'Equipped' : 'Equip'}
        </button>
      ) : (
        <button type="button" className="cr-btn cr-btn-ghost cr-btn-block" onClick={() => wear(it.id)}>
          Wear
        </button>
      );
  } else if (it.price > 0) {
    action = (
      <button
        type="button"
        className="cr-btn cr-btn-lime cr-btn-block"
        disabled={career.money < it.price}
        onClick={() => {
          const r = buy(it.id);
          setMessage(r.ok ? 'Bought!' : r.reason === 'funds' ? 'Not enough credits.' : null);
        }}
      >
        Buy · {it.price.toLocaleString()} cr
      </button>
    );
  } else {
    action = (
      <span className="cr-locked-note">
        🔒 {it.unlock ? describe(it.unlock, nameOf) : (it.storyHint ?? 'Not available')}
        {req && ` (${req.have}/${req.need})`}
      </span>
    );
  }

  return (
    <article className={`hub-item ${owned ? 'is-owned' : ''} ${equipped ? 'is-equipped' : ''}`}>
      <span className="hub-item-kind">{it.kind === 'racket' ? 'Racket' : 'Outfit'}</span>
      {swatch && <span className="hub-item-swatch" style={{ backgroundColor: swatch }} aria-hidden="true" />}
      <h4 className="cr-card-title">{it.label}</h4>
      <p className="cr-muted cr-small">{it.blurb}</p>
      {it.bonus && Object.keys(it.bonus).length > 0 && (
        <p className="hub-item-bonus">
          {Object.entries(it.bonus).map(([k, v]) => (
            <span key={k} className={(v ?? 0) > 0 ? 'cr-plus' : 'cr-minus'}>
              {ATTRIBUTE_LABELS[k as keyof typeof ATTRIBUTE_LABELS]} {(v ?? 0) > 0 ? `+${v}` : v}
            </span>
          ))}
        </p>
      )}
      {action}
      {message && <span className="cr-small cr-muted" role="status">{message}</span>}
    </article>
  );
}

export function Locker(props: { career: Career; kinds: Item['kind'][] }): React.ReactElement {
  return (
    <>
      <p className="cr-muted cr-gap">
        Credits: <strong className="cr-lime">{props.career.money.toLocaleString()}</strong>. Rackets change your
        attributes while equipped. Outfits change your look.
      </p>
      {props.kinds.map((kind) => (
        <div key={kind} className="cr-gap">
          <h3 className="cr-label">{kind === 'racket' ? 'Rackets' : 'Outfits'}</h3>
          <div className="hub-items">
            {ITEMS.filter((i) => i.kind === kind).map((it) => (
              <ItemCard key={it.id} it={it} career={props.career} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export function Achievements(props: { career: Career }): React.ReactElement {
  const progress = { level: props.career.level, record: props.career.record, chapter: props.career.story.chapter };
  const r = props.career.record;
  return (
    <>
      <div className="hub-stats">
        {[
          ['Matches', r.matches],
          ['Wins', r.wins],
          ['Losses', r.losses],
          ['Best streak', r.bestStreak],
          ['Aces', r.aces],
          ['Perfect shots', r.perfectShots],
          ['Winners', r.winners],
          ['Sets won', r.setsWon],
        ].map(([label, value]) => (
          <div key={label} className="hub-stat">
            <span className="hub-stat-value">{value}</span>
            <span className="cr-muted cr-small">{label}</span>
          </div>
        ))}
      </div>
      <ul className="hub-achievements">
        {ACHIEVEMENTS.map((a) => {
          const done = props.career.achievements.includes(a.id);
          const p = progressToward(a.unlock, progress);
          return (
            <li key={a.id} className={done ? 'is-done' : ''}>
              <span className="hub-ach-icon" aria-hidden="true">
                {done ? '🏆' : '○'}
              </span>
              <span>
                <span className="cr-strong">{a.label}</span>
                <span className="cr-muted cr-small cr-block">{a.blurb}</span>
              </span>
              <span className="cr-muted cr-small">{done ? 'Done' : `${p.have}/${p.need}`}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
