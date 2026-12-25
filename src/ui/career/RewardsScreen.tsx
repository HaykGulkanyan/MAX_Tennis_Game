/**
 * After a career match: the result, the XP bar filling (level by level, if a
 * match gives more than one), prize money, then each unlock revealed in turn:
 * players step out of their silhouette, items and achievements flip in.
 */

import { useEffect, useState } from 'react';
import type React from 'react';

import { ACHIEVEMENTS, xpToNext } from '../../career/career';
import type { Unlock } from '../../career/career';
import { item } from '../../career/catalog';
import { TIER_INFO, fullName, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import type { MissionSummary } from '../../story/story';
import { BRANDS } from '../../tour/sponsors';
import { playCrowdCheer, playUiClick } from '../../audio/sfx';
import { Portrait } from '../portraits';

/** Seconds the XP bar takes per level segment. */
const SEGMENT_MS = 900;

function UnlockCard(props: { unlock: Unlock }): React.ReactElement | null {
  const { unlock } = props;
  // Each card arrives dark and steps into the light a moment later.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setRevealed(true), 650);
    return () => window.clearTimeout(t);
  }, []);
  if (unlock.kind === 'player') {
    const p = rosterPlayer(unlock.id);
    if (!p) return null;
    return (
      <article className={`rw-unlock rw-player ${revealed ? 'is-revealed' : ''}`}>
        <span className="rw-unlock-kicker">New player unlocked</span>
        <Portrait color={p.color} avatar={p.avatar} framing="full" silhouette={!revealed} className="rw-unlock-img" alt={fullName(p)} />
        <span className="tier-pill" style={{ color: TIER_INFO[p.tier].color }}>
          {TIER_INFO[p.tier].label}
        </span>
        <span className="rw-unlock-name">{revealed ? fullName(p) : '???'}</span>
      </article>
    );
  }
  if (unlock.kind === 'item') {
    const it = item(unlock.id);
    if (!it) return null;
    return (
      <article className={`rw-unlock rw-flip ${revealed ? 'is-revealed' : ''}`}>
        <span className="rw-unlock-kicker">{it.kind === 'racket' ? 'New racket' : 'New outfit'}</span>
        <span className="rw-unlock-icon" aria-hidden="true">{it.kind === 'racket' ? '🎾' : '👕'}</span>
        <span className="rw-unlock-name">{it.label}</span>
        <span className="cr-muted cr-small">In your locker</span>
      </article>
    );
  }
  const a = ACHIEVEMENTS.find((x) => x.id === unlock.id);
  if (!a) return null;
  return (
    <article className={`rw-unlock rw-flip ${revealed ? 'is-revealed' : ''}`}>
      <span className="rw-unlock-kicker">Achievement</span>
      <span className="rw-unlock-icon" aria-hidden="true">🏆</span>
      <span className="rw-unlock-name">{a.label}</span>
      <span className="cr-muted cr-small">{a.blurb}</span>
    </article>
  );
}

function MissionPanel(props: { summary: MissionSummary }): React.ReactElement | null {
  const m = props.summary;
  // A mission that was only a scene: its title and XP are already on the card.
  if (m.stage === 'success' && m.objectives.length === 0 && !m.titleWon && !m.chapterComplete) return null;
  return (
    <div className={`rw-mission is-${m.stage}`}>
      {m.stage === 'advance' && <p className="rw-mission-head">Through to the {m.nextLabel?.toLowerCase() || 'next round'}!</p>}
      {m.stage === 'success' && m.objectives.length > 0 && <p className="rw-mission-head">Mission complete · {m.title}</p>}
      {m.tour && m.stage === 'failure' && <p className="rw-mission-head">Your {m.title} is over</p>}
      {m.stage === 'failure' && !m.tour && <p className="rw-mission-head">Mission not completed · {m.title}</p>}
      {m.titleWon && <p className="rw-title-won">🏆 {m.titleWon} champion</p>}
      {m.stage !== 'advance' && m.objectives.length > 0 && (
        <ul className="rw-objectives">
          {m.objectives.map((o) => (
            <li key={o.label} className={o.met ? 'is-met' : 'is-missed'}>
              {o.met ? '✓' : '✗'} {o.label}
            </li>
          ))}
        </ul>
      )}
      {m.xp > 0 && m.objectives.length > 0 && (
        <p className="cr-muted cr-small">
          Mission reward: +{m.xp} XP{m.money > 0 ? ` · +${m.money.toLocaleString()} cr` : ''} (included in the total)
        </p>
      )}
      {m.tour && (
        <p className="cr-muted cr-small">
          +{m.tour.points} ranking points · +{m.money.toLocaleString()} cr prize money
          {m.tour.champion && ` · ${m.tour.champion} went on to win it`}
        </p>
      )}
      {m.stage === 'failure' && !m.tour && (
        <p className="cr-muted cr-small">The story goes on. You can try this mission again from the story screen.</p>
      )}
      {m.chapterComplete && <p className="rw-chapter">Chapter {m.chapterComplete} complete</p>}
    </div>
  );
}

