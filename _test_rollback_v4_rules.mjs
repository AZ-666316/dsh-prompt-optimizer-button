/**
 * Regression test for dsh-message-rollback's rewind replacement node.
 *
 * The original bug: the plugin shadowed the rolled-back tail with a
 * `developer/message` placeholder. DSH's format v4 rejects that at runtime with
 * `developer/message turn must be a non-negative safe integer` (missing turn),
 * and even a turn/step-bearing developer/message fails the relationship layer
 * (`developer/message does not match an open turn and step`) because a rewind
 * happens after `turn/end`. The replacement is now a `user/message`, the only
 * surface type allowed outside an open turn and step.
 *
 * This test replays a REAL captured DSH session (a subagent turn, seq 7..19) --
 * so the event shapes are exactly what the Host itself writes -- through a
 * faithful transcription of the two format-v4 validation layers, and runs the
 * plugin's own `shadowRange` against it.
 *
 * Rule sources (transcribed from D:\DSH\resources\app.asar):
 *  - `assertV4DeveloperData`  -> `sessionFormatCount(data[field], ...)` per turn/step
 *  - `Relationships.accept`   -> `if (STEP_EVENT_TYPES.has(event.type)) requireStep(...)`
 *  - `Relationships.requireStep` -> `${event.type} does not match an open turn and step`
 *  - `case "user/message"`    -> `record(data.source, ...)`, no turn/step requirement
 *  - `assertOrdinaryMessage`  -> role !== 'developer', no tool-result blocks
 *  - `foldSurface`            -> range on surface, sourceEventSeqs covers removed, head guard
 *
 * Run: node _test_rollback_v4_rules.mjs
 */
import assert from 'node:assert/strict'
import { __test } from './dsh-plugins/message-rollback/index.js'

const { SHADOW_CANDIDATES, shadowRange, shadowedNodesAfter } = __test

/* ── format-v4 validation, transcribed from the real bundle ───────────────── */

const STEP_EVENT_TYPES = new Set(['system/message', 'developer/message', 'assistant/attempt'])

class SessionFormatError extends Error {}

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

function sessionFormatCount(value, label) {
  if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) {
    throw new SessionFormatError(`${label} must be a non-negative safe integer`)
  }
  return value
}

function assertDeveloperMessage(m) {
  if (!isObj(m) || typeof m.id !== 'string' || m.id.length === 0) throw new SessionFormatError('developer message id')
  if (m.role !== 'developer') throw new SessionFormatError('developer message role')
  if (!Array.isArray(m.content)) throw new SessionFormatError('developer message content')
  if (!isObj(m.source) || typeof m.source.kind !== 'string' || m.source.kind.length === 0 || m.source.kind === 'plugin') {
    throw new SessionFormatError('developer message source')
  }
}

function assertOrdinaryMessage(m) {
  if (!isObj(m)) throw new SessionFormatError('ordinary message')
  if (m.role === 'developer') throw new SessionFormatError('ordinary message role must not be developer')
  if (!Array.isArray(m.content)) throw new SessionFormatError('ordinary message content')
  for (const b of m.content) if (b && b.type === 'tool-result') throw new SessionFormatError('retired tool-result block')
}

/* ── a session that enforces the transcribed rules on append ──────────────── */

const SURFACE_TYPES = new Set(['system/message', 'developer/message', 'user/message', 'assistant/message', 'tool/result'])

class SessionSim {
  constructor(events) {
    this.events = new Map()
    this.types = new Map()
    this.turn = null
    this.step = null
    let max = -1
    for (const e of events) {
      this.events.set(e.seq, e)
      this.types.set(e.seq, e.type)
      if (e.seq > max) max = e.seq
    }
    this.nextSeq = max + 1
    // The captured turn is closed by its turn/end; surface holds the appended nodes.
    this.surface = { nodes: events.filter((e) => SURFACE_TYPES.has(e.type)).map((e) => e.seq) }
    this.seq = this.nextSeq
  }

  eventAt(seq) {
    return this.events.get(seq)
  }

