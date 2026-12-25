/**
 * Training drills: a timing game. A marker sweeps along a bar; stop it in the
 * middle (Space, Enter, click or tap) six times. Better timing trains more.
 */

import { useEffect, useRef, useState } from 'react';
import type React from 'react';

import type { Career } from '../../career/career';
import { ATTRIBUTE_CAP } from '../../career/career';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';
import { COACH_PRICE, DRILLS, TRAINING_ENERGY } from '../../world/world';
import type { Drill, TrainingGain } from '../../world/world';
import { ATTRIBUTE_LABELS } from '../career/labels';

const REPS = 6;
type Grade = { label: string; value: number };
/** `off` is the distance from the centre, 0-1. */
const grade = (off: number): Grade =>
  off < 0.1 ? { label: 'Perfect', value: 1 } : off < 0.28 ? { label: 'Good', value: 0.65 } : off < 0.55 ? { label: 'Okay', value: 0.3 } : { label: 'Miss', value: 0 };

function DrillGame(props: { drill: Drill; onDone: (quality: number) => void; onCancel: () => void }): React.ReactElement {
  const { drill, onDone } = props;
  const marker = useRef<HTMLSpanElement>(null);
  const at = useRef(0);
  const [hits, setHits] = useState<Grade[]>([]);
  const locked = useRef(false);

  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    // Each rep is a little faster than the one before.
    const speed = drill.speed * (0.55 + 0.05 * hits.length);
    const tick = (now: number) => {
      const phase = (((now - start) / 1000) * speed) % 2;
      at.current = phase < 1 ? phase * 2 - 1 : 3 - phase * 2;
      if (marker.current) marker.current.style.left = `${50 + at.current * 50}%`;
      frame = requestAnimationFrame(tick);
    };
    // A beat to read the grade, with the marker standing where it was stopped.
    const t = window.setTimeout(
      () => {
        locked.current = false;
        if (hits.length < REPS) frame = requestAnimationFrame(tick);
        else onDone(hits.reduce((s, h) => s + h.value, 0) / REPS);
      },
      hits.length ? 450 : 0,
    );
    return () => {
      window.clearTimeout(t);
      cancelAnimationFrame(frame);
    };
  }, [hits, drill.speed, onDone]);

  const stop = () => {
    if (locked.current || hits.length >= REPS) return;
    locked.current = true;
    playUiClick();
    setHits([...hits, grade(Math.abs(at.current))]);
  };

  const last = hits[hits.length - 1];
  return (
    <div className="wd-drill">
      <div className="wd-drill-head">
        <h3 className="cr-card-title">{drill.label}</h3>
        <span className="cr-muted cr-small">
          Rep {Math.min(REPS, hits.length + 1)} of {REPS}
        </span>
      </div>
      <button type="button" className="wd-drill-bar" autoFocus aria-label="Hit: stop the marker in the middle" onPointerDown={stop} onKeyDown={(e) => {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
          e.preventDefault();
          stop();
        }
      }}>
        <span className="wd-zone is-okay" />
        <span className="wd-zone is-good" />
        <span className="wd-zone is-perfect" />
        <span ref={marker} className="wd-marker" />
      </button>
      <div className="wd-reps" role="status">
        {Array.from({ length: REPS }, (_, i) => (
          <span key={i} className={hits[i] ? `is-${hits[i].label.toLowerCase()}` : ''} />
        ))}
        <strong>{last?.label ?? 'Click the bar, or press Space, when the marker is in the middle'}</strong>
      </div>
      <button type="button" className="cr-back" onClick={props.onCancel}>
        Stop training
      </button>
    </div>
  );
}

export function Drills(props: { career: Career }): React.ReactElement {
  const { career } = props;
  const train = useCareer((s) => s.train);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [wantCoach, setCoach] = useState(false);
  const affordable = career.money >= COACH_PRICE;
  const coach = wantCoach && affordable;
  const [result, setResult] = useState<{ drill: Drill; gains: TrainingGain[]; tired: boolean } | null>(null);
  const tired = career.world.energy < TRAINING_ENERGY;

  const finish = useRef<(q: number) => void>(() => {});
  finish.current = (q) => {
    if (!drill) return;
    setResult({ drill, ...train(drill.id, q, coach) });
    setDrill(null);
  };
  const [done] = useState(() => (q: number) => finish.current(q));

  if (drill) return <DrillGame drill={drill} onDone={done} onCancel={() => setDrill(null)} />;

  return (
    <>
      <p className="cr-muted cr-gap">
        A drill uses {TRAINING_ENERGY} energy and fills the bar of two attributes. A full bar raises it by one.
        {tired && <strong className="wd-tired"> You are tired: drills give less than half until you sleep.</strong>}
      </p>
      {result && (
        <div className="wd-result" role="status">
          <strong>{result.drill.label} done.</strong>{' '}
          {result.gains
            .map((g) =>
              g.from >= ATTRIBUTE_CAP
                ? `${ATTRIBUTE_LABELS[g.key]} is already at its best`
                : g.raised
                  ? `${ATTRIBUTE_LABELS[g.key]} up to ${g.from + 1}!`
                  : `${ATTRIBUTE_LABELS[g.key]} ${Math.floor(g.progress)}%`,
            )
            .join(' · ')}
          {result.tired && ' (tired)'}
        </div>
      )}
      <label className="wd-coach">
        <input type="checkbox" checked={coach} disabled={!affordable} onChange={(e) => setCoach(e.target.checked)} />
        Private coach: {COACH_PRICE} credits a drill, for 60% more progress
      </label>
      <div className="wd-drills">
        {DRILLS.map((d) => (
          <article key={d.id} className="wd-drill-card">
            <h3 className="cr-card-title">{d.label}</h3>
            <p className="cr-muted cr-small">{d.blurb}</p>
            {d.trains.map((key) => (
              <div key={key} className="wd-train">
                <span>
                  {ATTRIBUTE_LABELS[key]} {career.attributes[key]}
                </span>
                <span className="wd-train-track">
                  <span style={{ width: `${career.world.training[key] ?? 0}%` }} />
                </span>
              </div>
            ))}
            <button
              type="button"
              className="cr-btn cr-btn-lime cr-btn-block"
              onClick={() => {
                playUiClick();
                setResult(null);
                setDrill(d);
              }}
            >
              Train
            </button>
          </article>
        ))}
      </div>
    </>
  );
}
