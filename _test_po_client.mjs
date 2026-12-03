/* Offline smoke test for client.js (the browser bundle).
 * Captures the module definition from window.__ModuleLoader__, evaluates the
 * factory with minimal react stubs, then checks the exported contract and the
 * panel placement math.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync('client.js', 'utf8');

let definition = null;
globalThis.window = {
  __ModuleLoader__: { load(value) { definition = value; } },
  addEventListener() {},
  removeEventListener() {},
  setTimeout: globalThis.setTimeout,
  requestAnimationFrame: (run) => globalThis.setTimeout(run, 0),
};
const fakeElement = () => ({
  textContent: '',
  hidden: false,
  style: {},
  dataset: {},
  classList: { add() {}, remove() {}, contains: () => false },
  setAttribute() {},
  getAttribute: () => null,
  appendChild() {},
  insertBefore() {},
  removeChild() {},
  remove() {},
  addEventListener() {},
  removeEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
  focus() {},
  closest: () => null,
});
globalThis.document = {
  head: { appendChild() {}, append() {} },
  body: fakeElement(),
  createElement() {
    return fakeElement();
  },
  createElementNS() {
    return fakeElement();
  },
  addEventListener() {},
  removeEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
};
try {
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN', languages: ['zh-CN'] }, configurable: true });
} catch {
  // Node's own navigator is fine for the smoke test.
}
globalThis.MutationObserver = class {
  observe() {}
  disconnect() {}
};
globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, text: 'x' }) });

// eslint-disable-next-line no-new-func
new Function(source)();

assert.ok(definition, 'module loader was never called');
assert.equal(definition.id, 'dsh-prompt-optimizer-button');

const reactStub = {
  createElement: (...args) => ({ type: args[0] }),
  Fragment: Symbol('Fragment'),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect() {},
  useLayoutEffect() {},
  useRef: () => ({ current: null }),
  useMemo: (run) => run(),
  useCallback: (run) => run,
};
const requireStub = (id) => {
  if (id === 'react') return reactStub;
  if (id === 'react-dom') return { createPortal: (node) => node, flushSync: (run) => run() };
  return {};
};

const plugin = definition.factory(requireStub);
// v0.7.0 merges the rollback half into the same bundle, so the declared
// services are the union of both halves.
assert.deepEqual(
  [...plugin.inject].sort(),
  ['conversation', 'locale', 'modelDirectories', 'sessions', 'slots', 'uiConversation'],
);
assert.equal(typeof plugin.apply, 'function');
assert.equal(typeof plugin.__test.computePanelPlacement, 'function');

const { computePanelPlacement } = plugin.__test;
const placed = computePanelPlacement({ left: 500, top: 400, right: 700, bottom: 440, width: 200, height: 40 }, 1200, 800);
assert.ok(placed.width <= 1176, 'panel should clamp to viewport width');
assert.ok(placed.left >= 12, 'panel should keep a left margin');
const above = computePanelPlacement({ left: 500, top: 400, bottom: 440, width: 200, height: 40 }, 1200, 800);
assert.ok(above.bottom > 0, 'panel should flip above when there is room');
const below = computePanelPlacement({ left: 500, top: 100, bottom: 140, width: 200, height: 40 }, 1200, 800);
assert.ok(below.top > 0, 'panel should flip below when the button is near the top');
console.log('panel placement:', JSON.stringify({ above, below }));

const slotted = [];
const ctx = {
  effect: (run) => run(),
  locale: { register() {} },
  slots: {
    inject(name, callback) {
      callback();
    },
    register(options, component) {
      slotted.push({ options, component });
      return () => {};
    },
  },
};
plugin.apply(ctx);
assert.equal(slotted.length, 1);
assert.equal(slotted[0].options.id, 'prompt-optimizer-button');
assert.equal(slotted[0].options.order, 100);
assert.equal(typeof slotted[0].component, 'function');
console.log('slot options:', JSON.stringify(slotted[0].options));

// Scenario config: custom scenarios + preset overrides + hidden presets, in localStorage.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
};
const { readScenarioConfig, writeScenarioConfig, SCENARIO_CONFIG_KEY, CUSTOM_SCENARIOS_KEY, EDITABLE_PRESETS } = plugin.__test;
assert.deepEqual(readScenarioConfig(), { custom: [], presets: {}, hidden: [] }, 'empty storage reads as defaults');
assert.deepEqual(EDITABLE_PRESETS, ['repo', 'paper', 'agent', 'daily', 'english']);
assert.equal(plugin.__test.zh['scenario.repo'], '评估');
assert.equal(plugin.__test.en['scenario.repo'], 'Evaluate');

// v1 (custom-only) storage is migrated.
store.set(CUSTOM_SCENARIOS_KEY, JSON.stringify([{ id: 'custom-1', label: '  代码审查  ', instruction: '  只补动作和验收  ' }]));
const migrated = readScenarioConfig();
assert.equal(migrated.custom.length, 1);
assert.equal(migrated.custom[0].label, '代码审查');
assert.deepEqual(migrated.presets, {});

// v2 round-trip: custom + preset override + hidden preset.
writeScenarioConfig({
  custom: [{ id: 'custom-1', label: '  代码审查  ', instruction: '  只补动作和验收  ' }],
  presets: { paper: { label: ' 投稿论文 ', instruction: ' 额外按英文期刊习惯 ' }, daily: { label: 'x', instruction: '' } },
  hidden: ['english', 'nope'],
});
const loaded = readScenarioConfig();
assert.ok(store.get(SCENARIO_CONFIG_KEY), 'config should be written to localStorage');
assert.equal(loaded.custom[0].label, '代码审查');
assert.equal(loaded.custom[0].instruction, '只补动作和验收');
assert.deepEqual(loaded.presets.paper, { label: '投稿论文', instruction: '额外按英文期刊习惯' });
assert.equal(loaded.presets.daily.label, 'x', 'rename-only preset overrides are kept');
assert.deepEqual(loaded.hidden, ['english'], 'unknown hidden ids are dropped');

// Invalid entries are dropped on read.
writeScenarioConfig({ custom: [{ id: 'x', label: '', instruction: 'y' }], presets: null, hidden: 'paper' });
assert.deepEqual(readScenarioConfig(), { custom: [], presets: {}, hidden: [] });
console.log('scenario config persistence: OK');

// Undo history: the top entry is only restorable while the draft is still the
// rewritten text, and the stack is capped.
const { pushUndoStack, topUndoEntry, UNDO_LIMIT } = plugin.__test;
assert.equal(topUndoEntry([], 'x'), null);
assert.equal(topUndoEntry(null, 'x'), null);
const one = pushUndoStack([], { before: '原稿', after: '润色稿' });
assert.equal(one.length, 1);
assert.equal(topUndoEntry(one, '润色稿').before, '原稿');
assert.equal(topUndoEntry(one, '润色稿\n'), topUndoEntry(one, '润色稿'), 'whitespace around the draft is ignored');
assert.equal(topUndoEntry(one, '润色稿 plus my edit'), null, 'edited draft hides undo');
assert.deepEqual(pushUndoStack(one, { before: '润色稿', after: '' }), one, 'empty rewrite is not recorded');
let many = [];
for (let i = 0; i < UNDO_LIMIT + 5; i += 1) many = pushUndoStack(many, { before: `b${i}`, after: `a${i}` });
assert.equal(many.length, UNDO_LIMIT, 'undo stack is capped');
assert.equal(many[many.length - 1].after, `a${UNDO_LIMIT + 4}`, 'newest entry survives trimming');
console.log('undo history: OK');

// v0.5.2: undo history is persisted per session, so refresh / session switch keeps it.
const { readUndoStack, writeUndoStack, undoStorageKey, UNDO_STORAGE_PREFIX } = plugin.__test;
assert.equal(undoStorageKey(''), null);
assert.equal(undoStorageKey(undefined), null);
assert.equal(undoStorageKey('session-a'), `${UNDO_STORAGE_PREFIX}session-a`);
assert.deepEqual(readUndoStack('session-a'), [], 'empty storage reads as no history');
writeUndoStack('session-a', [
  { before: 'b1', after: 'a1' },
  { before: 'b2', after: 'a2' },
]);
assert.deepEqual(readUndoStack('session-a').length, 2);
assert.deepEqual(readUndoStack('session-a')[1], { before: 'b2', after: 'a2' });
assert.deepEqual(readUndoStack('session-b'), [], 'histories are per session');
for (let i = 0; i < UNDO_LIMIT + 4; i += 1) {
  writeUndoStack('session-a', pushUndoStack(readUndoStack('session-a'), { before: `bb${i}`, after: `aa${i}` }));
}
assert.equal(readUndoStack('session-a').length, UNDO_LIMIT, 'persisted stack is capped');
store.set(undoStorageKey('session-broken'), '{not json');
assert.deepEqual(readUndoStack('session-broken'), [], 'broken json reads as empty');
writeUndoStack('session-a', []);
assert.equal(store.has('dsh-prompt-optimizer-button:undo:session-a'), false, 'empty stack removes the key');

// v0.5.2: a highlighted range is located inside the draft (nearest occurrence wins).
const { locateSelection } = plugin.__test;
assert.deepEqual(locateSelection('hello world', 'world', 6), { start: 6, end: 11 });
assert.deepEqual(locateSelection('a x a y a', 'a', 4), { start: 4, end: 5 }, 'nearest occurrence wins');
assert.equal(locateSelection('abc', 'zzz', 0), null);
assert.equal(locateSelection('abc', '   ', 0), null);
console.log('undo persistence + selection: OK');

// v0.5.3: attached files are chips, not text. They are masked out of the model
// input, rebuilt at their new offsets, and restored by undo.
const { readOccurrences, maskChipSpans, restoreChipSpans } = plugin.__test;
const draftWithFiles = '比较 @data/a.csv 和 @"data/b c.csv" 的差异';
const firstChip = '@data/a.csv';
const secondChip = '@"data/b c.csv"';
const firstOffset = draftWithFiles.indexOf(firstChip);
const secondOffset = draftWithFiles.indexOf(secondChip);
const rawOccurrences = [
  { occurrenceId: 'r1', source: 'reference', ref: '@/data/a.csv', label: 'a.csv', offset: firstOffset, length: firstChip.length, clipboardText: firstChip },
  { occurrenceId: 'r2', source: 'reference', ref: '@/data/b c.csv', label: 'b c.csv', appearance: 'file', offset: secondOffset, length: secondChip.length, clipboardText: secondChip },
];
assert.equal(draftWithFiles.slice(firstOffset, firstOffset + firstChip.length), '@data/a.csv');
assert.equal(draftWithFiles.slice(secondOffset, secondOffset + secondChip.length), '@"data/b c.csv"');
assert.equal(firstOffset, 3);
assert.equal(draftWithFiles.slice(0, firstOffset), '比较 ');
assert.equal(draftWithFiles.slice(firstOffset + firstChip.length, secondOffset), ' 和 ');
const spans = readOccurrences({ draft: draftWithFiles, occurrences: rawOccurrences });
assert.equal(spans.length, 2);
assert.equal(spans[0].clipboardText, '@data/a.csv');
assert.equal(spans[0].occurrenceId, undefined, 'occurrence ids are not replayed to the composer');
assert.deepEqual(readOccurrences({ draft: draftWithFiles, occurrences: [{ offset: 3, length: 12, clipboardText: '@WRONG' }] }), [], 'a span must match the draft');
assert.deepEqual(readOccurrences({ draft: '', occurrences: rawOccurrences }), [], 'no draft, no spans');

const masked = maskChipSpans(draftWithFiles, spans);
assert.equal(masked.text, '比较 [[1]] 和 [[2]] 的差异', 'chips become placeholders, prose survives');
assert.equal(masked.text.includes('a.csv'), false, 'the path never reaches the model');

const restored = restoreChipSpans('比较 [[2]] 和 [[1]] 的差异，逐列核对。', spans);
assert.equal(restored.text, '比较 @"data/b c.csv" 和 @data/a.csv 的差异，逐列核对。', 'placeholders map back to chips in any order');
assert.equal(restored.references[0].offset, 3);
assert.equal(restored.text.slice(3, 3 + restored.references[0].clipboardText.length), restored.references[0].clipboardText);
assert.equal(restored.references[1].offset, restored.text.indexOf('@data/a.csv'), 'offsets follow the rewritten text');
assert.equal(restored.references[0].source, 'reference');
assert.equal(restored.references[0].label, 'b c.csv');
const dropped = restoreChipSpans('无占位符的结果。', spans);
assert.equal(dropped.references.length, 2, 'dropped placeholders keep their attachments');
assert.equal(dropped.text.startsWith('无占位符的结果。'), true);
assert.equal(dropped.text.includes('@data/a.csv'), true);
assert.equal(restoreChipSpans('x', []), null);
assert.equal(maskChipSpans('', []).text, '');

// A repeated placeholder must not become a second chip: one chip per file, or the
// file would be expanded twice when the message is finally sent.
const repeated = restoreChipSpans('读取 [[1]]，然后按 [[1]] 的要求改，再对照 [[2]]。', spans);
assert.equal(repeated.references.length, 2, 'the same file yields one chip');
assert.equal(repeated.text.includes('读取 @data/a.csv，然后按 data/a.csv 的要求改'), true, 'the repeat stays as plain words');
assert.equal((repeated.text.match(/@data\/a\.csv/gu) ?? []).length, 1, 'only one chip mention of the first file');
assert.equal(repeated.references[0].offset, repeated.text.indexOf('@data/a.csv'));
// A marker that belongs to no chip (typed by the user) is kept verbatim.
const foreign = restoreChipSpans('保留 [[7]] 这个标记，比较 [[1]]。', spans);
assert.equal(foreign.text.includes('[[7]]'), true, 'foreign markers are not deleted');
assert.equal(foreign.references.length, 2);

// Undo entries keep the references so undo restores chips as chips, not paths.
const historyWithRefs = pushUndoStack([], { before: draftWithFiles, after: restored.text, beforeReferences: spans });
assert.equal(historyWithRefs[0].beforeReferences.length, 2);
assert.deepEqual(pushUndoStack([], { before: 'a', after: 'b', beforeReferences: [{ offset: 'x' }] })[0].beforeReferences, undefined, 'invalid references are dropped');
console.log('file chips excluded from the rewrite: OK');

// v0.6.1: the rewrite always runs on the fixed fast route, not on whatever the
// composer happens to have selected (a token-plan provider can be slow, and a
// deep composer effort burns the output cap before writing anything).
assert.deepEqual(plugin.__test.DEFAULT_REWRITE_ROUTE, {
  provider: 'deepseek-account',
  model: 'deepseek-flash',
  reasoningEffort: 'low',
});
// Only "this route does not exist here" is worth retrying on the composer route.
assert.equal(plugin.__test.isRouteFailure(404, ''), true, '404 means no such route');
assert.equal(plugin.__test.isRouteFailure(502, 'unknown provider deepseek-account'), true);
assert.equal(plugin.__test.isRouteFailure(502, 'provider "deepseek-account" is not registered'), true);
assert.equal(plugin.__test.isRouteFailure(400, 'provider and model are required (pick a model in the composer)'), false);
assert.equal(plugin.__test.isRouteFailure(502, 'model returned no text [finish=max-tokens]'), false, 'a model failure is not a route failure');
assert.equal(plugin.__test.isRouteFailure(502, '输出被截断（达到 max tokens）'), false);
console.log('default rewrite route:', JSON.stringify(plugin.__test.DEFAULT_REWRITE_ROUTE));
console.log('CLIENT BUNDLE SMOKE PASS');
