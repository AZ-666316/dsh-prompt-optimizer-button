/**
 * Offline harness for the host half of dsh-message-rollback.
 *
 * Covers the pure parts of the rewind route: surface scanning, the replacement
 * append (with candidate fallback), the workspace revert math, and the route's
 * status codes. No DSH packages are imported �?`index.js` only needs node builtins.
 *
 * Run: node _test_rollback_host.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { __test } = await import('./dsh-plugins/message-rollback/index.js')
const {
  SHADOW_CANDIDATES,
  openTurnSeq,
  surfaceSeqsAfter,
  shadowRange,
  shadowedNodesAfter,
  shadowedRanges,
  splitLines,
  joinLines,
  sideLines,
  revertFile,
  revertWorkspace,
  handleRewind,
} = __test

/* ── helpers ─────────────────────────────────────────────────────────────── */

function fakeSession(events) {
  const list = events.map((event, index) => ({ seq: index + 1, ...event }))
  const session = {
    seq: list.length + 1,
    list,
    hook: null,
    eventAt(seq) {
      return list[seq - 1]
    },
    append(type, data, options) {
      const event = { seq: session.seq, type, data, ...options }
      list.push(event)
      session.seq += 1
      if (typeof session.hook === 'function') session.hook(event, session)
      return event
    },
  }
  return session
}

function ctxWith(services) {
  return {
    get(name) {
      return services[name]
    },
  }
}

/* ── line helpers ────────────────────────────────────────────────────────── */

assert.deepEqual(splitLines(''), [])
assert.deepEqual(splitLines('a\nb'), ['a', 'b'])
assert.deepEqual(splitLines('a\nb\n'), ['a', 'b'])
assert.deepEqual(joinLines(['a', 'b']), 'a\nb\n')
assert.deepEqual(sideLines({ lines: [' keep', '-old', '+new'] }, [' ', '-']), ['keep', 'old'])
assert.deepEqual(sideLines({ lines: [' keep', '-old', '+new'] }, [' ', '+']), ['keep', 'new'])
console.log('line helpers: OK')

/* ── workspace revert ────────────────────────────────────────────────────── */

const dir = await mkdtemp(join(tmpdir(), 'dsh-rollback-'))

// 1. a file that the turn modified is put back to its old content
const modified = join(dir, 'modified.txt')
await writeFile(modified, 'a\nB\nc', 'utf8')
const restored = await revertFile(
  {
    path: modified,
    kind: 'text',
    before: 'a\nb\nc',
    after: 'a\nB\nc',
    hunks: [{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 3, lines: [' a', '-b', '+B', ' c'] }],
  },
  dir,
)
assert.deepEqual(restored, { path: modified, status: 'restored' })
assert.equal(await readFile(modified, 'utf8'), 'a\nb\nc\n')

// 2. a file the turn created is deleted again
const created = join(dir, 'created.txt')
await writeFile(created, 'fresh\n', 'utf8')
const deleted = await revertFile(
  {
    path: created,
    kind: 'text',
    before: false,
    after: true,
    hunks: [{ oldStart: 0, oldLines: 0, newStart: 1, newLines: 1, lines: ['+fresh', ''] }],
  },
  dir,
)
assert.equal(deleted.status, 'deleted')
await assert.rejects(readFile(created, 'utf8'))

// 3. a file the turn deleted is skipped (we never guess content)
const skippedDeleted = await revertFile({ path: join(dir, 'gone.txt'), kind: 'text', before: 'x', after: false }, dir)
assert.equal(skippedDeleted.status, 'skipped')

// 4. a hunk that no longer matches the current file is skipped, not forced
const drifted = join(dir, 'drifted.txt')
await writeFile(drifted, 'x\nY\nz', 'utf8')
const skippedDrift = await revertFile(
  {
    path: drifted,
    kind: 'text',
    before: 'x\ny\nz',
    after: 'x\nY\nz',
    hunks: [{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 3, lines: [' a', '-b', '+Y', ' c'] }],
  },
  dir,
)
assert.equal(skippedDrift.status, 'skipped')
assert.equal(await readFile(drifted, 'utf8'), 'x\nY\nz')

