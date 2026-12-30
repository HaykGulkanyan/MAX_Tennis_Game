/**
 * Settings: sound, camera, match lengths and the career save. Every control
 * applies at once and is remembered in this browser.
 */

import { useState } from 'react';
import type React from 'react';

import { FORMATS, FORMAT_IDS } from '../../game/rules';
import type { CameraMode } from '../../game/types';
import { displayName } from '../../career/career';
import { useCareer } from '../../career/useCareer';
import { useStore } from '../../state/store';
import type { CutsceneSettings, SoundSettings, StoryLength } from '../../state/store';
import { SaveGames } from '../career/SaveGames';
import { CourtLines, PageTitle } from './chrome';
import type { SiteActions } from './chrome';

const CAMERAS: { value: CameraMode; label: string }[] = [
  { value: 'broadcast', label: 'Broadcast' },
  { value: 'third', label: 'Behind player' },
  { value: 'first', label: 'First person' },
];

const STORY_LENGTHS: { value: StoryLength; label: string; note: string }[] = [
  { value: 'short', label: 'Short sets', note: 'First to 4 games. Early matches are one set, finals are best of three.' },
  { value: 'full', label: 'Full sets', note: 'Real six-game sets with tie-breaks. Much longer matches.' },
];

const TEXT_SPEEDS: { value: CutsceneSettings['textSpeed']; label: string }[] = [
  { value: 'slow', label: 'Slow' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
  { value: 'instant', label: 'Instant' },
];

const VOLUMES: { key: keyof SoundSettings; label: string }[] = [
  { key: 'music', label: 'Music' },
  { key: 'effects', label: 'Game sounds' },
  { key: 'voices', label: 'Voices' },
];

export function SettingsPage(props: { actions: SiteActions }): React.ReactElement {
  const umpireVoice = useStore((s) => s.umpireVoice);
  const setUmpireVoice = useStore((s) => s.setUmpireVoice);
  const sound = useStore((s) => s.sound);
  const setSound = useStore((s) => s.setSound);
  const cinematics = useStore((s) => s.cinematics);
  const setCinematics = useStore((s) => s.setCinematics);
  const setOpening = useStore((s) => s.setOpening);
  const cameraMode = useStore((s) => s.cameraMode);
  const setCameraMode = useStore((s) => s.setCameraMode);
  const format = useStore((s) => s.format);
  const setFormat = useStore((s) => s.setFormat);
  const storyLength = useStore((s) => s.storyLength);
  const setStoryLength = useStore((s) => s.setStoryLength);
  const cutscene = useStore((s) => s.cutscene);
  const setCutscene = useStore((s) => s.setCutscene);
  const career = useCareer((s) => s.career);
  const remove = useCareer((s) => s.remove);
  const lineCheck = useStore((s) => s.lineCheck);
  const setLineCheck = useStore((s) => s.setLineCheck);
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <section className="st-band" aria-labelledby="settings-title">
        <CourtLines variant="flat" />
        <div className="st-wrap st-band-row">
          <div>
            <p className="st-kicker">Settings</p>
            <PageTitle id="settings-title">Your game, your way</PageTitle>
            <p className="st-lead">Changes apply straight away and are saved in this browser.</p>
          </div>
        </div>
      </section>

      <div className="st-wrap st-page-body st-section-last">
        <div className="st-grid-2 set-grid">
          <section className="st-card set-card" aria-labelledby="set-sound">
            <h2 id="set-sound" className="st-card-title">
              Sound
            </h2>
            {VOLUMES.map((v) => (
              <label key={v.key} className="set-range">
                <span className="st-strong">{v.label}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(sound[v.key] * 100)}
                  onChange={(e) => setSound({ [v.key]: Number(e.target.value) / 100 })}
                />
                <output>{Math.round(sound[v.key] * 100)}</output>
              </label>
            ))}
            <div className="st-switch-row">
              <span>
                <span className="st-strong">Chair umpire voice</span>
                <span className="st-muted st-small st-block">Calls the score after every point. V toggles it in a match.</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={umpireVoice}
                aria-label="Chair umpire voice"
                className={`st-switch ${umpireVoice ? 'is-on' : ''}`}
                onClick={() => setUmpireVoice(!umpireVoice)}
              >
                <span />
              </button>
            </div>
          </section>

          <section className="st-card set-card" aria-labelledby="set-camera">
            <h2 id="set-camera" className="st-card-title">
              Camera
            </h2>
            <p className="st-muted st-small">The view matches start in. C switches it during a match.</p>
            <div className="st-segmented" role="group" aria-label="Camera">
              {CAMERAS.map((c) => (
                <button key={c.value} type="button" aria-pressed={cameraMode === c.value} onClick={() => setCameraMode(c.value)}>
                  {c.label}
                </button>
              ))}
            </div>
          </section>

          <section className="st-card set-card" aria-labelledby="set-lines">
            <h2 id="set-lines" className="st-card-title">
              Line check
            </h2>
            <div className="st-switch-row">
              <span>
                <span className="st-strong">Bird&rsquo;s-eye check of close calls</span>
                <span className="st-muted st-small st-block">
                  Shows from above whether the ball touched the line. Against the computer, B checks any ball.
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={lineCheck}
                aria-label="Bird's-eye check of close calls"
                className={`st-switch ${lineCheck ? 'is-on' : ''}`}
                onClick={() => setLineCheck(!lineCheck)}
              >
                <span />
              </button>
            </div>
          </section>

          <section className="st-card set-card" aria-labelledby="set-story">
            <h2 id="set-story" className="st-card-title">
              Career match length
            </h2>
            <div className="st-segmented" role="group" aria-label="Career match length">
              {STORY_LENGTHS.map((l) => (
                <button key={l.value} type="button" aria-pressed={storyLength === l.value} onClick={() => setStoryLength(l.value)}>
                  {l.label}
                </button>
              ))}
            </div>
            <p className="st-muted st-small st-note">{STORY_LENGTHS.find((l) => l.value === storyLength)?.note}</p>
          </section>

          <section className="st-card set-card" aria-labelledby="set-scenes">
            <h2 id="set-scenes" className="st-card-title">
              Story scenes
            </h2>
            <div className="st-switch-row">
              <span>
                <span className="st-strong">Spoken voices</span>
                <span className="st-muted st-small st-block">
                  Every character speaks their lines. Subtitles always show.
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={cutscene.voices}
                aria-label="Spoken voices"
                className={`st-switch ${cutscene.voices ? 'is-on' : ''}`}
                onClick={() => setCutscene({ voices: !cutscene.voices })}
              >
                <span />
              </button>
            </div>
            <div className="st-switch-row">
              <span>
                <span className="st-strong">Auto-advance</span>
                <span className="st-muted st-small st-block">Move to the next line by itself once a line is read.</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={cutscene.auto}
                aria-label="Auto-advance"
                className={`st-switch ${cutscene.auto ? 'is-on' : ''}`}
                onClick={() => setCutscene({ auto: !cutscene.auto })}
              >
                <span />
              </button>
            </div>
            <p className="st-muted st-small">Subtitle speed</p>
            <div className="st-segmented" role="group" aria-label="Subtitle speed">
              {TEXT_SPEEDS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={cutscene.textSpeed === t.value}
                  onClick={() => setCutscene({ textSpeed: t.value })}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </section>

          <section className="st-card set-card" aria-labelledby="set-cinema">
            <h2 id="set-cinema" className="st-card-title">
              Cinematics
            </h2>
            <div className="st-switch-row">
              <span>
                <span className="st-strong">Opening and player walk-ons</span>
                <span className="st-muted st-small st-block">The film when the game starts, and the introductions before a match.</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={cinematics}
                aria-label="Opening and player walk-ons"
                className={`st-switch ${cinematics ? 'is-on' : ''}`}
                onClick={() => setCinematics(!cinematics)}
              >
                <span />
              </button>
            </div>
            <div className="st-actions">
              <button type="button" className="st-btn st-btn-outline-blue" onClick={() => setOpening(true)}>
                Watch the opening
              </button>
            </div>
          </section>

          <section className="st-card set-card" aria-labelledby="set-quick">
            <h2 id="set-quick" className="st-card-title">
              Quick match length
            </h2>
            <label className="st-field">
              <span>vs Computer and your own rooms</span>
              <select className="st-input" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                {FORMAT_IDS.map((id) => (
                  <option key={id} value={id}>
                    {FORMATS[id].label}: {FORMATS[id].blurb}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="st-card set-card" aria-labelledby="set-save">
            <h2 id="set-save" className="st-card-title">
              Save games
            </h2>
            {career ? (
              <>
                <p className="st-muted st-small">
                  {displayName(career)}, level {career.level}. Saved automatically after every change, with a backup of
                  the save before it.
                </p>
                {confirm ? (
                  <div className="st-actions" role="alert">
                    <span className="st-strong">Delete this career for good?</span>
                    <button
                      type="button"
                      className="st-btn cr-btn-danger"
                      onClick={() => {
                        remove();
                        setConfirm(false);
                      }}
                    >
                      Delete
                    </button>
                    <button type="button" className="st-btn st-btn-ghost" onClick={() => setConfirm(false)}>
                      Keep it
                    </button>
                  </div>
                ) : (
                  <div className="st-actions">
                    <button type="button" className="st-btn st-btn-outline-blue" onClick={props.actions.onContinueCareer}>
                      Open career
                    </button>
                    <button type="button" className="st-btn st-btn-ghost" onClick={() => setConfirm(true)}>
                      Delete career
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="st-muted st-small">No career yet.</p>
                <div className="st-actions">
                  <button type="button" className="st-btn st-btn-lime" onClick={props.actions.onNewCareer}>
                    New career
                  </button>
                </div>
              </>
            )}
            <SaveGames />
          </section>
        </div>
      </div>
    </>
  );
}
