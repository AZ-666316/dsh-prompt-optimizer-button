/**
 * Offline harness for the browser half of dsh-message-rollback (same-session rewind).
 *
 * The bundle is a plain `window.__ModuleLoader__.load({...})` factory with no
 * imports, so a handful of DOM globals is enough to exercise it in node.
 *
 * Run: node _test_rollback_client.mjs
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

/* ── tiny DOM / browser stubs ────────────────────────────────────────────── */

const storage = new Map()

function makeElement(tagName = 'div') {
  const element = {
    tagName,
    style: {},
    dataset: {},
    attributes: new Map(),
    children: [],
    isConnected: true,
    appendChild(child) {
      this.children.push(child)
      return child
    },
    insertBefore(child) {
      this.children.unshift(child)
      return child
    },
    remove() {
      this.isConnected = false
    },
    addEventListener() {},
    removeEventListener() {},
    setAttribute(name, value) {
      this.attributes.set(name, String(value))
    },
    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null
    },
    querySelector() {
      return null
    },
    querySelectorAll() {
      return []
    },
    focus() {},
  }
  return element
}

let chatRows = []

globalThis.document = {
  body: makeElement('body'),
  head: makeElement('head'),
  documentElement: makeElement('html'),
  createElement: (tag) => makeElement(tag),
  createElementNS: (_ns, tag) => makeElement(tag),
  querySelector: () => null,
  querySelectorAll(selector) {
    return selector === '[data-chat-node-key]' ? chatRows : []
  },
  getElementById: () => null,
  addEventListener() {},
  removeEventListener() {},
}

globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      globalThis.__definition = definition
    },
  },
  localStorage: {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  },
  setTimeout,
  clearTimeout,
  requestAnimationFrame: (run) => setTimeout(run, 0),
}

globalThis.fetch = async () => {
  throw new Error('fetch should not be called directly by the tests')
}

const source = await readFile(new URL('./client.js', import.meta.url), 'utf8')
new Function(source)()

const definition = globalThis.__definition
assert.equal(definition.id, 'dsh-prompt-optimizer-button')

// v0.7.0 merged bundle: the rollback half needs no modules of its own, but the
// prompt half still requires react / react-dom, so the stub has to provide them.
const reactStub = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  Fragment: 'fragment',
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useMemo: (run) => run(),
  useCallback: (run) => run,
  useRef: (initial) => ({ current: initial ?? null }),
  useSyncExternalStore: (subscribe, getSnapshot) => getSnapshot(),
}
const requireStub = (name) => {
  if (name === 'react') return reactStub
  if (name === 'react-dom') return { createPortal: (node) => node, flushSync: (run) => run() }
  if (name === 'react/jsx-runtime') return { jsx: reactStub.createElement, jsxs: reactStub.createElement }
  throw new Error(`unexpected require: ${name}`)
}

const plugin = definition.factory(requireStub)
assert.equal(typeof plugin.apply, 'function')
for (const service of ['sessions', 'uiConversation', 'conversation']) {
  assert.ok(plugin.inject.includes(service), 'missing service ' + service)
}
console.log('declared services:', plugin.inject.join(','))

const {
  NS,
  // Merged v0.7.0 bundle keeps both dictionaries: `zh`/`en` belong to the prompt
  // half, the rollback strings live under `rollbackZh`/`rollbackEn`.
  rollbackZh: zh,
  rollbackEn: en,
  messageTextOf,
  rollbackBoundary,
  turnNumberOfLocation,
  describeError,
  messageInfo,
  nodeSeqMap,
  keysFromAnchor,
  reconcileHidden,
  readHiddenMap,
  writeHiddenMap,
  hiddenBoundary,
  rewindSession,
  prefillDraft,
  chatSnapshotFor,
  cacheRanges,
  clearRangesCache,
  addRange,
  keysInRanges,
} = plugin.__test

/* ── pure helpers ────────────────────────────────────────────────────────── */

assert.equal(NS, 'dsh-message-rollback')
assert.equal(typeof zh['dialog.title'], 'string')
assert.equal(typeof en['dialog.title'], 'string')

