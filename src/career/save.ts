/**
 * Saving and loading careers.
 *
 * The career being played is saved by itself, written twice: the main key and a
 * backup of the previous good save. Beside it are three slots the player saves
 * to and loads from by hand. Loading tries the main copy,
 * then the backup, and repairs whatever it finds through `sanitizeCareer`, so a
 * corrupted or half-written save never locks the player out of their career.
 *
 * Storage is injected so node checks can run against an in-memory map.
 */

import { sanitizeCareer } from './career';
import type { Career } from './career';

export const SAVE_KEY = 'maxtennis.career.v1';
export const BACKUP_KEY = 'maxtennis.career.v1.backup';

export const SLOTS = [1, 2, 3] as const;
const slotKey = (slot: number) => `maxtennis.career.slot.${slot}`;

export type KeyValueStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type LoadResult =
  | { status: 'none' }
  | { status: 'ok'; career: Career }
  /** The main save was unreadable and the backup was used. */
  | { status: 'recovered'; career: Career }
  /** Both copies were unreadable. */
  | { status: 'corrupt' };

export function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function browserStorage(): KeyValueStorage {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Storage can be blocked (private mode, sandboxed iframes).
  }
  return memoryStorage();
}

function parse(text: string | null): Career | null {
  if (!text) return null;
  try {
    return sanitizeCareer(JSON.parse(text));
  } catch {
    return null;
  }
}

export class SaveManager {
  private readonly storage: KeyValueStorage;

  constructor(storage: KeyValueStorage = browserStorage()) {
    this.storage = storage;
  }

  hasSave(): boolean {
    return this.storage.getItem(SAVE_KEY) !== null || this.storage.getItem(BACKUP_KEY) !== null;
  }

  load(): LoadResult {
    const main = this.storage.getItem(SAVE_KEY);
    const backup = this.storage.getItem(BACKUP_KEY);
    if (main === null && backup === null) return { status: 'none' };
    const fromMain = parse(main);
    if (fromMain) return { status: 'ok', career: fromMain };
    const fromBackup = parse(backup);
    if (fromBackup) {
      // Heal the main copy so the next load is clean.
      this.write(SAVE_KEY, fromBackup);
      return { status: 'recovered', career: fromBackup };
    }
    return { status: 'corrupt' };
  }

  /** Save; the previous good save becomes the backup. Returns false if storage refused. */
  save(career: Career): boolean {
    const previous = this.storage.getItem(SAVE_KEY);
    if (previous && parse(previous)) {
      try {
        this.storage.setItem(BACKUP_KEY, previous);
      } catch {
        // A full disk must not stop the main save from being attempted.
      }
    }
    return this.write(SAVE_KEY, { ...career, updatedAt: new Date().toISOString() });
  }

  delete(): void {
    this.storage.removeItem(SAVE_KEY);
    this.storage.removeItem(BACKUP_KEY);
  }

  /** The careers in the hand-saved slots, in order; null for an empty or unreadable one. */
  slots(): (Career | null)[] {
    return SLOTS.map((slot) => parse(this.storage.getItem(slotKey(slot))));
  }

  saveSlot(slot: number, career: Career): boolean {
    return this.write(slotKey(slot), { ...career, updatedAt: new Date().toISOString() });
  }

  deleteSlot(slot: number): void {
    this.storage.removeItem(slotKey(slot));
  }

  private write(key: string, career: Career): boolean {
    try {
      this.storage.setItem(key, JSON.stringify(career));
      return true;
    } catch {
      return false;
    }
  }
}
