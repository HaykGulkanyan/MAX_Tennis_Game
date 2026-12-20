/**
 * Small controls shared by the career screens: colour swatches, choice chips,
 * sliders, attribute bars and the XP bar.
 */

import type React from 'react';

import { ATTRIBUTE_KEYS } from '../../game/rules';
import type { AttributeKey, Attributes } from '../../game/rules';
import { ATTRIBUTE_LABELS, attributeTone } from './labels';


export function Swatches(props: {
  label: string;
  colors: readonly string[];
  value: string;
  onPick: (color: string) => void;
  /** Label for the '' colour, if the list has one (e.g. "No jacket"). */
  noneLabel?: string;
}): React.ReactElement {
  return (
    <fieldset className="cr-field">
      <legend className="cr-label">{props.label}</legend>
      <div className="cr-swatches">
        {props.colors.map((color) => {
          const on = props.value.toLowerCase() === color.toLowerCase();
          const none = color === '';
          return (
            <button
              key={color || 'none'}
              type="button"
              className={`cr-swatch ${on ? 'is-on' : ''} ${none ? 'cr-swatch-none' : ''}`}
              style={none ? undefined : { backgroundColor: color }}
              aria-label={none ? props.noneLabel ?? 'None' : `${props.label} ${color}`}
              aria-pressed={on}
              onClick={() => props.onPick(color)}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

export function Chips<T extends string>(props: {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onPick: (value: T) => void;
}): React.ReactElement {
  return (
    <fieldset className="cr-field">
      <legend className="cr-label">{props.label}</legend>
      <div className="cr-chips">
        {props.options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={props.value === option}
            className={props.value === option ? 'cr-chip is-on' : 'cr-chip'}
            onClick={() => props.onPick(option)}
          >
            {props.labels[option]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** A -1..1 body slider, shown as a word at each end. */
export function Slider(props: {
  label: string;
  low: string;
  high: string;
  value: number;
  onChange: (value: number) => void;
}): React.ReactElement {
  return (
    <label className="cr-field cr-slider">
      <span className="cr-label">{props.label}</span>
      <span className="cr-slider-row">
        <span className="cr-slider-end">{props.low}</span>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={props.value}
          onChange={(e) => props.onChange(Number(e.target.value))}
        />
        <span className="cr-slider-end">{props.high}</span>
      </span>
    </label>
  );
}


export function AttributeBars(props: {
  attributes: Attributes;
  /** Bonuses to show as a lighter extension (racket). */
  bonus?: Partial<Attributes>;
  /** Per-attribute control at the end of the row (upgrade buttons). */
  action?: (key: AttributeKey) => React.ReactNode;
  compact?: boolean;
}): React.ReactElement {
  return (
    <ul className={`cr-attrs ${props.compact ? 'cr-attrs-compact' : ''}`}>
      {ATTRIBUTE_KEYS.map((key) => {
        const value = props.attributes[key];
        const bonus = props.bonus?.[key] ?? 0;
        return (
          <li key={key} className="cr-attr">
            <span className="cr-attr-name">{ATTRIBUTE_LABELS[key]}</span>
            <span className="cr-attr-track" aria-hidden="true">
              <span className={`cr-attr-fill tone-${attributeTone(value)}`} style={{ width: `${value}%` }} />
              {bonus > 0 && <span className="cr-attr-bonus" style={{ left: `${value}%`, width: `${bonus}%` }} />}
            </span>
            <span className="cr-attr-value">
              {value}
              {bonus !== 0 && <span className={bonus > 0 ? 'cr-plus' : 'cr-minus'}>{bonus > 0 ? `+${bonus}` : bonus}</span>}
            </span>
            {props.action?.(key)}
          </li>
        );
      })}
    </ul>
  );
}

export function XpBar(props: { level: number; xp: number; need: number; className?: string }): React.ReactElement {
  const pct = props.need > 0 ? Math.min(100, (props.xp / props.need) * 100) : 100;
  return (
    <div className={`cr-xp ${props.className ?? ''}`}>
      <span className="cr-xp-level">LV {props.level}</span>
      <span className="cr-xp-track" role="progressbar" aria-valuemin={0} aria-valuemax={props.need} aria-valuenow={props.xp} aria-label="Experience">
        <span className="cr-xp-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="cr-xp-num">
        {props.xp} / {props.need} XP
      </span>
    </div>
  );
}