assert.equal(messageTextOf('hello'), 'hello')
assert.equal(messageTextOf([{ type: 'text', text: ' a ' }, { type: 'image' }, { type: 'text', text: 'b' }]), 'a \nb')
assert.equal(messageTextOf(undefined), '')
assert.equal(messageTextOf([]), '')

assert.equal(rollbackBoundary(1), null)
assert.equal(rollbackBoundary(2), 1)
assert.equal(rollbackBoundary(20), 19)
assert.equal(rollbackBoundary(0), null)
assert.equal(rollbackBoundary('5'), null)

assert.equal(turnNumberOfLocation({ kind: 'turn', turn: 3 }), 3)
assert.equal(turnNumberOfLocation({ kind: 'step', turn: 2 }), 2)
assert.equal(turnNumberOfLocation(undefined), null)

const unavailable = Object.assign(new Error('no fork'), { rpcError: { code: 'session/fork-unavailable' } })
assert.equal(describeError(unavailable, (key) => `T:${key}`), 'T:error.unavailable')
assert.equal(describeError(new Error('boom'), (key) => `T:${key}`), 'boom')
console.log('pure helpers: OK')

/* ── messageInfo ─────────────────────────────────────────────────────────── */

function fakeUiConversation({ sessionId = 's1', nodes, turns } = {}) {
  const snapshot = {
    nodes: nodes ?? new Map(),
    timeline: { turns: turns ?? new Map() },
  }
  return {
    bindings: {
      values: new Set([
        {
          source: { sessionId },
          binding: { target: (name) => (name === 'chat' ? { getSnapshot: () => snapshot } : undefined) },
        },
      ]),
    },
  }
}

const nodes = new Map([
  [
    'k1',
    {
      key: 'k1',
      kind: 'user',
      anchorSeq: 12,
      data: { seq: 12, content: [{ type: 'text', text: '帮我改一下这个脚本' }] },
      location: { kind: 'turn', turn: 2 },
    },
  ],
  [
    'k2',
    {
      key: 'k2',
      kind: 'assistant',
      anchorSeq: 18,
      data: {},
      location: { kind: 'turn', turn: 2 },
    },
  ],
])
const turns = new Map([[2, { turn: 2, status: 'open' }]])
const uiConversation = fakeUiConversation({ nodes, turns })

const info = messageInfo(uiConversation, 'k1')
assert.equal(info.sessionId, 's1')
assert.equal(info.seq, 12)
assert.equal(info.atSeq, 11)
assert.equal(info.text, '帮我改一下这个脚本')
assert.equal(info.turnNumber, 2)
assert.equal(info.running, true)
assert.equal(messageInfo(uiConversation, 'k2').atSeq, 17)
assert.equal(messageInfo(uiConversation, 'missing'), null)
assert.equal(messageInfo(fakeUiConversation({ nodes: new Map() }), 'k1'), null)

const closing = new Map([[2, { turn: 2, status: 'closed' }]])
assert.equal(messageInfo(fakeUiConversation({ nodes, turns: closing }), 'k1').running, false)
console.log('messageInfo: OK')

/* ── node -> seq map and DOM hiding ───────────────────────────────────────── */

const seqMap = nodeSeqMap({ nodes })
assert.equal(seqMap.get('k1'), 12)
assert.equal(seqMap.get('k2'), 18)
assert.equal(nodeSeqMap({ nodes: new Map([['x', { data: {} }]]) }).size, 0)
assert.equal(nodeSeqMap(undefined).size, 0)

/* ── captured node keys and DOM reconciliation ───────────────────────────── */

function makeRows(keys, textByKey = {}) {
  return keys.map((key) => {
    const row = makeElement('div')
    row.attributes.set('data-chat-node-key', key)
    row.textContent = textByKey[key] ?? ''
    row.getAttribute = (name) => (row.attributes.has(name) ? row.attributes.get(name) : null)
    return row
  })
}

chatRows = makeRows(['k1', 'k2', 'k3'])
assert.deepEqual(keysFromAnchor('k2'), ['k2', 'k3'])
assert.deepEqual(keysFromAnchor('k1'), ['k1', 'k2', 'k3'])
assert.deepEqual(keysFromAnchor('missing'), [])

