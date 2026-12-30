/** The pause menu of a match. Online there is no pausing, only leaving. */

import { useEffect, useRef } from 'react';
import type React from 'react';

export function PauseMenu(props: {
  online: boolean;
  /** Matches against the computer can be saved; practice has nothing to save. */
  canSave: boolean;
  /** The browser refused to save. */
  failed: boolean;
  onResume: () => void;
  onSave: () => void;
  onLeave: () => void;
}): React.ReactElement {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    // Presses stop here, so closing the menu is not also a shot.
    <div className="pm" role="dialog" aria-modal="true" aria-labelledby="pm-title" onMouseDown={(e) => e.stopPropagation()}>
      <div className="pm-card">
        <h2 id="pm-title" className="pm-title">{props.online ? 'Menu' : 'Paused'}</h2>
        {props.online && <p className="pm-note">Online matches keep going while this is open.</p>}
        {props.failed && <p className="pm-note pm-warn" role="alert">This browser refused to save the match.</p>}
        <button ref={first} type="button" className="pm-btn pm-main" onClick={props.onResume}>
          {props.online ? 'Back to the match' : 'Resume'}
        </button>
        {props.canSave && (
          <button type="button" className="pm-btn" onClick={props.onSave}>
            Save and leave
          </button>
        )}
        <button type="button" className="pm-btn pm-quiet" onClick={props.onLeave}>
          {props.canSave ? 'Leave without saving' : 'Leave'}
        </button>
        {props.canSave && <p className="pm-note">You come back to the last point played, with the same score.</p>}
      </div>
    </div>
  );
}
