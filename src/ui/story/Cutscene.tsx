/**
 * The cutscene player: a 3D set, the cast on their marks, camera cuts between
 * wide shots and over-the-shoulder close-ups, subtitles that type out, spoken
 * voices (recordings), and choices that change bonds and flags.
 *
 * Choices are collected and handed back in `onDone`; the caller saves them
 * (or, for a replay from the gallery, throws them away).
 *
 * Controls: click, Space or Enter to continue; 1-4 to choose; Esc to skip to
 * the next choice (choices are never skipped, so a skipped scene still
 * records what you decided).
 */

import { Suspense, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import type { Avatar } from '../../game/avatar';
import type { Career } from '../../career/career';
import { rosterPlayer } from '../../career/roster';
import { useCareer } from '../../career/useCareer';
import { useStore } from '../../state/store';
import { storyClip } from '../../audio/voiceLines';
import { VoiceChannel, preloadClip } from '../../audio/voices';
import { playUiClick } from '../../audio/sfx';
import { Player } from '../../scene/Actors';
import { drivePlayer } from '../../scene/PlayerModel';
import type { PlayerDrive } from '../../scene/PlayerModel';
import { storyCharacter } from '../../story/characters';
import { storyScene } from '../../story/scenes';
import { checkAll, fillText, lineVisible, storyView } from '../../story/story';
import type { Effects, Line, Scene } from '../../story/types';
import { stageOffset } from '../../story/stage';
import { SetPiece } from './sets';

/** One conversation at a time. */
const dialogue = new VoiceChannel();

const CHARS_PER_SECOND = { slow: 28, normal: 55, fast: 120, instant: Infinity } as const;

// --- Who is who ----------------------------------------------------------------------

type Person = { id: string; name: string; role: string; color: string; avatar: Avatar };

function person(id: string, career: Career): Person {
  if (id === 'you') {
    return {
      id,
      name: career.identity.nickname || career.identity.firstName,
      role: 'You',
      color: career.color,
      avatar: career.avatar,
    };
  }
  const c = storyCharacter(id);
  if (c) return { id, name: c.name, role: c.role, color: c.color, avatar: c.avatar };
  const p = rosterPlayer(id);
  return {
    id,
    name: p ? `${p.firstName} ${p.lastName}` : id,
    role: p ? `“${p.nickname}”` : '',
    color: p?.color ?? '#888888',
    avatar: p?.avatar ?? career.avatar,
  };
}

// --- The stage -------------------------------------------------------------------------

type Actor = { id: string; color: string; avatar: Avatar; x: number; z: number };
type Shot = { key: string; from: THREE.Vector3; to: THREE.Vector3; look: THREE.Vector3 };

/** Marks in a shallow arc facing the camera; you stand at the end (the right of the picture). */
function layout(ids: string[]): { id: string; x: number; z: number }[] {
  const n = ids.length;
  const spacing = n <= 2 ? 1.5 : n === 3 ? 1.25 : 1.05;
  return ids.map((id, i) => {
    const x = (i - (n - 1) / 2) * spacing;
    return { id, x, z: -0.12 * x * x };
  });
}

const StageActor = memo(function StageActor(props: {
  actor: Actor;
  /** Who they look at; null faces the camera. */
  lookAt: { x: number; z: number } | null;
  /** Changes when they should celebrate. */
  cheer: number;
  talking: boolean;
  /** Indoors: no rackets. */
  indoors: boolean;
}): React.ReactElement {
  const outer = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);
  const yaw = useRef<number | null>(null);
  const drive = useRef<PlayerDrive>({
    vx: 0,
    vz: 0,
    swingTimer: 0,
    ballSide: 0,
    ballY: 0,
    incoming: 0,
    serving: false,
    celebrating: false,
    relaxed: true,
  });

  useEffect(() => {
    if (!props.cheer) return;
    drive.current.celebrating = true;
    const t = window.setTimeout(() => {
      drive.current.celebrating = false;
    }, 500);
    return () => window.clearTimeout(t);
  }, [props.cheer]);

  useFrame((_, dt) => {
    const { x, z } = props.actor;
    // Mostly toward who they listen to, partly toward the camera.
    let dx = 0;
    let dz = -1;
    if (props.lookAt) {
      const lx = props.lookAt.x - x;
      const lz = props.lookAt.z - z;
      const len = Math.hypot(lx, lz) || 1;
      // Whoever speaks opens up to the camera, so their face is seen.
      const toward = props.talking ? 0.45 : 0.65;
      dx = (lx / len) * toward;
      dz = (lz / len) * toward - (1 - toward);
    }
    const target = Math.atan2(-dx, -dz);
    if (yaw.current === null) yaw.current = target;
    yaw.current += Math.atan2(Math.sin(target - yaw.current), Math.cos(target - yaw.current)) * (1 - Math.exp(-5 * dt));
    if (outer.current) outer.current.rotation.y = yaw.current;
    drive.current.talking = props.talking;
    drive.current.hideRacket = props.indoors;
    if (root.current) drivePlayer(root.current, drive.current);
  });

  return (
    <group ref={outer} position={[props.actor.x, 0, props.actor.z]}>
      <Player ref={root} color={props.actor.color} avatar={props.actor.avatar} side={1} />
    </group>
  );
});

