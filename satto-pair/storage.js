'use strict';

// Keep the existing keys so saved rosters from earlier versions still work.
const SattoStorage = (() => {
  const keys = {
    state: 'zurukichi-group-v2',
    prefs: 'zurukichi-group-display-v1',
    roster: 'zurukichi-local-roster-v1'
  };
  function read(storage, key) {
    try {
      const value = JSON.parse(storage.getItem(key));
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  function load(storage) {
    try { storage ??= globalThis.localStorage; } catch { /* Storage can be disabled. */ }
    const prefs = read(storage, keys.prefs);
    // Also ignore data left by older versions when saving was turned off.
    if (prefs.keepLocal === false) return { remember: false, prefs: {}, state: {}, roster: null };
    const state = read(storage, keys.state), savedRoster = read(storage, keys.roster);
    const roster = Array.isArray(savedRoster.names) && Array.isArray(savedRoster.gender)
      ? savedRoster
      : state.remember && Array.isArray(state.names)
        ? { names: state.names, gender: Array.isArray(state.gender) ? state.gender : [] }
        : null;
    return { remember: true, prefs, state, roster };
  }
  function save({ remember, prefs, state, roster }, storage) {
    try {
      storage ??= globalThis.localStorage;
      if (!remember) {
        // Remember only the opt-out, never the current class or grouping options.
        // Write this first so a partial failure cannot restore an old roster.
        storage.setItem(keys.prefs, JSON.stringify({ keepLocal: false }));
        storage.removeItem(keys.state);
        storage.removeItem(keys.roster);
      } else {
        storage.setItem(keys.state, JSON.stringify({ ...state, rosterVersion: 1, remember: true }));
        if (roster.names.some(Boolean) || roster.gender.some(Boolean)) {
          storage.setItem(keys.roster, JSON.stringify(roster));
        } else storage.removeItem(keys.roster);
        storage.setItem(keys.prefs, JSON.stringify({ ...prefs, keepLocal: true }));
      }
      return true;
    } catch { return false; }
  }
  return { load, save, keys };
})();
if (typeof module !== 'undefined') module.exports = SattoStorage;