// 5. binary comparisons are surfaced as skipped by revertWorkspace
const session = fakeSession([
  { type: 'user/message', data: {} },
  { type: 'turn/start', data: {} },
  { type: 'workspace/changes', data: { turn: 1 } },
  { type: 'turn/end', data: {} },
])
const revertCtx = ctxWith({
  workspaceChanges: {
    summary: () => ({ files: [{ path: modified }] }),
    diff: async () => ({ kind: 'binary', path: modified }),
  },
})
const files = await revertWorkspace(revertCtx, session, 'session-1', 0)
assert.equal(files.supported, true)
assert.equal(files.skipped.length, 1)
assert.match(files.skipped[0].reason, /no text comparison/)

const noService = await revertWorkspace(ctxWith({}), session, 'session-1', 0)
assert.deepEqual(noService, { supported: false, restored: [], deleted: [], skipped: [] })
console.log('workspace revert: OK')

/* ── surface scanning ────────────────────────────────────────────────────── */

const mixed = fakeSession([
  { type: 'user/message', data: {} }, // 1
  { type: 'assistant/message', data: {} }, // 2
  { type: 'tool/result', data: {} }, // 3
  { type: 'turn/end', data: {} }, // 4
  { type: 'user/message', data: {} }, // 5
])
assert.deepEqual(surfaceSeqsAfter(mixed, 0), [1, 2, 3, 5])
assert.deepEqual(surfaceSeqsAfter(mixed, 3), [5])
assert.deepEqual(surfaceSeqsAfter(mixed, 10), [])
assert.equal(openTurnSeq(mixed), null)

const open = fakeSession([
  { type: 'user/message', data: {} },
  { type: 'turn/start', data: {} },
])
assert.equal(openTurnSeq(open), 2)
const closed = fakeSession([
  { type: 'turn/start', data: {} },
  { type: 'turn/end', data: {} },
])
assert.equal(openTurnSeq(closed), null)
console.log('surface scanning: OK')

/* ── replacement append with candidate fallback ──────────────────────────── */

assert.equal(SHADOW_CANDIDATES.length, 1)
assert.equal(SHADOW_CANDIDATES[0].type, 'user/message')

// the fold state is authoritative for which nodes a replacement must cite
const folded = { seq: 8, surface: { nodes: [1, 3, 7] }, eventAt: () => undefined }
assert.deepEqual(shadowedNodesAfter(folded, 2), [3, 7])
assert.deepEqual(shadowedNodesAfter(folded, 9), [])
assert.deepEqual(shadowedNodesAfter(mixed, 3), [5])

// a protected system head is never offered for replacement
const withHead = {
  seq: 9,
  surface: { nodes: [0, 4, 6] },
  eventAt: (seq) => (seq === 0 ? { type: 'system/message' } : { type: 'user/message' }),
}
assert.deepEqual(shadowedNodesAfter(withHead, -1), [4, 6])

const first = fakeSession([{ type: 'user/message', data: {} }])
const shadowed = shadowRange(first, [1])
assert.equal(shadowed.candidate, 'user-note')
assert.equal(typeof shadowed.seq, 'number')
const replacement = first.eventAt(shadowed.seq)
assert.equal(replacement.type, 'user/message')
assert.deepEqual(replacement.surfaceOp, { op: 'replace', startSeq: 1, endSeq: 1 })
assert.deepEqual(replacement.sourceEventSeqs, [1])
assert.equal(replacement.data.role, 'user')
assert.deepEqual(replacement.data.content, [{ type: 'text', text: '（用户撤回了此前的消息。）' }])
assert.equal(replacement.data.source.kind, 'user')

const allRejected = fakeSession([{ type: 'user/message', data: {} }])
allRejected.append = () => {
  throw new Error('nope')
}
const failed = shadowRange(allRejected, [1])
assert.equal(failed.candidate, undefined)
assert.equal(failed.failures.length, SHADOW_CANDIDATES.length)
console.log('shadow append: OK')

/* ── rewind route ────────────────────────────────────────────────────────── */

const liveSessions = { get: (id) => (id === 'live' ? live : undefined) }
const routeCtx = ctxWith({ sessions: liveSessions })