function CameraRig(props: { shot: Shot }): null {
  const { camera } = useThree();
  const t = useRef(0);
  const last = useRef('');
  useFrame((_, dt) => {
    const s = props.shot;
    // A new shot is a cut; within a shot the camera drifts slowly in.
    if (last.current !== s.key) {
      last.current = s.key;
      t.current = 0;
    }
    t.current = Math.min(1, t.current + Math.min(dt, 0.1) / 7);
    const e = t.current * (2 - t.current);
    camera.position.lerpVectors(s.from, s.to, e);
    camera.lookAt(s.look);
  });
  return null;
}

// --- Subtitles -------------------------------------------------------------------------

type Typing = { done: boolean; finish: () => void };

/** The subtitle text, typing itself out. Kept apart so typing never re-renders the 3D stage. */
function TypedText(props: { text: string; speed: number; typing: React.MutableRefObject<Typing>; onDone: () => void }) {
  const [shown, setShown] = useState(props.speed === Infinity ? props.text.length : 0);
  const { text, speed, typing, onDone } = props;

  useEffect(() => {
    const finish = () => setShown(text.length);
    typing.current = { done: shown >= text.length, finish };
  });

  useEffect(() => {
    if (shown >= text.length) {
      onDone();
      return;
    }
    const t = window.setTimeout(() => setShown((s) => Math.min(text.length, s + Math.max(1, Math.round(speed / 30)))), 33);
    return () => window.clearTimeout(t);
  }, [shown, text, speed, onDone]);

  return (
    <>
      <span>{text.slice(0, shown)}</span>
      <span className="cs-ghost" aria-hidden="true">
        {text.slice(shown)}
      </span>
    </>
  );
}

// --- The player ------------------------------------------------------------------------------

type Current = { line: Line; n: number };

