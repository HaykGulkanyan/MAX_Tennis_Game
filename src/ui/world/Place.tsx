/** Inside a place on the map: a 3D view of it, whoever is around, and what you can do there. */

import { Suspense, useMemo, useState } from 'react';
import type React from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';

import type { Career } from '../../career/career';
import { fullName, rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { storyCharacter } from '../../story/characters';
import { stageOffset } from '../../story/stage';
import type { Location } from '../../story/types';
import { MATCH_ENERGY, WEEKDAYS, isShowdownDay, showdownOpen, showdownOpponent, weekday } from '../../world/world';
import { Achievements, Locker, NextMatch, Training } from '../career/panels';
import { Portrait } from '../portraits';
import { StageActor } from '../story/StageActor';
import type { Actor } from '../story/StageActor';
import { MissionCard } from '../story/StoryScreen';
import { SetPiece } from '../story/sets';
import { Sponsors } from '../tour/Sponsors';
import { TournamentHistory, Tournaments } from '../tour/Tournaments';
import { Drills } from './Drills';
import { Rankings } from './Rankings';
import { PLACE_BLURB, PLACE_NAME, missionsAt, placeSet, whoIsHere } from './places';

function View(props: { career: Career; place: Location; personId: string | null }): React.ReactElement {
  const { career, place, personId } = props;
  const set = placeSet(place, career.world.city);
  const [ox, , oz] = stageOffset(set);
  const actors = useMemo<Actor[]>(() => {
    const me: Actor = { id: 'you', color: career.color, avatar: career.avatar, x: personId ? 0.75 : 0, z: 0 };
    const c = personId ? storyCharacter(personId) : undefined;
    return c ? [{ id: c.id, color: c.color, avatar: c.avatar, x: -0.75, z: 0 }, me] : [me];
  }, [career.color, career.avatar, personId]);
  return (
    <div className="wd-view" aria-hidden="true">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ toneMapping: THREE.NoToneMapping, antialias: true }}
        camera={{ fov: 32, near: 0.05, far: 700, position: place === 'training' ? [ox + 3.4, 2.5, oz - 5] : [ox + 0.3, 1.6, oz - 5.2] }}
        onCreated={({ camera }) => camera.lookAt(ox, 1.05, oz)}
      >
        <Suspense fallback={null}>
          <SetPiece set={set} trophies={career.record.tournamentsWon} />
        </Suspense>
        <group position={[ox, 0, oz]}>
          {actors.map((a, i) => (
            <StageActor key={a.id} actor={a} lookAt={actors[1 - i] ?? null} cheer={0} talking={a.id !== 'you'} indoors={!set.startsWith('court-')} />
          ))}
        </group>
      </Canvas>
    </div>
  );
}

function Showdown(props: { career: Career; onPlay: (opponentId: string, kind: 'free' | 'showdown') => void }): React.ReactElement {
  const { career } = props;
  const { day } = career.world;
  const open = showdownOpen(career);
  const sunday = day + ((7 - (day % 7)) % 7);
  const nextSunday = isShowdownDay(day) && !open ? day + 7 : sunday;
  const id = showdownOpponent(career, nextSunday);
  const p = rosterPlayer(id);
  if (!p) return <></>;
  return (
    <article className={`wd-showdown ${open ? 'is-open' : ''}`}>
      <Portrait color={p.color} avatar={p.avatar} alt={fullName(p)} className="wd-showdown-img" />
      <div>
        <span className="cr-label">Sunday Showdown</span>
        <h3 className="hub-opponent-name">{fullName(p)}</h3>
        <p className="cr-muted cr-small">One match a week in front of a full house, for double prize money.</p>
        {open ? (
          <button type="button" className="cr-btn cr-btn-lime" onClick={() => props.onPlay(id, 'showdown')}>
            Play the Showdown
          </button>
        ) : (
          <p className="cr-strong">
            {isShowdownDay(day) ? 'Played this week. Next one: ' : `Today is ${weekday(day)}. Next one: `}
            {WEEKDAYS[6]}, day {nextSunday}
          </p>
        )}
      </div>
    </article>
  );
}

