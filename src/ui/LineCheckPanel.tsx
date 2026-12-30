/** The words over the bird's-eye line check: what is being checked, then the call. */

import type React from 'react';

import { LINE_REACH } from '../game/lineCall';
import type { LineCall } from '../game/types';

function distance(metres: number): string {
  const cm = Math.max(1, Math.round(Math.abs(metres) * 100));
  return cm >= 100 ? `${(cm / 100).toFixed(1)} m` : `${cm} cm`;
}

/** From just touching the near edge of a line to just leaving its far edge. */
const TOUCHING = 2 * LINE_REACH;

/** How to read the call: "6 cm past the baseline", "touching the sideline". */
export function describeCall(call: LineCall): string {
  if (call.out) return `${distance(call.margin)} past the ${call.line}`;
  // A ball further in than its own width does not touch the line at all.
  return call.margin > -TOUCHING ? `Touching the ${call.line}` : `${distance(call.margin + TOUCHING)} inside the ${call.line}`;
}

export function LineCheckPanel(props: { call: LineCall; onSkip?: () => void }): React.ReactElement {
  const { call } = props;
  return (
    <div className="lc" role="status">
      <p className="lc-title">Line check</p>
      <div className={`lc-verdict ${call.out ? 'is-out' : 'is-in'}`}>
        <span className="lc-call">{call.out ? 'Out' : 'In'}</span>
        <span className="lc-gap">{describeCall(call)}</span>
      </div>
      {props.onSkip && (
        <button type="button" className="lc-skip" onMouseDown={(e) => e.stopPropagation()} onClick={props.onSkip}>
          Skip <kbd>B</kbd>
        </button>
      )}
    </div>
  );
}
