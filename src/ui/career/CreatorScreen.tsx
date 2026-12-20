/**
 * New career: build your player in seven steps, with a live 3D preview.
 *
 * Identity, Body, Face, Outfit, Equipment, Playstyle, then a review. Nothing
 * is saved until "Start career" on the last step, so backing out leaves any
 * existing save untouched.
 */

import { useMemo, useState } from 'react';
import type React from 'react';

import {
  ACCENT_COLORS,
  DEFAULT_AVATAR,
  EYE_COLORS,
  FACES,
  FACE_LABELS,
  FACIAL_HAIR,
  FACIAL_HAIR_LABELS,
  GRIP_COLORS,
  HAIR_COLORS,
  HAIR_STYLES,
  HAIR_STYLE_LABELS,
  HEADWEAR,
  JACKET_COLORS,
  RACKET_COLORS,
  SHIRT_DESIGNS,
  SHIRT_DESIGN_LABELS,
  SHOE_COLORS,
  SHORTS_COLORS,
  SKIN_TONES,
  SOCK_COLORS,
  ACCESSORY_LABELS,
  randomLook,
} from '../../game/avatar';
import type { Avatar } from '../../game/avatar';
import { SHIRT_COLORS } from '../../game/constants';
import { MAX_AGE, MIN_AGE, NATIONALITIES, PLAYSTYLES, PLAYSTYLE_INFO, item, nationality } from '../../career/catalog';
import type { Playstyle } from '../../career/catalog';
import type { Identity } from '../../career/career';
import { playUiClick } from '../../audio/sfx';
import { AvatarPreview } from './AvatarPreview';
import { AttributeBars, Chips, Slider, Swatches } from './controls';

const STEPS = ['identity', 'body', 'face', 'outfit', 'equipment', 'playstyle', 'review'] as const;
type Step = (typeof STEPS)[number];
const STEP_LABELS: Record<Step, string> = {
  identity: 'Identity',
  body: 'Body',
  face: 'Face',
  outfit: 'Outfit',
  equipment: 'Equipment',
  playstyle: 'Playstyle',
  review: 'Review',
};

const HEADWEAR_LABELS = { none: ACCESSORY_LABELS.none, cap: ACCESSORY_LABELS.cap, headband: ACCESSORY_LABELS.headband };

function startingLook(): { color: string; avatar: Avatar } {
  return {
    color: SHIRT_COLORS[1],
    avatar: { ...DEFAULT_AVATAR, character: 'custom', racketModel: 'club' },
  };
}

export type CreatorResult = { identity: Identity; playstyle: Playstyle; color: string; avatar: Avatar };

