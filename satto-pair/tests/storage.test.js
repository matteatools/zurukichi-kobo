'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, save, keys } = require('../storage.js');
const { groupRoster } = require('../solver.js');

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}
const classSettings = () => ({
  remember: true,
  prefs: { numberCount: 4, party: 'large', policy: 'balanced', genderColor: true, rosterOn: true, remainderTeam: true, avoidHistory: true },
  state: { blocked: [[1, 2]], together: [[1, 3]], forced: [1], auto: true, teamHistory: {rounds:2,pairs:{'1:3':2,'2:4':1}} },
  roster: { names: ['あおい', 'ひなた', 'ゆう', 'そら'], gender: ['boy', 'girl', 'boy', 'girl'] }
});

test('保存オンなら名簿とすべての設定を次回に引き継ぐ', () => {
  const storage = memoryStorage(), snapshot = classSettings();
  assert.equal(save(snapshot, storage), true);
  const restored = load(storage);
  assert.deepEqual(restored.roster, snapshot.roster);
  assert.deepEqual(restored.prefs, { ...snapshot.prefs, keepLocal: true });
  assert.deepEqual(restored.state, { ...snapshot.state, rosterVersion: 1, remember: true });
});

test('保存オフ後の再起動で男女設定だけが残って組めなくなる不具合を防ぐ', () => {
  const storage = memoryStorage(), snapshot = classSettings();
  save(snapshot, storage);
  save({ ...snapshot, remember: false }, storage);
  assert.equal(storage.getItem(keys.roster), null);
  assert.equal(storage.getItem(keys.state), null);
  assert.deepEqual(JSON.parse(storage.getItem(keys.prefs)), { keepLocal: false });
  const restored = load(storage);
  assert.equal(restored.remember, false);
  assert.deepEqual(restored.prefs, {});
  assert.deepEqual(restored.state, {});
  assert.equal(restored.roster, null);
  assert.equal(groupRoster([1, 2, 3, 4], 2, [], {}, restored.prefs.policy ?? 'random', []).status, 'ok');
  // Current-session data remains usable even though it is no longer persisted.
  assert.equal(snapshot.prefs.policy, 'balanced');
  assert.equal(snapshot.roster.names.length, 4);
});

test('旧版の保存オフデータに名簿や条件が残っていても復元しない', () => {
  const storage = memoryStorage();
  save(classSettings(), storage);
  storage.setItem(keys.prefs, JSON.stringify({ ...classSettings().prefs, keepLocal: false }));
  assert.deepEqual(load(storage), { remember: false, prefs: {}, state: {}, roster: null });
});

test('保存オフのまま設定を変更しても、選択肢や名簿を再保存しない', () => {
  const storage = memoryStorage(), snapshot = classSettings();
  snapshot.remember = false;
  for (const policy of ['random', 'balanced', 'separate']) {
    snapshot.prefs.policy = policy;
    assert.equal(save(snapshot, storage), true);
    assert.deepEqual(JSON.parse(storage.getItem(keys.prefs)), { keepLocal: false });
    assert.equal(storage.getItem(keys.roster), null);
  }
});

test('保存を再びオンにすると、その時点の名簿と条件を引き継ぐ', () => {
  const storage = memoryStorage(), snapshot = classSettings();
  save({ ...snapshot, remember: false }, storage);
  snapshot.prefs.policy = 'separate';
  save(snapshot, storage);
  assert.equal(load(storage).prefs.policy, 'separate');
  assert.deepEqual(load(storage).roster, snapshot.roster);
});

test('旧形式の名簿と条件を読み込める', () => {
  const storage = memoryStorage();
  storage.setItem(keys.state, JSON.stringify({ remember: true, names: ['あおい', 'そら'], blocked: [[1, 2]] }));
  assert.deepEqual(load(storage).roster, { names: ['あおい', 'そら'], gender: [] });
  assert.deepEqual(load(storage).state.blocked, [[1, 2]]);
});

test('空にした名簿が次回に復活しない', () => {
  const storage = memoryStorage(), snapshot = classSettings();
  save(snapshot, storage);
  save({ ...snapshot, roster: { names: ['', ''], gender: ['', ''] } }, storage);
  assert.equal(load(storage).roster, null);
});

test('壊れたデータやストレージ制限でも起動できる', () => {
  const storage = memoryStorage();
  for (const key of Object.values(keys)) storage.setItem(key, '{bad json');
  assert.deepEqual(load(storage), { remember: true, prefs: {}, state: {}, roster: null });
  const denied = { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } };
  assert.equal(load(denied).roster, null);
  assert.equal(save(classSettings(), denied), false);
});

test('保存オフの削除が途中で失敗しても、次回に名簿を復元しない', () => {
  const storage = memoryStorage();
  save(classSettings(), storage);
  storage.removeItem = () => { throw Error('denied'); };
  assert.equal(save({ ...classSettings(), remember: false }, storage), false);
  assert.equal(load(storage).remember, false);
  assert.equal(load(storage).roster, null);
});