// a rollback anchored at k2 hides k2 and k3 only, and keeps k1 visible
writeHiddenMap({ s1: { atSeq: 11, key: 'k2', keys: ['k2', 'k3'] } })
assert.equal(reconcileHidden(uiConversation), 2)
assert.equal(chatRows[0].style.display, undefined)
assert.equal(chatRows[1].style.display, 'none')
assert.equal(chatRows[2].style.display, 'none')
assert.equal(chatRows[1].dataset.rollbackHidden, 'true')

// messages sent after the rollback carry new keys, so they stay visible
chatRows = makeRows(['k1', 'k2', 'k3', 'k4'])
reconcileHidden(uiConversation)
assert.equal(chatRows[3].style.display, undefined)

// nothing to hide when no rollback is remembered for this session
chatRows = makeRows(['k1', 'k9'])
reconcileHidden(uiConversation)
assert.equal(chatRows[1].style.display, undefined)

// rows hidden by an older, wider rule come back unless they are captured keys
chatRows = makeRows(['k1', 'k5'])
chatRows[1].style.display = 'none'
chatRows[1].dataset.rollbackHidden = 'true'
reconcileHidden(uiConversation)
assert.equal(chatRows[0].style.display, undefined)
assert.equal(chatRows[1].style.display, '')

// legacy entries (anchor key only) hide just that message
storage.delete('dsh-message-rollback:hidden')
writeHiddenMap({ s1: { atSeq: 7, key: 'k2' } })
chatRows = makeRows(['k1', 'k2', 'k3'])
assert.equal(reconcileHidden(uiConversation), 1)
assert.equal(chatRows[2].style.display, undefined)

// no remembered rollback at all → nothing stays hidden
storage.delete('dsh-message-rollback:hidden')
chatRows = makeRows(['k1'])
chatRows[0].style.display = 'none'
chatRows[0].dataset.rollbackHidden = 'true'
assert.equal(reconcileHidden(uiConversation), 0)
assert.equal(chatRows[0].style.display, '')
console.log('dom reconciliation: OK')

/* ── remembered boundaries ───────────────────────────────────────────────── */

assert.deepEqual(readHiddenMap(), {})
assert.equal(hiddenBoundary('s1'), null)
storage.set('dsh-message-rollback:hidden', '{not json')
assert.deepEqual(readHiddenMap(), {})
storage.delete('dsh-message-rollback:hidden')

writeHiddenMap({ s1: { atSeq: 11, key: 'k2', keys: ['k2', 'k3'] } })
assert.deepEqual(hiddenBoundary('s1'), { atSeq: 11, key: 'k2', keys: ['k2', 'k3'] })
assert.equal(hiddenBoundary('other'), null)
// rows written by 0.4.0 were a bare seq
writeHiddenMap({ old: 7 })
assert.deepEqual(hiddenBoundary('old'), { atSeq: 7, key: null, keys: [] })
// rows written by 0.4.1 kept only the anchor key
writeHiddenMap({ half: { atSeq: 9, key: 'k7' } })
assert.deepEqual(hiddenBoundary('half'), { atSeq: 9, key: 'k7', keys: [] })
storage.set('dsh-message-rollback:hidden', JSON.stringify({ bad: 'x', neg: { atSeq: -1 } }))
assert.equal(hiddenBoundary('bad'), null)
assert.deepEqual(hiddenBoundary('neg'), { atSeq: 0, key: null, keys: [] })
storage.delete('dsh-message-rollback:hidden')
console.log('remembered boundaries: OK')

/* ── shadowed ranges read back from the session log ──────────────────────── */

clearRangesCache()
storage.delete('dsh-message-rollback:hidden')
writeHiddenMap({})

const rangeNodes = new Map([
  ['k1', { key: 'k1', kind: 'user', anchorSeq: 12, data: { seq: 12 } }],
  ['k2', { key: 'k2', kind: 'assistant', anchorSeq: 18, data: { seq: 18 } }],
  ['k3', { key: 'k3', kind: 'user', anchorSeq: 25, data: { seq: 25 } }],
])
const rangeConversation = fakeUiConversation({ nodes: rangeNodes })

assert.equal(chatSnapshotFor(rangeConversation, 's1') !== undefined, true)
assert.equal(chatSnapshotFor(rangeConversation, 'other'), undefined)

