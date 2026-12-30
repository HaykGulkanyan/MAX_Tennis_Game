/**
 * Players: the collection. Max and 24 original players in six tiers.
 *
 * Players are unlocked through the career (wins, levels, aces, beating a
 * rival...). Locked ones show as a silhouette with what it takes and how far
 * along you are. Without a career, the three starting players are open.
 *
 * Pick a player to see them in 3D with their attributes and story, then
 * "Play as" or "Play against" them in a quick match. Below, the locker room
 * for your own Quick Match player.
 */

import { useEffect, useState } from 'react';
import type React from 'react';

import { DEFAULT_AVATAR } from '../../game/avatar';
import type { Character } from '../../game/avatar';
import { DEFAULT_ATTRIBUTES } from '../../game/rules';
import { nationality } from '../../career/catalog';
import { describe, progressToward } from '../../career/requirements';
import { useUnlocked } from '../career/useUnlocked';
import type { Progress } from '../../career/requirements';
import { ROSTER_PLAYERS, TIERS, TIER_INFO, fullName, overall, rosterPlayer } from '../../career/roster';
import type { RosterPlayer, Tier } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { useStore } from '../../state/store';
import { playUiClick } from '../../audio/sfx';
import { AvatarPreview } from '../career/AvatarPreview';
import { AttributeBars } from '../career/controls';
import { STYLE_LABELS } from '../career/labels';
import { Portrait } from '../portraits';
import { PlayerArt } from './art';
import { GUESTS, guest } from './guests';
import type { Guest } from './guests';
import { CourtLines, PageTitle } from './chrome';
import type { SiteActions } from './chrome';

const MAX_ID = 'max';
const MAX_COLOR = '#e8503a';


const nameOf = (id: string) => {
  const p = rosterPlayer(id);
  return p ? fullName(p) : id;
};

type Filter = 'all' | Tier;

function MaxDetail(props: { onPlayAs: () => void; chosen: boolean }): React.ReactElement {
  return (
    <div className="col-detail-info">
      <span className="tier-pill" style={{ color: '#d8f224' }}>
        The original
      </span>
      <h2 className="col-detail-name">Max</h2>
      <p className="st-lead">The original. Junior racket, big heart, never gives up on a ball. Always in the collection.</p>
      <AttributeBars attributes={DEFAULT_ATTRIBUTES} compact />
      <div className="st-actions">
        <button type="button" className="st-btn st-btn-lime" onClick={props.onPlayAs}>
          {props.chosen ? 'Playing as Max' : 'Play as Max'}
        </button>
      </div>
    </div>
  );
}

function GuestDetail(props: { g: Guest; onPlayAs: () => void; chosen: boolean }): React.ReactElement {
  return (
    <div className="col-detail-info">
      <span className="tier-pill" style={{ color: '#d8f224' }}>
        Guest
      </span>
      <h2 className="col-detail-name">{props.g.name}</h2>
      <p className="st-lead">{props.g.blurb} Always in the collection.</p>
      <AttributeBars attributes={DEFAULT_ATTRIBUTES} compact />
      <div className="st-actions">
        <button type="button" className="st-btn st-btn-lime" onClick={props.onPlayAs}>
          {props.chosen ? 'Playing as' : 'Play as'} {props.g.name}
        </button>
      </div>
    </div>
  );
}

