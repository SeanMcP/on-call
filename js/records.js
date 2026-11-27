// Personal records: the fastest solo clear of each level at each speed, kept on this device.

import { SPEEDS, MAX_LEVEL } from './engine.js';

const STORE_KEY = 'on-call-records-v1';
// Best times that were also clean clears (no code left), as a list of keys. Kept apart from
// the times so saves from before this existed load unchanged.
const CLEAN_KEY = 'on-call-clean-v1';

/** "1:23.4" with places=1, "1:23.45" with places=2. Rounds down, so a time never shows better than it was. */
export function formatTime(ms, places = 2) {
  const unit = 10 ** places;
  const ticks = Math.floor((Math.min(Math.max(0, ms), 6_000_000 - 1) / 1000) * unit); // tops out at 99:59.99
  const minutes = Math.floor(ticks / (60 * unit));
  const seconds = Math.floor(ticks / unit) % 60;
  const frac = String(ticks % unit).padStart(places, '0');
  return `${minutes}:${String(seconds).padStart(2, '0')}${places ? `.${frac}` : ''}`;
}

const keyOf = (level, speed) => `${level}-${SPEEDS[speed].id}`;

/** `storage` is anything with getItem/setItem/removeItem (localStorage, or a stand-in for tests). */
export function createRecords(storage) {
  let best = {};
  let clean = new Set();
  try {
    const saved = JSON.parse(storage.getItem(STORE_KEY));
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (let speed = 0; speed < SPEEDS.length; speed++) {
        const ms = saved?.[keyOf(level, speed)];
        if (Number.isFinite(ms) && ms > 0) best[keyOf(level, speed)] = ms;
      }
    }
  } catch {
    // nothing saved yet, or storage is unavailable
  }
  try {
    const saved = JSON.parse(storage.getItem(CLEAN_KEY));
    if (Array.isArray(saved)) clean = new Set(saved.filter((key) => key in best));
  } catch {
    // as above
  }

  const save = () => {
    try {
      storage.setItem(STORE_KEY, JSON.stringify(best));
      storage.setItem(CLEAN_KEY, JSON.stringify([...clean]));
    } catch {
      // private window etc.: records last until the page closes
    }
  };

  return {
    /** Best time in ms, or null if this level and speed has never been cleared. */
    get: (level, speed) => best[keyOf(level, speed)] ?? null,

    /** True if the best time for this level and speed was a clean clear (no code left). */
    clean: (level, speed) => clean.has(keyOf(level, speed)),

    /**
     * Record a clear; `isClean` when it left no code in the well.
     * Returns { record, previous }: whether it beat the old best, and what that was.
     */
    submit(level, speed, ms, isClean = false) {
      const key = keyOf(level, speed);
      const previous = best[key] ?? null;
      const record = previous === null || ms < previous;
      if (record) {
        best[key] = ms;
        if (isClean) clean.add(key);
        else clean.delete(key);
        save();
      }
      return { record, previous };
    },

    get empty() {
      return Object.keys(best).length === 0;
    },

    clear() {
      best = {};
      clean = new Set();
      try {
        storage.removeItem(STORE_KEY);
        storage.removeItem(CLEAN_KEY);
      } catch {
        // nothing to remove
      }
    },
  };
}