const badSession = await handleRewind(routeCtx, { atSeq: 0 }, undefined)
assert.equal(badSession.status, 400)
const badSeq = await handleRewind(routeCtx, { sessionId: 'live', atSeq: -1 }, undefined)
assert.equal(badSeq.status, 400)
const missing = await handleRewind(routeCtx, { sessionId: 'ghost', atSeq: 0 }, undefined)
assert.equal(missing.status, 404)

const live = fakeSession([
  { type: 'user/message', data: {} },
  { type: 'assistant/message', data: {} },
  { type: 'turn/start', data: {} },
  { type: 'turn/end', data: {} },
])
const ok = await handleRewind(routeCtx, { sessionId: 'live', atSeq: 0, restoreFiles: false }, undefined)
assert.equal(ok.status, 200)
assert.equal(ok.body.ok, true)
assert.equal(ok.body.shadow.candidate, 'user-note')
assert.equal(ok.body.shadow.count, 2)
assert.deepEqual(ok.body.shadow.startSeq, 1)
assert.deepEqual(ok.body.shadow.endSeq, 2)
assert.deepEqual(ok.body.files, { supported: false, restored: [], deleted: [], skipped: [] })

// nothing after the boundary �?succeed without appending anything
const empty = fakeSession([{ type: 'user/message', data: {} }])
liveSessions.get = () => empty
const noop = await handleRewind(routeCtx, { sessionId: 'live', atSeq: 1, restoreFiles: false }, undefined)
assert.equal(noop.status, 200)
assert.equal(noop.body.shadow.candidate, null)
assert.equal(noop.body.shadow.count, 0)

// running turn: wait for the client's cancel to land, then shadow
const racing = fakeSession([
  { type: 'user/message', data: {} },
  { type: 'turn/start', data: {} },
])
setTimeout(() => {
  racing.append('turn/end', {})
}, 150)
liveSessions.get = () => racing
const waited = await handleRewind(routeCtx, { sessionId: 'live', atSeq: 0, restoreFiles: false }, undefined)
assert.equal(waited.status, 200)
assert.equal(waited.body.shadow.count, 1)

// an agent that keeps appending after the replace gets shadowed on the next pass
const late = fakeSession([{ type: 'user/message', data: {} }, { type: 'assistant/message', data: {} }])
late.hook = (event) => {
  if (event.surfaceOp?.op === 'replace' && late.list.filter((item) => item.type === 'assistant/message').length === 1) {
    late.append('assistant/message', {})
  }
}
liveSessions.get = () => late
const twice = await handleRewind(routeCtx, { sessionId: 'live', atSeq: 0, restoreFiles: false }, undefined)
assert.equal(twice.status, 200)
assert.equal(twice.body.shadow.count, 3)
assert.equal(twice.body.shadow.candidate, 'user-note')
console.log('rewind route: OK')

/* ── shadowed ranges reported to the browser ────────────────────────────── */

const rangeEvents = [
  { type: 'system/message', data: { message: { role: 'system', content: [] } } },
  { type: 'user/message', data: { id: 'u1', role: 'user', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } } },
  { type: 'assistant/message', data: { message: { role: 'assistant', content: [] } } },
  {
    type: 'user/message',
    data: { id: 'shadow1', role: 'user', content: [{ type: 'text', text: '（用户撤回了此前的消息。）' }], source: { kind: 'user' } },
    surfaceOp: { op: 'replace', startSeq: 2, endSeq: 3 },
  },
  {
    type: 'user/message',
    data: { id: 'compact1', role: 'user', content: [{ type: 'text', text: 'compact checkpoint' }], source: { kind: 'compaction' } },
    surfaceOp: { op: 'replace', startSeq: 2, endSeq: 2 },
  },
]
assert.deepStrictEqual(shadowedRanges(fakeSession(rangeEvents)), [{ startSeq: 2, endSeq: 3, seq: 4 }], 'only this plugin’s own replacements are reported')
assert.deepStrictEqual(shadowedRanges(fakeSession(rangeEvents.slice(0, 3))), [], 'a session without replacements has no ranges')
console.log('shadowed ranges: OK')

await rm(dir, { recursive: true, force: true })
console.log('ROLLBACK HOST SMOKE PASS')