// nothing cached yet → no ranges, nothing hidden
assert.equal(keysInRanges(rangeConversation).size, 0)
chatRows = makeRows(['k1', 'k2', 'k3'])
assert.equal(reconcileHidden(rangeConversation), 0)

// a range covers 18..25 → only those two keys, and the transcript follows
cacheRanges('s1', [[18, 25]])
assert.deepEqual([...keysInRanges(rangeConversation)].sort(), ['k2', 'k3'])
assert.equal(reconcileHidden(rangeConversation), 2)
assert.equal(chatRows[0].style.display, undefined)
assert.equal(chatRows[1].style.display, 'none')
assert.equal(chatRows[2].style.display, 'none')

// a range event landed while the window was open (rewind from another tab)
assert.equal(reconcileHidden(rangeConversation), 2)
cacheRanges('s1', [[12, 12]])
assert.deepEqual([...keysInRanges(rangeConversation)].sort(), ['k1'])
assert.equal(reconcileHidden(rangeConversation), 1)
assert.equal(chatRows[1].style.display, '')
assert.equal(chatRows[2].style.display, '')

// addRange deduplicates and ignores garbage
clearRangesCache()
addRange('s1', 18, 25)
addRange('s1', 18, 25)
addRange('s1', 'x', 25)
cacheRanges('s2', [[12, 18]])
assert.deepEqual([...keysInRanges(rangeConversation)].sort(), ['k2', 'k3'])
assert.deepEqual([...keysInRanges(fakeUiConversation({ sessionId: 's2', nodes: rangeNodes }))].sort(), ['k1', 'k2'])

// the replacement row DSH appends after a rewind is hidden through its own seq
const markerNodes = new Map([
  ['k1', { key: 'k1', kind: 'user', anchorSeq: 12, data: { seq: 12 } }],
  ['k2', { key: 'k2', kind: 'assistant', anchorSeq: 18, data: { seq: 18 } }],
  ['k9', { key: 'k9', kind: 'user', anchorSeq: 30, data: { seq: 30 } }],
])
clearRangesCache()
cacheRanges('s1', [{ startSeq: 18, endSeq: 18, seq: 30 }])
assert.deepEqual([...keysInRanges(fakeUiConversation({ nodes: markerNodes }))].sort(), ['k2', 'k9'])
cacheRanges('s1', [[12, 12]])
assert.deepEqual([...keysInRanges(fakeUiConversation({ nodes: markerNodes }))].sort(), ['k1'])
console.log('shadowed ranges: OK')

/* ── rewindSession ───────────────────────────────────────────────────────── */

let lastRequest = null
globalThis.fetch = async (url, init) => {
  lastRequest = { url, init, body: JSON.parse(init.body) }
  return { ok: true, status: 200, json: async () => ({ ok: true, shadow: { candidate: 'developer-empty', count: 2 }, files: {} }) }
}
const rewind = { sessionId: 's1', atSeq: 11 }
const result = await rewindSession(rewind, true)
assert.equal(lastRequest.url, 'message-rollback/rewind')
assert.equal(lastRequest.init.method, 'POST')
assert.deepEqual(lastRequest.body, { sessionId: 's1', atSeq: 11, restoreFiles: true })
assert.equal(result.shadow.count, 2)

globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({ ok: false, error: 'session is not live in this host' }) })
await assert.rejects(() => rewindSession(rewind, false), /session is not live in this host/)

globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => { throw new Error('bad json') } })
await assert.rejects(() => rewindSession(rewind, false), /rewind failed \(502\)/)
console.log('rewindSession: OK')

/* ── prefillDraft ────────────────────────────────────────────────────────── */

const prefillCalls = []
const prefillCtx = {
  sessions: { binding: () => ({ session: {} }) },
  conversation: {
    input: {
      requestDraftInitialization: (binding, options) => {
        prefillCalls.push(options)
        return 'applied'
      },
    },
  },
}
assert.equal(await prefillDraft(prefillCtx, 's1', '原文'), true)
assert.deepEqual(prefillCalls, [{ prompt: '原文', whenDraftExists: 'replace' }])
assert.equal(await prefillDraft(prefillCtx, 's1', '   '), false)
assert.equal(await prefillDraft({ conversation: {} }, 's1', 'x'), false)
console.log('prefillDraft: OK')

console.log('ROLLBACK CLIENT SMOKE PASS')