export function CreatorScreen(props: {
  onCancel: () => void;
  onCreate: (result: CreatorResult) => void;
  /** An existing career will be replaced: say so before starting. */
  replacing: boolean;
}): React.ReactElement {
  const [step, setStep] = useState<Step>('identity');
  const [identity, setIdentity] = useState<Identity>({
    firstName: '',
    lastName: '',
    nickname: '',
    nationality: 'GB',
    age: 18,
  });
  const [look, setLook] = useState(startingLook);
  const [playstyle, setPlaystyle] = useState<Playstyle>('all-court');
  const [confirmReplace, setConfirmReplace] = useState(false);

  const index = STEPS.indexOf(step);
  const nameOk = identity.firstName.trim().length > 0;
  const avatar = look.avatar;
  const set = (change: Partial<Avatar>) => setLook((l) => ({ ...l, avatar: { ...l.avatar, ...change } }));
  const setId = (change: Partial<Identity>) => setIdentity((i) => ({ ...i, ...change }));

  const go = (next: Step) => {
    playUiClick();
    setStep(next);
  };
  const canLeave = (s: Step) => s !== 'identity' || nameOk;

  const start = () => {
    if (props.replacing && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    playUiClick();
    props.onCreate({ identity, playstyle, color: look.color, avatar: look.avatar });
  };

  const sortedNations = useMemo(() => [...NATIONALITIES].sort((a, b) => a.name.localeCompare(b.name)), []);

  let panel: React.ReactNode;
  switch (step) {
    case 'identity':
      panel = (
        <>
          <div className="cr-row2">
            <label className="cr-field">
              <span className="cr-label">First name *</span>
              <input
                className="cr-input"
                value={identity.firstName}
                maxLength={16}
                autoFocus
                placeholder="Required"
                onChange={(e) => setId({ firstName: e.target.value })}
              />
            </label>
            <label className="cr-field">
              <span className="cr-label">Last name</span>
              <input
                className="cr-input"
                value={identity.lastName}
                maxLength={18}
                onChange={(e) => setId({ lastName: e.target.value })}
              />
            </label>
          </div>
          <label className="cr-field">
            <span className="cr-label">Nickname</span>
            <input
              className="cr-input"
              value={identity.nickname}
              maxLength={18}
              placeholder="What the crowd will call you"
              onChange={(e) => setId({ nickname: e.target.value })}
            />
          </label>
          <div className="cr-row2">
            <label className="cr-field">
              <span className="cr-label">Nationality</span>
              <select
                className="cr-input"
                value={identity.nationality}
                onChange={(e) => setId({ nationality: e.target.value })}
              >
                {sortedNations.map((n) => (
                  <option key={n.code} value={n.code}>
                    {n.flag} {n.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="cr-field">
              <span className="cr-label">Age</span>
              <input
                className="cr-input"
                type="number"
                min={MIN_AGE}
                max={MAX_AGE}
                value={identity.age}
                onChange={(e) => {
                  const n = Math.round(Number(e.target.value));
                  if (Number.isFinite(n)) setId({ age: Math.max(MIN_AGE, Math.min(MAX_AGE, n)) });
                }}
              />
            </label>
          </div>
          {!nameOk && <p className="cr-note">Your player needs a first name before you go on.</p>}
        </>
      );
      break;
    case 'body':
      panel = (
        <>
          <Slider label="Height" low="Short" high="Tall" value={avatar.height} onChange={(height) => set({ height })} />
          <Slider label="Build" low="Slim" high="Broad" value={avatar.build} onChange={(build) => set({ build })} />
          <Slider label="Upper body" low="Lean" high="Strong" value={avatar.upper} onChange={(upper) => set({ upper })} />
          <Slider label="Head size" low="Small" high="Large" value={avatar.headSize} onChange={(headSize) => set({ headSize })} />
          <Swatches label="Skin tone" colors={SKIN_TONES} value={avatar.skin} onPick={(skin) => set({ skin })} />
          <p className="cr-note">Body shape is only for looks: your attributes decide how you play.</p>
        </>
      );
      break;
    case 'face':
      panel = (
        <>
          <Chips label="Expression" options={FACES} labels={FACE_LABELS} value={avatar.face} onPick={(face) => set({ face })} />
          <Swatches label="Eye colour" colors={EYE_COLORS} value={avatar.eyes} onPick={(eyes) => set({ eyes })} />
          <Chips label="Hair" options={HAIR_STYLES} labels={HAIR_STYLE_LABELS} value={avatar.hairStyle} onPick={(hairStyle) => set({ hairStyle })} />
          <Swatches label="Hair colour" colors={HAIR_COLORS} value={avatar.hairColor} onPick={(hairColor) => set({ hairColor })} />
          <Chips label="Facial hair" options={FACIAL_HAIR} labels={FACIAL_HAIR_LABELS} value={avatar.facialHair} onPick={(facialHair) => set({ facialHair })} />
        </>
      );
      break;
    case 'outfit':
      panel = (
        <>
          <Swatches label="Shirt" colors={SHIRT_COLORS} value={look.color} onPick={(color) => setLook((l) => ({ ...l, color }))} />
          <Chips label="Shirt design" options={SHIRT_DESIGNS} labels={SHIRT_DESIGN_LABELS} value={avatar.shirtDesign} onPick={(shirtDesign) => set({ shirtDesign })} />
          {avatar.shirtDesign !== 'plain' && (
            <Swatches label="Design colour" colors={ACCENT_COLORS} value={avatar.shirtAccent} onPick={(shirtAccent) => set({ shirtAccent })} />
          )}
          <Swatches label="Shorts" colors={SHORTS_COLORS} value={avatar.shorts} onPick={(shorts) => set({ shorts })} />
          <Swatches label="Socks" colors={SOCK_COLORS} value={avatar.socks} onPick={(socks) => set({ socks })} />
          <Swatches label="Shoes" colors={SHOE_COLORS} value={avatar.shoes} onPick={(shoes) => set({ shoes })} />
          <Swatches label="Warm-up jacket" colors={JACKET_COLORS} value={avatar.jacket} noneLabel="No jacket" onPick={(jacket) => set({ jacket })} />
          <Chips label="Headwear" options={HEADWEAR} labels={HEADWEAR_LABELS} value={avatar.accessory === 'wristbands' ? 'none' : avatar.accessory} onPick={(accessory) => set({ accessory })} />
          <fieldset className="cr-field">
            <legend className="cr-label">Wristbands</legend>
            <div className="cr-chips">
              <button type="button" className={avatar.wristbands ? 'cr-chip is-on' : 'cr-chip'} aria-pressed={avatar.wristbands} onClick={() => set({ wristbands: !avatar.wristbands })}>
                {avatar.wristbands ? 'On' : 'Off'}
              </button>
            </div>
          </fieldset>
        </>
      );
      break;
    case 'equipment': {
      const racket = item('racket-club');
      panel = (
        <>
          <div className="cr-card">
            <span className="cr-card-kicker">Your first racket</span>
            <span className="cr-card-title">{racket?.label}</span>
            <span className="cr-muted">{racket?.blurb} Better frames come from the pro shop and from winning.</span>
          </div>
          <Swatches label="Racket colour" colors={RACKET_COLORS} value={avatar.racket} onPick={(r) => set({ racket: r })} />
          <Swatches label="Grip colour" colors={GRIP_COLORS} value={avatar.grip} onPick={(grip) => set({ grip })} />
        </>
      );
      break;
    }
    case 'playstyle':
      panel = (
        <>
          <div className="cr-styles">
            {PLAYSTYLES.map((p) => (
              <button
                key={p}
                type="button"
                className={p === playstyle ? 'cr-style is-on' : 'cr-style'}
                aria-pressed={p === playstyle}
                onClick={() => setPlaystyle(p)}
              >
                <span className="cr-card-title">{PLAYSTYLE_INFO[p].label}</span>
                <span className="cr-muted">{PLAYSTYLE_INFO[p].blurb}</span>
              </button>
            ))}
          </div>
          <p className="cr-label">Starting attributes</p>
          <AttributeBars attributes={PLAYSTYLE_INFO[playstyle].start} compact />
        </>
      );
      break;
    case 'review': {
      const nation = nationality(identity.nationality);
      panel = (
        <>
          <div className="cr-review">
            <p className="cr-review-name">
              {identity.firstName || 'Rookie'} {identity.lastName}
            </p>
            {identity.nickname && <p className="cr-review-nick">&ldquo;{identity.nickname}&rdquo;</p>}
            <p className="cr-muted">
              {nation.flag} {nation.name} · Age {identity.age} · {PLAYSTYLE_INFO[playstyle].label}
            </p>
          </div>
          <AttributeBars attributes={PLAYSTYLE_INFO[playstyle].start} compact />
          <p className="cr-note">
            You start at level 1 on the amateur circuit with 150 credits and the club racket. Win matches to earn XP,
            development points and new players for your collection.
          </p>
          {confirmReplace && (
            <p className="cr-warning" role="alert">
              This replaces your current career. Its progress cannot be brought back. Press Start career again to
              confirm.
            </p>
          )}
        </>
      );
      break;
    }
  }

  return (
    <div className="cr-screen">
      <header className="cr-top">
        <button type="button" className="cr-back" onClick={props.onCancel}>
          ← Back
        </button>
        <h1 className="cr-title">New career</h1>
        <ol className="cr-steps" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                className={`cr-step ${s === step ? 'is-on' : ''} ${i < index ? 'is-done' : ''}`}
                aria-current={s === step ? 'step' : undefined}
                // Jumping ahead still needs a name first.
                disabled={i > index && !nameOk}
                onClick={() => go(s)}
              >
                <span className="cr-step-num">{i + 1}</span>
                {STEP_LABELS[s]}
              </button>
            </li>
          ))}
        </ol>
      </header>

      <div className="cr-body">
        <AvatarPreview
          color={look.color}
          avatar={avatar}
          className="cr-preview"
          key={step === 'face' ? 'face' : 'body'}
          initial={step === 'face' ? 'face' : 'front'}
        />
        <section className="cr-panel" aria-labelledby="cr-step-title">
          <h2 id="cr-step-title" className="cr-panel-title">
            {STEP_LABELS[step]}
          </h2>
          <div className="cr-panel-body">{panel}</div>
          <div className="cr-nav">
            {index > 0 ? (
              <button type="button" className="cr-btn cr-btn-ghost" onClick={() => go(STEPS[index - 1])}>
                Previous
              </button>
            ) : (
              <span />
            )}
            {(step === 'body' || step === 'face' || step === 'outfit') && (
              <button
                type="button"
                className="cr-btn cr-btn-ghost"
                onClick={() => {
                  const r = randomLook();
                  setLook({ color: r.color, avatar: { ...r.avatar, racketModel: 'club' } });
                }}
              >
                Randomize look
              </button>
            )}
            {step === 'review' ? (
              <button type="button" className="cr-btn cr-btn-lime" onClick={start} disabled={!nameOk}>
                Start career
              </button>
            ) : (
              <button
                type="button"
                className="cr-btn cr-btn-lime"
                disabled={!canLeave(step)}
                onClick={() => go(STEPS[index + 1])}
              >
                Next
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