  append(type, data, opts = {}) {
    const { surfaceOp, sourceEventSeqs } = opts

    // 1. assertV4DeveloperData (row admission / encode layer)
    if (type === 'developer/message') {
      if (!isObj(data.message) || data.message.role !== 'developer') {
        throw new SessionFormatError('format v4 developer/message requires turn, step, and a developer message')
      }
      for (const field of ['turn', 'step']) {
        if (sessionFormatCount(data[field], `developer/message ${field}`) === 0) {
          throw new SessionFormatError(`developer/message ${field} must be positive`)
        }
      }
      assertDeveloperMessage(data.message)
    }

    // 2. Relationships.accept: STEP_EVENT_TYPES require an open turn+step
    if (STEP_EVENT_TYPES.has(type)) {
      if (this.turn === null || this.step === null || data.turn !== this.turn || data.step !== this.step) {
        throw new SessionFormatError(`${type} does not match an open turn and step`)
      }
    }

    // 3. Relationships.accept: case "user/message"
    if (type === 'user/message') {
      if (!isObj(data) || !isObj(data.source)) throw new SessionFormatError('user message source must be an object')
      const source = data.source
      if (typeof source.kind !== 'string' || source.kind.length === 0) throw new SessionFormatError('user message source kind')
      assertOrdinaryMessage(data)
      if (surfaceOp && surfaceOp.op !== 'append' && source.kind === 'compact-checkpoint') {
        throw new SessionFormatError('compaction checkpoint requires an owning compaction')
      }
    }

    const seq = this.nextSeq++

    // 4. foldSurface for a replace
    if (surfaceOp && surfaceOp.op === 'replace') {
      const { startSeq, endSeq } = surfaceOp
      const nodes = this.surface.nodes
      const first = nodes.indexOf(startSeq)
      const last = nodes.indexOf(endSeq)
      if (first < 0 || last < 0 || first > last) throw new SessionFormatError('surface replacement range is not on the surface')
      const removed = nodes.slice(first, last + 1)
      if (!Array.isArray(sourceEventSeqs)) throw new SessionFormatError('surface replace requires sourceEventSeqs')
      for (const s of removed) {
        if (!sourceEventSeqs.includes(s)) throw new SessionFormatError('sourceEventSeqs must include every shadowed surface node; missing ' + s)
      }
      if (removed.includes(nodes[0])) {
        const headType = this.types.get(nodes[0])
        if (!(type === 'system/message' && removed.length === 1)) {
          throw new SessionFormatError('surface replacement cannot shadow the protected system head')
        }
      }
      nodes.splice(first, removed.length, seq)
      this.types.set(seq, type)
      this.events.set(seq, { type, seq, data, surfaceOp: { ...surfaceOp }, sourceEventSeqs })
      this.seq = this.nextSeq
      return this.events.get(seq)
    }

    this.types.set(seq, type)
    this.events.set(seq, { type, seq, data })
    if (SURFACE_TYPES.has(type)) this.surface.nodes.push(seq)
    this.seq = this.nextSeq
    return this.events.get(seq)
  }
}

/* ── real captured session fixture (subagent turn: seq 7 system head, 8-12 user, 17 assistant) ── */

const REAL_USER_DATA = {
  content: [{ type: 'text', text: '这是一次插件自检用的极简任务。请不要调用任何工具，只回复下面这一行原文（不要加任何前后缀）：\nREWIND-PROBE-OK' }],
  source: { kind: 'user' },
  role: 'user',
  id: '31d8192f-8c92-4d36-bc53-08ca8389f761',
}

function fixture() {
  const events = [
    { type: 'turn/start', seq: 4, data: { turn: 1 } },
    { type: 'step/start', seq: 6, data: { turn: 1, step: 1 } },
    { type: 'system/message', seq: 7, data: { turn: 1, step: 1, message: { role: 'system', content: [{ type: 'text', text: 'You are an AI agent powered by DeepSeek Harness.' }] } } },
    { type: 'user/message', seq: 8, data: REAL_USER_DATA, surfaceOp: 'append' },
    { type: 'user/message', seq: 9, data: { content: [{ type: 'text', text: 'ctx-9' }], source: { kind: 'agent-instructions' }, role: 'user', id: 'u-9' }, surfaceOp: 'append' },
    { type: 'user/message', seq: 10, data: { content: [{ type: 'text', text: 'ctx-10' }], source: { kind: 'project-docs' }, role: 'user', id: 'u-10' }, surfaceOp: 'append' },
    { type: 'user/message', seq: 11, data: { content: [{ type: 'text', text: 'ctx-11' }], source: { kind: 'skills' }, role: 'user', id: 'u-11' }, surfaceOp: 'append' },
    { type: 'user/message', seq: 12, data: { content: [{ type: 'text', text: 'time-context' }], source: { kind: 'time-context', form: 'snapshot' }, role: 'user', id: 'u-12' }, surfaceOp: 'append' },
    { type: 'assistant/message', seq: 17, data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: 'REWIND-PROBE-OK' }], source: { kind: 'model', provider: 'codearts', model: 'deepseek-v4.1-flash-1017' } }, usage: {}, stream: [] }, surfaceOp: 'append' },
    { type: 'step/end', seq: 18, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 19, data: { turn: 1, reason: { kind: 'completed' } } },
  ]
  return new SessionSim(events)
}

let passed = 0
function ok(name, fn) {
  fn()
  passed += 1
  console.log('  ok -', name)
}

console.log('rollback v4-rules test')

ok('only the user/message candidate remains', () => {
  assert.equal(SHADOW_CANDIDATES.length, 1)
  assert.equal(SHADOW_CANDIDATES[0].type, 'user/message')
})