export function Cutscene(props: {
  sceneId: string;
  /** A replay from the gallery: choices are shown but not kept. */
  replay?: boolean;
  onDone: (effects: Effects[]) => void;
}): React.ReactElement | null {
  const career = useCareer((s) => s.career);
  const settings = useStore((s) => s.cutscene);
  const setCutscene = useStore((s) => s.setCutscene);
  const scene = storyScene(props.sceneId) as Scene | undefined;

  const effects = useRef<Effects[]>([]);
  const queue = useRef<Line[]>(scene ? [...scene.lines] : []);
  const counter = useRef(0);
  const started = useRef(false);
  const finished = useRef(false);
  const typing = useRef<Typing>({ done: true, finish: () => {} });
  const [current, setCurrent] = useState<Current | null>(null);
  const [typed, setTyped] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string; good: boolean }[]>([]);
  const lastOther = useRef<string | null>(null);
  const onDone = props.onDone;
  const markTyped = useCallback(() => setTyped(true), []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    dialogue.stop();
    onDone(effects.current);
  }, [onDone]);

  const show = useCallback((line: Line) => {
    counter.current += 1;
    setTyped(false);
    setSpoken(false);
    setCurrent({ line, n: counter.current });
  }, []);

  /** The next line whose conditions hold, or the end. */
  const advance = useCallback(() => {
    if (!career) return;
    while (queue.current.length) {
      const line = queue.current.shift() as Line;
      if (lineVisible(line, storyView(career, effects.current))) {
        show(line);
        return;
      }
    }
    finish();
  }, [career, finish, show]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    advance();
  }, [advance]);

  // Stop talking if the scene is left halfway.
  useEffect(() => () => dialogue.stop(), []);

  const line = current?.line ?? null;
  const choosing = !!line?.choices?.length;
  const text = line && career ? fillText(line.text, career) : '';

  // Voices: everyone but you, one line at a time.
  useEffect(() => {
    if (!current || !career) return;
    // Fetch the next voiced line while this one plays.
    const upcoming = queue.current.find((l) => l.who !== 'you');
    const later = upcoming && settings.voices ? storyClip(upcoming) : null;
    if (later) preloadClip(later);
    const clip = settings.voices ? storyClip(current.line) : null;
    if (!clip) {
      setSpoken(true);
      return;
    }
    dialogue.say([clip], () => setSpoken(true));
    // One recording per line; the next line or leaving cancels it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.n]);

  // Auto-advance once the line is typed and spoken, with time to read it.
  useEffect(() => {
    if (!settings.auto || !typed || !spoken || choosing || !current) return;
    const t = window.setTimeout(advance, settings.voices ? 700 : 1200 + text.length * 35);
    return () => window.clearTimeout(t);
  }, [settings.auto, settings.voices, typed, spoken, choosing, current, advance, text.length]);

  const next = useCallback(() => {
    if (!current || choosing) return;
    if (!typing.current.done) {
      typing.current.finish();
      return;
    }
    dialogue.stop();
    advance();
  }, [advance, choosing, current]);

  const choose = useCallback(
    (index: number) => {
      if (!line?.choices || !career) return;
      const c = line.choices[index];
      if (!c) return;
      playUiClick();
      dialogue.stop();
      if (c.effects) {
        effects.current = [...effects.current, c.effects];
        const notes: { id: number; text: string; good: boolean }[] = [];
        for (const [id, d] of Object.entries(c.effects.bonds ?? {})) {
          const who = storyCharacter(id);
          if (!who || !d) continue;
          const name = who.name.split(' ')[0];
          notes.push({
            id: Math.random(),
            text: d > 0 ? `${name} ${who.bondKind === 'respect' ? 'respects that' : 'liked that'}` : `${name} will remember that`,
            good: d > 0,
          });
        }
        if (c.effects.money) notes.push({ id: Math.random(), text: `+${c.effects.money.toLocaleString()} credits`, good: true });
        if (notes.length) setToasts((t) => [...t, ...notes]);
      }
      queue.current.unshift(...(c.reply ?? []));
      // Your words become your line.
      show({ who: 'you', text: c.text });
    },
    [career, line, show],
  );

  /** Skip ahead to the next choice, or to the end. Choices are never skipped. */
  const skip = useCallback(() => {
    if (!career || choosing) return;
    dialogue.stop();
    while (queue.current.length) {
      const l = queue.current.shift() as Line;
      if (l.choices?.length && lineVisible(l, storyView(career, effects.current))) {
        show(l);
        return;
      }
    }
    finish();
  }, [career, choosing, finish, show]);

  // Toasts fade after a few seconds.
  useEffect(() => {
    if (!toasts.length) return;
    const t = window.setTimeout(() => setToasts((x) => x.slice(1)), 2600);
    return () => window.clearTimeout(t);
  }, [toasts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if (e.key === 'Escape') {
        skip();
      } else if (/^[1-4]$/.test(e.key)) {
        choose(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, next, skip]);

  // --- Staging: who stands where, who looks at whom, where the camera is.

  const view = career ? storyView(career, effects.current) : null;
  const castIds = useMemo(() => {
    if (!scene || !view) return ['you'];
    const ids = scene.cast
      .filter((c) => typeof c === 'string' || checkAll(c.if, view))
      .map((c) => (typeof c === 'string' ? c : c.id));
    return ['you', ...ids];
    // Recomputed per line: a choice can bring someone on stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, current?.n]);

  const marks = useMemo(() => layout(castIds), [castIds]);
  const offset = scene ? stageOffset(scene.set) : ([0, 0, 0] as [number, number, number]);

  // Avatars are kept per person and mood, so the model only re-applies a look when it changes.
  const speaker = line?.who ?? 'narrator';
  const mood = line?.mood;
  const actors = useMemo<Actor[]>(() => {
    if (!career) return [];
    return marks.map((m) => {
      const p = person(m.id, career);
      const avatar = m.id === speaker && mood && p.avatar.character === 'custom' ? { ...p.avatar, face: mood } : p.avatar;
      return { id: m.id, color: p.color, avatar, x: m.x, z: m.z };
    });
  }, [career, marks, speaker, mood]);

  if (speaker !== 'you' && speaker !== 'narrator' && castIds.includes(speaker)) lastOther.current = speaker;
  const other = lastOther.current && castIds.includes(lastOther.current) ? lastOther.current : castIds[1] ?? null;
  const markOf = (id: string | null) => marks.find((m) => m.id === id) ?? null;

  const lookFor = (id: string): { x: number; z: number } | null => {
    if (speaker === 'narrator') return null;
    if (id === speaker) return markOf(speaker === 'you' ? other : 'you');
    return markOf(speaker);
  };

  const n = current?.n ?? 0;
  const shot = useMemo<Shot>(() => {
    const [ox, , oz] = offset;
    const subject = choosing ? 'you' : speaker;
    const s = markOf(subject);
    const wide = !s || n <= 1 || speaker === 'narrator' || (n % 6 === 0 && !choosing);
    if (wide) {
      const back = 3.7 + 0.45 * marks.length;
      return {
        key: `wide-${n}`,
        from: new THREE.Vector3(ox + 0.3, 1.55, oz - back),
        to: new THREE.Vector3(ox, 1.5, oz - back + 0.5),
        look: new THREE.Vector3(ox, 1.15, oz),
      };
    }
    const listener = markOf(subject === 'you' ? other : 'you');
    const side = listener ? Math.sign(listener.x - s.x) || 1 : s.x < 0 ? 1 : -1;
    return {
      key: `close-${subject}-${n}`,
      from: new THREE.Vector3(ox + s.x + side * 0.6, 1.62, oz + s.z - 1.9),
      to: new THREE.Vector3(ox + s.x + side * 0.5, 1.6, oz + s.z - 1.65),
      look: new THREE.Vector3(ox + s.x + side * 0.08, 1.48, oz + s.z),
    };
    // Shots change per line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, choosing, marks]);

  if (!scene || !career) {
    return (
      <div className="cs-screen">
        <button type="button" className="cr-btn cr-btn-lime" onClick={() => props.onDone([])}>
          Continue
        </button>
      </div>
    );
  }

  const p = line ? (line.who === 'narrator' ? null : person(line.who, career)) : null;
  const speed = CHARS_PER_SECOND[settings.textSpeed];

  return (
    <div className="cs-screen" onClick={next}>
      <div className={`cs-canvas ${scene.night && scene.set.startsWith('court-') ? 'is-night' : ''}`}>
        <Canvas
          shadows
          dpr={[1, 1.75]}
          gl={{ toneMapping: THREE.NoToneMapping, antialias: true }}
          camera={{ fov: 35, near: 0.05, far: 700, position: [0, 1.6, -5] }}
        >
          <Suspense fallback={null}>
            <SetPiece set={scene.set} night={scene.night} trophies={career.record.tournamentsWon} />
          </Suspense>
          <group position={offset}>
            {actors.map((a) => (
              <StageActor
                key={a.id}
                actor={a}
                lookAt={lookFor(a.id)}
                cheer={line?.act === 'cheer' && line.who === a.id ? n : 0}
                talking={line?.who === a.id && !choosing}
                indoors={!scene.set.startsWith('court-')}
              />
            ))}
          </group>
          <CameraRig shot={shot} />
        </Canvas>
      </div>
      <div className="cs-bars" aria-hidden="true" />

      <div className="cs-title" key={scene.id}>
        {props.replay && <span className="cs-replay">Replay</span>}
        {scene.title}
      </div>

      <div className="cs-controls" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`cs-ctl ${settings.auto ? 'is-on' : ''}`}
          aria-pressed={settings.auto}
          onClick={() => setCutscene({ auto: !settings.auto })}
        >
          Auto
        </button>
        <button
          type="button"
          className={`cs-ctl ${settings.voices ? 'is-on' : ''}`}
          aria-pressed={settings.voices}
          onClick={() => {
            if (settings.voices) dialogue.stop();
            setCutscene({ voices: !settings.voices });
          }}
        >
          Voices
        </button>
        <button type="button" className="cs-ctl" onClick={skip} disabled={choosing}>
          Skip ▸▸
        </button>
      </div>

      <div className="cs-toasts" role="status">
        {toasts.map((t) => (
          <span key={t.id} className={`cs-toast ${t.good ? 'is-good' : 'is-bad'}`}>
            {t.text}
          </span>
        ))}
      </div>

      {line && (
        <div className={`cs-sub ${line.who === 'narrator' ? 'is-narrator' : ''}`}>
          {p && (
            <span className="cs-name" style={{ '--who': p.color } as React.CSSProperties}>
              {p.name}
              {p.role && <span className="cs-role">{p.role}</span>}
            </span>
          )}
          {text && (
            <p className="cs-text">
              <TypedText key={n} text={text} speed={speed} typing={typing} onDone={markTyped} />
            </p>
          )}
          {choosing && (
            <div className="cs-choices" onClick={(e) => e.stopPropagation()}>
              {line.choices?.map((c, i) => (
                <button key={c.text} type="button" className="cs-choice" onClick={() => choose(i)}>
                  <span className="cs-key">{i + 1}</span>
                  {fillText(c.text, career)}
                </button>
              ))}
            </div>
          )}
          {!choosing && typed && <span className="cs-more" aria-hidden="true">▼</span>}
        </div>
      )}
    </div>
  );
}