function Tabs<T extends string>(props: { tabs: readonly T[]; tab: T; onTab: (t: T) => void }): React.ReactElement {
  return (
    <nav className="hub-tabs" role="tablist" aria-label="Sections">
      {props.tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={props.tab === t}
          className={props.tab === t ? 'hub-tab is-on' : 'hub-tab'}
          onClick={() => {
            playUiClick();
            props.onTab(t);
          }}
        >
          {t}
        </button>
      ))}
    </nav>
  );
}

const CENTER_TABS = ['Rankings', 'Sponsors', 'Tournaments', 'Achievements'] as const;
const TRAINING_TABS = ['Drills', 'Development points'] as const;

export function Place(props: {
  place: Location;
  career: Career;
  onLeave: () => void;
  onPlay: (opponentId: string, kind: 'free' | 'showdown' | 'tour') => void;
  onMission: (id: string) => void;
  onCollection: () => void;
}): React.ReactElement {
  const { place, career } = props;
  const rest = useCareer((s) => s.rest);
  const [center, setCenter] = useState<(typeof CENTER_TABS)[number]>('Rankings');
  const [training, setTraining] = useState<(typeof TRAINING_TABS)[number]>('Drills');
  const here = whoIsHere(career, place);
  const speaker = here ? storyCharacter(here.id) : undefined;
  const missions = missionsAt(career, place);

  return (
    <div className="wd-place-screen">
      <header className="wd-place-top">
        <View career={career} place={place} personId={speaker?.id ?? null} />
        <div className="wd-place-title">
          <button type="button" className="cr-back" onClick={props.onLeave}>
            ← City map
          </button>
          <h2>{PLACE_NAME[career.world.city][place]}</h2>
          <p>{PLACE_BLURB[place]}</p>
        </div>
        {here && speaker && (
          <p className="wd-says">
            <strong style={{ color: speaker.color }}>{speaker.name}</strong>
            {here.line}
          </p>
        )}
      </header>

      <div className="wd-place-body">
        {missions.length > 0 && (
          <div className="wd-missions">
            {missions.map((m) => (
              <MissionCard key={m.id} m={m} career={career} onPlay={props.onMission} />
            ))}
          </div>
        )}
        {place === 'home' && (
          <>
            <div className="wd-sleep">
              <div>
                <h3 className="cr-card-title">Day {career.world.day}</h3>
                <p className="cr-muted">Sleep to start tomorrow with full energy. You have {career.world.energy} left today.</p>
              </div>
              <button
                type="button"
                className="cr-btn cr-btn-lime"
                onClick={() => {
                  playUiClick();
                  rest();
                }}
              >
                Sleep until tomorrow
              </button>
            </div>
            <Locker career={career} kinds={['outfit']} />
          </>
        )}
        {place === 'store' && <Locker career={career} kinds={['racket', 'outfit']} />}
        {place === 'academy' && (
          <>
            <NextMatch career={career} onPlay={(id) => props.onPlay(id, 'free')} />
            <p className="cr-note">A match uses {MATCH_ENERGY} energy. You can always play, even when you have none left.</p>
          </>
        )}
        {place === 'stadium' && (
          <>
            <Tournaments career={career} onPlay={props.onPlay} />
            <div className="wd-gap-top">
              <Showdown career={career} onPlay={props.onPlay} />
            </div>
          </>
        )}
        {place === 'training' && (
          <>
            <Tabs tabs={TRAINING_TABS} tab={training} onTab={setTraining} />
            {training === 'Drills' ? <Drills career={career} /> : <Training career={career} />}
          </>
        )}
        {place === 'center' && (
          <>
            <Tabs tabs={CENTER_TABS} tab={center} onTab={setCenter} />
            {center === 'Rankings' && <Rankings career={career} />}
            {center === 'Sponsors' && <Sponsors career={career} />}
            {center === 'Tournaments' && <TournamentHistory career={career} />}
            {center === 'Achievements' && <Achievements career={career} />}
            <button type="button" className="cr-btn cr-btn-ghost wd-gap-top" onClick={props.onCollection}>
              Player collection{career.newPlayers.length > 0 && ` · ${career.newPlayers.length} new`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
