/**
 * Story mode: the road through the current chapter, side stories, the people
 * in your life (and how they feel about you), and a gallery of scenes seen.
 *
 * A chapter opens with a title card; finishing the last chapter shows the
 * "story complete" card, after which the career simply carries on.
 */

import { useState } from 'react';
import type React from 'react';

import type { Career } from '../../career/career';
import { item } from '../../career/catalog';
import { TIER_INFO, fullName, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { VENUE_INFO } from '../../game/venues';
import { BOND_MAX, STORY_CHARACTERS, bondLabel } from '../../story/characters';
import { CHAPTERS, MISSIONS, STORY_COMPLETE, chapterInfo, mainMissions } from '../../story/missions';
import { storyScene } from '../../story/scenes';
import { bondOf, describeObjective, isStoryComplete, missionStatus, objectivesOf } from '../../story/story';
import type { MissionStatus } from '../../story/story';
import type { Location, Mission } from '../../story/types';
import { Portrait } from '../portraits';

const LOCATION_LABEL: Record<Location, string> = {
  home: 'Home',
  academy: 'Solano Academy',
  center: 'Tennis Center',
  store: 'Ortiz Sports',
  stadium: 'Stadium',
  training: 'Training courts',
};

const STATUS_LABEL: Record<MissionStatus, string> = {
  locked: 'Locked',
  available: 'Ready',
  active: 'In progress',
  done: 'Complete',
  failed: 'Retry',
};

const TABS = ['road', 'people', 'scenes'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = { road: 'The road', people: 'People', scenes: 'Scenes' };

function Rewards(props: { m: Mission }) {
  const { reward } = props.m;
  const items = (reward.items ?? []).map((i) => (typeof i === 'string' ? i : i.id));
  return (
    <span className="sy-rewards">
      <span>+{reward.xp} XP</span>
      {reward.money > 0 && <span>+{reward.money.toLocaleString()} cr</span>}
      {props.m.tournament && <span>🏆 Title</span>}
      {items.length > 0 && <span>🎁 {items.length === 1 ? item(items[0])?.label : `${items.length} items`}</span>}
    </span>
  );
}

export function MissionCard(props: {
  m: Mission;
  career: Career;
  big?: boolean;
  onPlay: (id: string) => void;
}): React.ReactElement {
  const { m, career } = props;
  const status = missionStatus(career, m);
  const playable = status === 'available' || status === 'active' || status === 'failed';
  const round = career.story.active?.missionId === m.id ? career.story.active.round : 0;
  const nextRound = m.rounds?.[round];
  const opponents = [...new Set((m.rounds ?? []).map((r) => r.opponent))];

  return (
    <article className={`sy-mission is-${status} ${props.big ? 'is-big' : ''} ${m.kind === 'side' ? 'is-side' : ''}`}>
      <div className="sy-mission-head">
        <span className="sy-mission-kind">
          {m.tournament ? 'Tournament' : m.scene ? 'Story' : m.objectives?.some((o) => o.kind !== 'win') ? 'Challenge' : 'Match'}
          {' · '}
          {LOCATION_LABEL[m.location]}
          {nextRound && ` · ${VENUE_INFO[nextRound.venue].name}`}
        </span>
        <span className={`sy-status is-${status}`}>{STATUS_LABEL[status]}</span>
      </div>
      <h3 className="sy-mission-title">{m.title}</h3>
      <p className="cr-muted cr-small">{m.blurb}</p>

      {props.big && opponents.length > 0 && (
        <div className="sy-opponents">
          {(m.rounds ?? []).map((r, i) => {
            const p = rosterPlayer(r.opponent);
            if (!p) return null;
            return (
              <div key={`${r.opponent}-${i}`} className={`sy-opponent ${i < round ? 'is-past' : ''} ${i === round ? 'is-next' : ''}`}>
                <Portrait color={p.color} avatar={p.avatar} alt={fullName(p)} className="sy-opp-img" />
                <span className="sy-opp-text">
                  {r.label && <span className="sy-opp-round">{r.label}</span>}
                  <span className="cr-strong">{fullName(p)}</span>
                  <span className="cr-muted cr-small" style={{ color: TIER_INFO[p.tier].color }}>
                    {TIER_INFO[p.tier].label} · {r.format === 'short3' ? 'Best of 3 sets' : 'One set'}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {props.big && m.rounds && (
        <ul className="sy-objectives">
          {objectivesOf(m).map((o) => (
            <li key={describeObjective(o)}>{m.tournament ? 'Win every round' : describeObjective(o)}</li>
          ))}
        </ul>
      )}

      <div className="sy-mission-foot">
        <Rewards m={m} />
        {playable && (
          <button
            type="button"
            className={`cr-btn ${status === 'failed' ? 'cr-btn-ghost' : 'cr-btn-lime'}`}
            onClick={() => props.onPlay(m.id)}
          >
            {status === 'active' && nextRound ? `Continue: ${nextRound.label || 'match'}` : status === 'failed' ? 'Try again' : m.scene ? 'Watch' : 'Play'}
          </button>
        )}
      </div>
    </article>
  );
}

function Road(props: { career: Career; onPlay: (id: string) => void }) {
  const { career } = props;
  const chapter = Math.min(career.story.chapter, 6);
  const info = chapterInfo(chapter);
  const main = mainMissions(chapter);
  const sides = MISSIONS.filter((m) => m.kind === 'side').filter((m) => {
    const s = missionStatus(career, m);
    return s === 'available' || s === 'active' || s === 'failed';
  });
  const [openPast, setOpenPast] = useState(false);
  const pastFailed = MISSIONS.filter((m) => m.kind === 'main' && m.chapter < chapter && missionStatus(career, m) === 'failed');
  const complete = isStoryComplete(career);

  return (
    <div className="sy-road">
      {complete ? (
        <section className="sy-complete">
          <h2>Story complete</h2>
          <p className="cr-muted">
            From nobody to the Crown. Your career goes on: free matches from the career hub, side stories you missed, and
            any mission you want to win this time.
          </p>
        </section>
      ) : (
        <section>
          <header className="sy-chapter-head">
            <span className="sy-kicker">Chapter {chapter}</span>
            <h2>{info?.title}</h2>
            <p className="cr-muted">{info?.tagline}</p>
          </header>
          <ol className="sy-steps">
            {main.map((m) => {
              const status = missionStatus(career, m);
              const isNext = status === 'available' || status === 'active';
              return (
                <li key={m.id} className={`sy-step is-${status}`}>
                  <span className="sy-dot" aria-hidden="true">
                    {status === 'done' ? '✓' : status === 'failed' ? '↺' : isNext ? '●' : ''}
                  </span>
                  {isNext ? (
                    <MissionCard m={m} career={career} big onPlay={props.onPlay} />
                  ) : (
                    <MissionCard m={m} career={career} onPlay={props.onPlay} />
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {sides.length > 0 && (
        <section>
          <h3 className="cr-label cr-gap-top">Side stories</h3>
          <div className="sy-side-grid">
            {sides.map((m) => (
              <MissionCard key={m.id} m={m} career={career} onPlay={props.onPlay} />
            ))}
          </div>
        </section>
      )}

      {pastFailed.length > 0 && (
        <section>
          <button type="button" className="sy-past-toggle" onClick={() => setOpenPast((v) => !v)}>
            {openPast ? '▾' : '▸'} Unfinished business from earlier chapters ({pastFailed.length})
          </button>
          {openPast && (
            <div className="sy-side-grid">
              {pastFailed.map((m) => (
                <MissionCard key={m.id} m={m} career={career} onPlay={props.onPlay} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function People(props: { career: Career }) {
  const { career } = props;
  const known = STORY_CHARACTERS.filter((c) => c.introChapter <= career.story.chapter);
  return (
    <div className="sy-people">
      {known.map((c) => {
        const bond = bondOf(career, c.id);
        return (
          <article key={c.id} className="sy-person">
            <Portrait color={c.color} avatar={c.avatar} alt={c.name} className="sy-person-img" />
            <div>
              <h3 className="sy-person-name">{c.name}</h3>
              <span className="sy-person-role">{c.role}</span>
              <p className="cr-muted cr-small">{c.blurb}</p>
              <div className="sy-bond" aria-label={`${c.bondKind === 'respect' ? 'Respect' : 'Bond'} ${bond} of ${BOND_MAX}`}>
                <span className="sy-bond-label">
                  {c.bondKind === 'respect' ? 'Respect' : 'Bond'}: {bondLabel(c, bond)}
                </span>
                <span className="sy-pips">
                  {Array.from({ length: BOND_MAX }, (_, i) => (
                    <span key={i} className={i < bond ? `sy-pip is-on is-${c.bondKind}` : 'sy-pip'} />
                  ))}
                </span>
              </div>
            </div>
          </article>
        );
      })}
      <p className="cr-muted cr-small sy-people-note">
        Bonds change with what you say in scenes and how you play. They open side stories and change how the story ends.
      </p>
    </div>
  );
}

function Scenes(props: { career: Career; onReplay: (sceneId: string) => void }) {
  const seen = props.career.story.seenScenes;
  const byChapter = CHAPTERS.map((ch) => ({
    ch,
    scenes: MISSIONS.filter((m) => m.chapter === ch.n)
      .flatMap((m) => [m.scene, m.intro, ...(m.rounds ?? []).map((r) => r.scene), m.outro?.success, m.outro?.failure])
      .filter((id): id is string => !!id && seen.includes(id)),
  })).filter((g) => g.scenes.length);
  if (!byChapter.length) return <p className="cr-muted">Scenes you watch are kept here to replay.</p>;
  return (
    <div className="sy-gallery">
      {byChapter.map(({ ch, scenes }) => (
        <section key={ch.n}>
          <h3 className="cr-label">
            Chapter {ch.n} · {ch.title}
          </h3>
          <div className="sy-gallery-row">
            {[...new Set(scenes)].map((id) => (
              <button key={id} type="button" className="sy-scene-chip" onClick={() => props.onReplay(id)}>
                ▶ {storyScene(id)?.title ?? id}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ChapterCard(props: { career: Career; onContinue: () => void }) {
  const n = props.career.story.chapter;
  const info = chapterInfo(n);
  const done = n >= STORY_COMPLETE;
  return (
    <div className="sy-card" role="dialog" aria-label={done ? 'Story complete' : `Chapter ${n}`} onClick={props.onContinue}>
      <div className={`sy-card-inner venue-${info?.venue ?? 'sydney'}`}>
        {done ? (
          <>
            <span className="sy-card-kicker">The end of the beginning</span>
            <h1 className="sy-card-title">Story complete</h1>
            <p className="sy-card-tag">From nobody to number one. Your career goes on.</p>
          </>
        ) : (
          <>
            <span className="sy-card-kicker">Chapter {n}</span>
            <h1 className="sy-card-title">{info?.title}</h1>
            <p className="sy-card-tag">{info?.tagline}</p>
          </>
        )}
        <span className="sy-card-hint">Click to continue</span>
      </div>
    </div>
  );
}

export function StoryScreen(props: {
  onPlay: (missionId: string) => void;
  onReplay: (sceneId: string) => void;
  onBack: () => void;
}): React.ReactElement | null {
  const career = useCareer((s) => s.career);
  const seeChapter = useCareer((s) => s.seeChapter);
  const [tab, setTab] = useState<Tab>('road');
  if (!career) return null;
  const mainDone = MISSIONS.filter((m) => m.kind === 'main' && career.story.completedMissions.includes(m.id)).length;
  const mainTotal = MISSIONS.filter((m) => m.kind === 'main').length;
  const showCard = career.story.chapterSeen < career.story.chapter;

  return (
    <div className="sy-screen">
      <header className="sy-top">
        <button type="button" className="cr-back" onClick={props.onBack}>
          ← Career hub
        </button>
        <div>
          <span className="sy-kicker">Story mode</span>
          <h1 className="sy-title">The Road to Legend</h1>
        </div>
        <div className="sy-progress" aria-label={`${mainDone} of ${mainTotal} story missions`}>
          <span className="sy-progress-num">
            {mainDone}/{mainTotal}
          </span>
          <span className="sy-progress-track">
            <span className="sy-progress-fill" style={{ width: `${(mainDone / mainTotal) * 100}%` }} />
          </span>
        </div>
      </header>
      <nav className="hub-tabs sy-tabs" role="tablist" aria-label="Story">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? 'hub-tab is-on' : 'hub-tab'}
            onClick={() => {
              playUiClick();
              setTab(t);
            }}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </nav>
      <main className="sy-body">
        {tab === 'road' && <Road career={career} onPlay={props.onPlay} />}
        {tab === 'people' && <People career={career} />}
        {tab === 'scenes' && <Scenes career={career} onReplay={props.onReplay} />}
      </main>
      {showCard && (
        <ChapterCard
          career={career}
          onContinue={() => {
            playUiClick();
            seeChapter();
          }}
        />
      )}
    </div>
  );
}