ok('rewind finds the shadowed surface nodes after the boundary (head skipped)', () => {
  const sim = fixture()
  assert.deepEqual(shadowedNodesAfter(sim, 7), [8, 9, 10, 11, 12, 17])
  assert.deepEqual(shadowedNodesAfter(sim, 12), [17])
})

ok('shadowRange folds the tail into ONE user/message and the surface stays [head, placeholder]', () => {
  const sim = fixture()
  const seqs = shadowedNodesAfter(sim, 7)
  const shadow = shadowRange(sim, seqs)
  assert.equal(shadow.candidate, 'user-note', JSON.stringify(shadow))
  assert.equal(typeof shadow.seq, 'number')
  assert.deepEqual(sim.surface.nodes, [7, shadow.seq])

  const emitted = sim.eventAt(shadow.seq)
  assert.equal(emitted.type, 'user/message')
  assert.deepEqual(emitted.surfaceOp, { op: 'replace', startSeq: 8, endSeq: 17 })
  assert.deepEqual(emitted.sourceEventSeqs, [8, 9, 10, 11, 12, 17])
  assert.equal(emitted.data.role, 'user')
  assert.equal(emitted.data.source.kind, 'user')
  assert.ok(Array.isArray(emitted.data.content) && emitted.data.content.length > 0)
  assert.equal(emitted.data.content[0].type, 'text')
})

ok('emitted user/message has the same shape as a real host user/message', () => {
  const sim = fixture()
  const shadow = shadowRange(sim, shadowedNodesAfter(sim, 7))
  const emitted = sim.eventAt(shadow.seq)
  assert.deepEqual(Object.keys(emitted.data).sort(), Object.keys(REAL_USER_DATA).sort())
})

ok('log keeps accepting events after the rewind (next turn opens and streams)', () => {
  const sim = fixture()
  const shadow = shadowRange(sim, shadowedNodesAfter(sim, 7))
  sim.append('turn/start', { turn: 2 })
  sim.turn = 2
  sim.append('step/start', { turn: 2, step: 1 })
  sim.step = 1
  const sys = sim.append('system/message', { turn: 2, step: 1, message: { role: 'system', content: [{ type: 'text', text: 'sys2' }] } })
  const usr = sim.append('user/message', { content: [{ type: 'text', text: 'next question' }], source: { kind: 'user' }, role: 'user', id: 'u-next' })
  assert.ok(sys.seq > shadow.seq && usr.seq > sys.seq)
  assert.deepEqual(sim.surface.nodes, [7, shadow.seq, sys.seq, usr.seq])
})

/* ── differential: the OLD developer/message placeholder is rejected ──────── */

ok('OLD developer/message (no turn) -> "developer/message turn must be a non-negative safe integer"', () => {
  const sim = fixture()
  const oldData = { message: { id: 'dsh-rollback-shadow-8-17', role: 'developer', content: [], source: { kind: 'dsh-rollback' } } }
  assert.throws(
    () => sim.append('developer/message', oldData, { surfaceOp: { op: 'replace', startSeq: 8, endSeq: 17 }, sourceEventSeqs: [8, 9, 10, 11, 12, 17] }),
    (e) => e instanceof SessionFormatError && e.message === 'developer/message turn must be a non-negative safe integer',
  )
})

ok('OLD developer/message (with turn/step) -> "developer/message does not match an open turn and step"', () => {
  const sim = fixture()
  const oldData = { turn: 1, step: 1, message: { id: 'dsh-rollback-shadow-8-17', role: 'developer', content: [], source: { kind: 'dsh-rollback' } } }
  assert.throws(
    () => sim.append('developer/message', oldData, { surfaceOp: { op: 'replace', startSeq: 8, endSeq: 17 }, sourceEventSeqs: [8, 9, 10, 11, 12, 17] }),
    (e) => e instanceof SessionFormatError && e.message === 'developer/message does not match an open turn and step',
  )
})

ok('a replace that forgets a shadowed node is rejected', () => {
  const sim = fixture()
  assert.throws(
    () => sim.append('user/message', { role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' }, id: 'x' }, { surfaceOp: { op: 'replace', startSeq: 8, endSeq: 17 }, sourceEventSeqs: [8, 9, 10, 11, 12] }),
    (e) => e instanceof SessionFormatError && /must include every shadowed surface node/.test(e.message),
  )
})

ok('a replace that covers the protected system head is rejected', () => {
  const sim = fixture()
  assert.throws(
    () => sim.append('user/message', { role: 'user', content: [{ type: 'text', text: 'x' }], source: { kind: 'user' }, id: 'x' }, { surfaceOp: { op: 'replace', startSeq: 7, endSeq: 17 }, sourceEventSeqs: [7, 8, 9, 10, 11, 12, 17] }),
    (e) => e instanceof SessionFormatError && /protected system head/.test(e.message),
  )
})

console.log(`ROLLBACK V4 RULES PASS (${passed} checks)`)