function PlayerDetail(props: {
  p: RosterPlayer;
  unlocked: boolean;
  progress: Progress;
  isAs: boolean;
  isVs: boolean;
  onPlayAs: () => void;
  onPlayVs: () => void;
  onPlay: () => void;
}): React.ReactElement {
  const { p, unlocked } = props;
  const nation = nationality(p.nationality);
  const req = progressToward(p.unlock, props.progress);
  return (
    <div className="col-detail-info">
      <span className="tier-pill" style={{ color: TIER_INFO[p.tier].color }}>
        {TIER_INFO[p.tier].label}
      </span>
      <h2 className="col-detail-name">{unlocked ? fullName(p) : '???'}</h2>
      {unlocked ? (
        <>
          <p className="st-muted">
            &ldquo;{p.nickname}&rdquo; · {nation.flag} {nation.name} · Age {p.age} · {STYLE_LABELS[p.style]} · OVR{' '}
            {overall(p.attributes)}
          </p>
          <p className="st-lead col-bio">{p.bio}</p>
          <p className="col-quote">&ldquo;{p.quote}&rdquo;</p>
          <div className="col-traits">
            <div>
              <span className="cr-label">Strengths</span>
              <ul>
                {p.strengths.map((s) => (
                  <li key={s}>+ {s}</li>
                ))}
              </ul>
            </div>
            <div>
              <span className="cr-label">Weaknesses</span>
              <ul>
                {p.weaknesses.map((s) => (
                  <li key={s}>− {s}</li>
                ))}
              </ul>
            </div>
          </div>
          <AttributeBars attributes={p.attributes} compact />
          <div className="st-actions">
            <button type="button" className={`st-btn ${props.isAs ? 'st-btn-lime' : 'st-btn-outline-blue'}`} onClick={props.onPlayAs}>
              {props.isAs ? '✓ Playing as' : 'Play as'} {p.firstName}
            </button>
            <button type="button" className={`st-btn ${props.isVs ? 'st-btn-lime' : 'st-btn-outline-blue'}`} onClick={props.onPlayVs}>
              {props.isVs ? '✓ Opponent' : 'Play against'} {p.firstName}
            </button>
            <button type="button" className="st-btn st-btn-lime" onClick={props.onPlay}>
              Play now
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="st-lead">A {TIER_INFO[p.tier].label.toLowerCase()} player you have not met yet.</p>
          <div className="col-lock">
            <span className="col-lock-icon" aria-hidden="true">
              🔒
            </span>
            <div>
              <span className="st-strong st-block">{describe(p.unlock, nameOf)}</span>
              <span className="col-progress" role="progressbar" aria-valuemin={0} aria-valuemax={req.need} aria-valuenow={req.have}>
                <span style={{ width: `${(req.have / req.need) * 100}%` }} />
              </span>
              <span className="st-muted st-small">
                {req.have} / {req.need}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function PlayersPage(props: { actions: SiteActions; initial: string | null }): React.ReactElement {
  const { actions } = props;
  const profile = useStore((s) => s.profile);
  const setAvatar = useStore((s) => s.setAvatar);
  const setProfile = useStore((s) => s.setProfile);
  const quickAs = useStore((s) => s.quickAs);
  const quickVs = useStore((s) => s.quickVs);
  const setQuickAs = useStore((s) => s.setQuickAs);
  const setQuickVs = useStore((s) => s.setQuickVs);
  const hasCareer = useCareer((s) => s.career !== null);
  const markSeen = useCareer((s) => s.markCollectionSeen);
  const { unlocked, progress, fresh } = useUnlocked();
  const [filter, setFilter] = useState<Filter>('all');
  const [viewing, setViewing] = useState<string>(() =>
    props.initial && (props.initial === MAX_ID || guest(props.initial) || rosterPlayer(props.initial)) ? props.initial : MAX_ID,
  );

  // "New" badges are shown for this visit, then cleared.
  useEffect(() => () => markSeen(), [markSeen]);

  const shown = rosterPlayer(viewing);
  const isMax = viewing === MAX_ID;
  const shownGuest = guest(viewing);
  const open = isMax || shownGuest !== undefined || unlocked.has(viewing);
  const list = ROSTER_PLAYERS.filter((p) => filter === 'all' || p.tier === filter);
  const unlockedCount = ROSTER_PLAYERS.filter((p) => unlocked.has(p.id)).length;

  const pick = (id: string) => {
    playUiClick();
    setViewing(id);
  };
  const playAs = (id: string | null) => {
    playUiClick();
    setQuickAs(id);
  };

  const playAsCharacter = (character: Character) => {
    playUiClick();
    setQuickAs(null);
    setAvatar({ character });
  };

  return (
    <>
      <section className="st-band st-select col-band" aria-labelledby="players-title">
        <CourtLines variant="left" />
        <div className="st-wrap">
          <div className="col-head">
            <div>
              <p className="st-kicker">
                Player collection · {unlockedCount + 1 + GUESTS.length} / {ROSTER_PLAYERS.length + 1 + GUESTS.length} unlocked
              </p>
              <PageTitle id="players-title" className="col-title">
                Players
              </PageTitle>
            </div>
            <div className="col-filters" role="group" aria-label="Tier">
              {(['all', ...TIERS] as Filter[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={filter === t ? 'cr-chip is-on' : 'cr-chip'}
                  aria-pressed={filter === t}
                  onClick={() => setFilter(t)}
                >
                  {t === 'all' ? 'All' : TIER_INFO[t].label}
                </button>
              ))}
            </div>
          </div>
          {!hasCareer && (
            <p className="st-muted col-hint">
              Start a career to unlock the other 21 players: each one has their own challenge.
            </p>
          )}

          <div className="col-layout">
            <div className="col-detail">
              {open ? (
                <AvatarPreview
                  key={viewing}
                  color={shown?.color ?? MAX_COLOR}
                  avatar={shown?.avatar ?? { ...DEFAULT_AVATAR, character: shownGuest?.id ?? 'max' }}
                  className="col-preview"
                />
              ) : (
                <div className="col-preview col-preview-locked">
                  <Portrait color={shown!.color} avatar={shown!.avatar} framing="full" silhouette alt="Locked player" />
                </div>
              )}
              {isMax ? (
                <MaxDetail onPlayAs={() => playAsCharacter('max')} chosen={quickAs === null && profile.avatar.character === 'max'} />
              ) : shownGuest ? (
                <GuestDetail
                  g={shownGuest}
                  onPlayAs={() => playAsCharacter(shownGuest.id)}
                  chosen={quickAs === null && profile.avatar.character === shownGuest.id}
                />
              ) : (
                <PlayerDetail
                  p={shown!}
                  unlocked={open}
                  progress={progress}
                  isAs={quickAs === viewing}
                  isVs={quickVs === viewing}
                  onPlayAs={() => playAs(quickAs === viewing ? null : viewing)}
                  onPlayVs={() => {
                    playUiClick();
                    setQuickVs(quickVs === viewing ? null : viewing);
                  }}
                  onPlay={() => {
                    if (quickAs !== viewing) setQuickVs(viewing);
                    actions.onPlayAi();
                  }}
                />
              )}
            </div>

            <ul className="col-grid" aria-label="Players">
              {filter === 'all' && (
                <li>
                  <button
                    type="button"
                    className="col-card"
                    aria-pressed={isMax}
                    aria-label="Max"
                    onClick={() => pick(MAX_ID)}
                  >
                    <Portrait color={MAX_COLOR} avatar={DEFAULT_AVATAR} />
                    <span className="col-card-name">Max</span>
                  </button>
                </li>
              )}
              {filter === 'all' &&
                GUESTS.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      className="col-card"
                      aria-pressed={viewing === g.id}
                      aria-label={g.name}
                      onClick={() => pick(g.id)}
                    >
                      <PlayerArt id={g.id} framing="bust" />
                      <span className="col-card-name">{g.name}</span>
                      {quickAs === null && profile.avatar.character === g.id && <span className="col-badge">You</span>}
                    </button>
                  </li>
                ))}
              {list.map((p) => {
                const isOpen = unlocked.has(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={`col-card ${isOpen ? '' : 'is-locked'}`}
                      style={{ '--tier': TIER_INFO[p.tier].color } as React.CSSProperties}
                      aria-pressed={p.id === viewing}
                      aria-label={isOpen ? fullName(p) : `Locked ${TIER_INFO[p.tier].label} player`}
                      onClick={() => pick(p.id)}
                    >
                      <Portrait color={p.color} avatar={p.avatar} silhouette={!isOpen} />
                      <span className="col-card-name">{isOpen ? p.firstName : '???'}</span>
                      {fresh.has(p.id) && <span className="col-new">New</span>}
                      {quickAs === p.id && <span className="col-badge">You</span>}
                      {quickVs === p.id && <span className="col-badge col-badge-vs">VS</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      <section className="st-wrap st-section st-section-last st-locker" aria-labelledby="locker-title">
        <div className="st-locker-copy">
          <p className="st-kicker">Locker room</p>
          <h2 id="locker-title" className="st-display st-h2">
            Your Quick Match player
          </h2>
          <p className="st-lead">
            Build your own player for quick matches and online play: hair, face, body, kit, racket. Your look is saved
            in this browser, and your opponent sees it online. Your career player is made separately, in New career.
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
          <div className={`st-custom-row ${profile.avatar.character === 'custom' && quickAs === null ? 'is-on' : ''}`}>
            <span className="st-custom-dot" style={{ backgroundColor: profile.color }} aria-hidden="true" />
            <span>
              <span className="st-strong st-block">Your own player</span>
              <span className="st-muted st-small">
                {profile.avatar.character === 'custom' && quickAs === null
                  ? 'You are playing as your own player.'
                  : 'Design every detail in the locker room.'}
              </span>
            </span>
          </div>
          <div className="st-actions">
            <button
              type="button"
              className="st-btn st-btn-lime"
              onClick={() => {
                setQuickAs(null);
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