export function RewardsScreen(props: { onContinue: () => void; onCollection: () => void }): React.ReactElement | null {
  const rewards = useCareer((s) => s.lastRewards);
  const result = useCareer((s) => s.lastResult);
  const mission = useCareer((s) => s.lastMission);
  const deals = useCareer((s) => s.lastDeals);
  /** Which XP segment is animating: one per level the match passed through. */
  const [segment, setSegment] = useState(0);
  const [revealed, setRevealed] = useState(0);

  const segments = rewards ? rewards.levelsGained + 1 : 1;
  const barDone = segment >= segments;

  // The XP bar: each segment fills from its start to its end (a CSS
  // animation, restarted per segment by its key), then the next one.
  useEffect(() => {
    if (!rewards || barDone) return;
    const t = window.setTimeout(() => setSegment((s) => s + 1), SEGMENT_MS + 200);
    return () => window.clearTimeout(t);
  }, [rewards, segment, barDone]);

  // Then the unlocks, one at a time.
  useEffect(() => {
    if (!rewards || !barDone || revealed >= rewards.unlocks.length) return;
    const t = window.setTimeout(() => {
      setRevealed((r) => r + 1);
      playCrowdCheer(0.8);
    }, revealed === 0 ? 500 : 1100);
    return () => window.clearTimeout(t);
  }, [rewards, barDone, revealed]);

  if (!rewards || (!result && !mission)) return null;

  // Bar state for the current segment.
  const shown = Math.min(segment, segments - 1);
  const level = rewards.before.level + shown;
  const need = xpToNext(level);
  const from = shown === 0 ? rewards.before.xp : 0;
  const to = shown === segments - 1 ? rewards.after.xp : need;
  const fromPct = (from / need) * 100;
  const toPct = (to / need) * 100;
  const levelledUp = rewards.levelsGained > 0 && segment > 0;

  const opponent = result ? rosterPlayer(result.opponentId) : undefined;
  const skip = () => {
    setSegment(segments);
    setRevealed(rewards.unlocks.length);
  };
  const allShown = barDone && revealed >= rewards.unlocks.length;

  return (
    <div className="rw-screen" onClick={allShown ? undefined : skip}>
      <div className="rw-card" onClick={(e) => e.stopPropagation()}>
        {result ? (
          <>
            <p className={`rw-result ${result.won ? 'is-win' : 'is-loss'}`}>{result.won ? 'Victory' : 'Defeat'}</p>
            <p className="cr-muted">
              vs {opponent ? fullName(opponent) : 'Opponent'} · {result.sets.map(([a, b]) => `${a}-${b}`).join(', ')}
            </p>
          </>
        ) : (
          <p className="rw-result is-win">{mission?.title}</p>
        )}
        {mission && <MissionPanel summary={mission} />}
        {deals.map((d) => (
          <div key={d.id} className="rw-mission is-success">
            <p className="rw-mission-head">
              {BRANDS[d.brand].name} goal reached · {d.title}
            </p>
            <p className="cr-muted cr-small">Sponsor bonus: +{d.bonus.toLocaleString()} cr, paid on top of your prize money</p>
          </div>
        ))}
        {result && !result.won && mission?.stage !== 'success' && (
          <p className="rw-encourage">Every loss teaches something. You still earned XP from this one.</p>
        )}

        <div className="rw-xp">
          <span className="cr-xp-level">LV {level}</span>
          <span className="cr-xp-track">
            <span
              key={barDone ? 'done' : segment}
              className={`cr-xp-fill ${barDone ? '' : 'rw-filling'}`}
              style={
                {
                  width: `${toPct}%`,
                  '--from': `${fromPct}%`,
                  '--to': `${toPct}%`,
                  animationDuration: `${SEGMENT_MS}ms`,
                } as React.CSSProperties
              }
            />
          </span>
          <span className="cr-xp-num">+{rewards.xp} XP</span>
        </div>
        {levelledUp && (
          <p className="rw-levelup" role="status">
            Level up! Level {rewards.after.level} · +{rewards.devPointsGained} development points
          </p>
        )}

        {result ? (
        <dl className="rw-figures">
          <div>
            <dt>Prize money</dt>
            <dd>+{rewards.money} cr</dd>
          </div>
          <div>
            <dt>Aces</dt>
            <dd>{result.aces}</dd>
          </div>
          <div>
            <dt>Perfect shots</dt>
            <dd>{result.perfectShots}</dd>
          </div>
          <div>
            <dt>Winners</dt>
            <dd>{result.winners}</dd>
          </div>
        </dl>
        ) : (
          rewards.money > 0 && <p className="cr-muted">+{rewards.money.toLocaleString()} credits</p>
        )}

        {rewards.unlocks.length > 0 && (
          <div className="rw-unlocks">
            {rewards.unlocks.slice(0, revealed).map((u) => (
              <UnlockCard key={`${u.kind}-${u.id}`} unlock={u} />
            ))}
          </div>
        )}

        <div className="rw-actions">
          {!allShown ? (
            <button type="button" className="cr-btn cr-btn-ghost" onClick={skip}>
              Skip
            </button>
          ) : (
            <>
              {rewards.unlocks.some((u) => u.kind === 'player') && !mission && (
                <button
                  type="button"
                  className="cr-btn cr-btn-ghost"
                  onClick={() => {
                    playUiClick();
                    props.onCollection();
                  }}
                >
                  See collection
                </button>
              )}
              <button
                type="button"
                className="cr-btn cr-btn-lime"
                onClick={() => {
                  playUiClick();
                  props.onContinue();
                }}
              >
                Continue
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
