/**
 * Save games: three slots beside the career's own autosave. Saving copies the
 * career as it is now into a slot; loading brings a slot back.
 */

import { useState } from 'react';
import type React from 'react';

import { displayName } from '../../career/career';
import { SLOTS } from '../../career/save';
import { useCareer } from '../../career/useCareer';
import { playUiClick } from '../../audio/sfx';

const when = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

type Ask = { slot: number; what: 'save' | 'load' | 'delete' };

export function SaveGames(props: { onLoaded?: () => void }): React.ReactElement {
  const career = useCareer((s) => s.career);
  const slots = useCareer((s) => s.slots);
  const saveSlot = useCareer((s) => s.saveSlot);
  const loadSlot = useCareer((s) => s.loadSlot);
  const deleteSlot = useCareer((s) => s.deleteSlot);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [note, setNote] = useState('');

  const run = ({ slot, what }: Ask) => {
    playUiClick();
    setAsk(null);
    if (what === 'save') setNote(saveSlot(slot) ? `Saved in slot ${slot}.` : 'This browser refused to save.');
    else if (what === 'delete') {
      deleteSlot(slot);
      setNote(`Slot ${slot} is empty.`);
    } else if (loadSlot(slot)) {
      setNote(`Loaded slot ${slot}.`);
      props.onLoaded?.();
    } else setNote('That save could not be read.');
  };
  /** Anything that would overwrite or remove a career asks first. */
  const start = (next: Ask) => {
    const replaces = next.what === 'save' ? slots[next.slot - 1] !== null : next.what === 'load' ? career !== null : true;
    if (replaces) setAsk(next);
    else run(next);
  };

  return (
    <div className="sg">
      {SLOTS.map((slot) => {
        const saved = slots[slot - 1];
        const asking = ask?.slot === slot ? ask : null;
        return (
          <div key={slot} className="sg-slot">
            <div className="sg-text">
              <span className="sg-name">{saved ? displayName(saved) : `Slot ${slot}: empty`}</span>
              {saved && (
                <span className="sg-meta">
                  Slot {slot} · Level {saved.level} · Day {saved.world.day} · {saved.record.wins}–{saved.record.losses} · {when(saved.updatedAt)}
                </span>
              )}
            </div>
            {asking ? (
              <div className="sg-actions" role="alert">
                <span className="sg-ask">
                  {asking.what === 'save' ? 'Replace this save?' : asking.what === 'delete' ? 'Delete this save?' : 'Replace your current career?'}
                </span>
                <button type="button" className="sg-btn is-danger" onClick={() => run(asking)}>Yes</button>
                <button type="button" className="sg-btn" onClick={() => setAsk(null)}>No</button>
              </div>
            ) : (
              <div className="sg-actions">
                {career && <button type="button" className="sg-btn is-main" onClick={() => start({ slot, what: 'save' })}>Save here</button>}
                {saved && <button type="button" className="sg-btn" onClick={() => start({ slot, what: 'load' })}>Load</button>}
                {saved && <button type="button" className="sg-btn" aria-label={`Delete slot ${slot}`} onClick={() => start({ slot, what: 'delete' })}>Delete</button>}
              </div>
            )}
          </div>
        );
      })}
      <p className="sg-note" role="status">{note || 'Your career also saves itself after every change.'}</p>
    </div>
  );
}
