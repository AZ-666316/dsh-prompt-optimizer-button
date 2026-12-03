/**
 * dsh-message-rollback — host half.
 *
 * The button lives in the browser half; this half performs the rewind itself,
 * because only the Host owns the live Session object:
 *
 *   1. shadow every surface event after the boundary with one
 *      `surfaceOp: { op: 'replace', startSeq, endSeq }` node, so the model no
 *      longer sees the rolled-back tail (the receipt stays append-only); the
 *      replacement must be a `user/message`: it is the only surface type the
 *      format v4 relationship layer allows outside an open turn and step (see
 *      SHADOW_CANDIDATES for all the details);
 *   2. reverse the recorded workspace changes of the rolled-back turns, so
 *      files edited during them go back to their boundary contents;
 *   3. a small diagnostics endpoint while the feature is being brought up.
 *
 * Nothing here deletes events: the log stays append-only and the client simply
 * stops rendering the shadowed tail.
 */

import { appendFile, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'

export const REPORT_ROUTE = '/message-rollback/report'
export const REWIND_ROUTE = '/message-rollback/rewind'
export const RANGES_ROUTE = '/message-rollback/ranges'
export const DIAGNOSTICS_LOG = 'C:/Users/10974/Documents/deepseek-harness/prompt-optimizer-workspace/.rollback-diagnostics.log'

export const inject = []

const MAX_BODY_BYTES = 256 * 1024
const SURFACE_TYPES = new Set([
  'system/message',
  'developer/message',
  'user/message',
  'assistant/message',
  'tool/result',
])

/**
 * Replacement payloads tried in order until one is accepted by the session.
 *
 * There is exactly one legal shape. DSH's format-v4 relationships layer puts
 * `system/message`, `developer/message` and `assistant/attempt` in
 * STEP_EVENT_TYPES and calls `requireStep` for them, which throws
 * `"<type> does not match an open turn and step"` whenever the log is not
 * inside an open turn+step. A rewind happens *after* `turn/end`, so those types
 * can never stand in for a rolled-back tail — the old `developer/message`
 * placeholder is what produced `developer/message turn must be a non-negative
 * safe integer` (and, if turn/step were supplied, it would instead fail with
 * `developer/message does not match an open turn and step`).
 *
 * `user/message` is the only surface type outside STEP_EVENT_TYPES: its
 * relationship branch only checks that `source` is an object (and, for a
 * non-append `compact-checkpoint`, ownership). `assertOrdinaryMessage` then only
 * forbids a `developer` role and `tool-result` blocks, so a plain user message
 * with a text block folds cleanly. The client hides every node past the rewind
 * boundary, so this placeholder is model-visible but not shown in the chat UI.
 */
export const ROLLBACK_MARKER = '（用户撤回了此前的消息。）'

const SHADOW_CANDIDATES = [
  {
    name: 'user-note',
    type: 'user/message',
    data: (startSeq, endSeq) => ({
      id: `dsh-rollback-shadow-${startSeq}-${endSeq}`,
      role: 'user',
      content: [{ type: 'text', text: ROLLBACK_MARKER }],
      source: { kind: 'user' },
    }),
  },
]

function readBody(request) {
  return new Promise((resolvePromise, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('request body is too large'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

async function writeLog(line) {
  await mkdir(dirname(DIAGNOSTICS_LOG), { recursive: true })
  await appendFile(DIAGNOSTICS_LOG, `${line}\n`, 'utf8')
}

function log(line) {
  void writeLog(`${new Date().toISOString()} ${line}`).catch(() => {})
}

function send(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  response.end(body)
}

// ── session helpers ─────────────────────────────────────────────────────────

function resolveCwd(session) {
  for (const value of [session?.cwd, session?.workingDirectory]) {
    if (typeof value === 'string' && value !== '') return value
  }
  try {
    const total = typeof session?.seq === 'number' ? session.seq : 0
    for (let seq = total - 1; seq >= 0; seq -= 1) {
      const event = session.eventAt?.(seq)
      if (event?.type !== 'working-directory/change') continue
      const data = event.data ?? {}
      for (const value of [data.cwd, data.path, data.workingDirectory, data.directory]) {
        if (typeof value === 'string' && value !== '') return value
      }
    }
  } catch (error) {
    /* cwd stays unknown */
  }
  return undefined
}

/** Seq of the open `turn/start`, or null when the log ends on a closed turn. */
function openTurnSeq(session) {
  const total = typeof session?.seq === 'number' ? session.seq : 0
  for (let seq = total - 1; seq >= 0; seq -= 1) {
    let event
    try {
      event = session.eventAt?.(seq)
    } catch (error) {
      continue
    }
    if (event?.type === 'turn/end') return null
    if (event?.type === 'turn/start') return seq
  }
  return null
}

/**
 * A rewind while a reply is streaming would race the agent: the tail it keeps
 * appending would land past the replacement node and pop back into view. Wait
 * for the turn to close (the client cancels it first) before shadowing.
 */
async function waitForClosedTurn(session, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs
  while (openTurnSeq(session) !== null) {
    if (Date.now() > deadline) return false
    await new Promise((done) => setTimeout(done, 100))
  }
  return true
}

/** Surface events strictly after the boundary, in log order. */
function surfaceSeqsAfter(session, atSeq) {
  const total = typeof session?.seq === 'number' ? session.seq : 0
  const seqs = []
  for (let seq = Math.max(0, atSeq + 1); seq < total; seq += 1) {
    let event
    try {
      event = session.eventAt?.(seq)
    } catch (error) {
      continue
    }
    if (event !== undefined && event !== null && SURFACE_TYPES.has(event.type)) seqs.push(seq)
  }
  return seqs
}

/**
 * Surface node seqs strictly after the boundary, straight from the session's
 * own fold state (`session.surface.nodes`). Scanning raw events is only a
 * fallback: the fold is what a replacement has to cite in `sourceEventSeqs`.
 */
function shadowedNodesAfter(session, atSeq) {
  const nodes = session?.surface?.nodes
  if (Array.isArray(nodes)) {
    const seqs = []
    for (let index = 0; index < nodes.length; index += 1) {
      const seq = nodes[index]
      if (typeof seq !== 'number' || seq <= atSeq) continue
      // Never shadow the protected system head: format v4 refuses any
      // non-`system/message` replacement that covers the protected first
      // surface node ("surface replacement cannot shadow the protected
      // system head").
      if (index === 0 && session?.eventAt?.(seq)?.type === 'system/message') continue
      seqs.push(seq)
    }
    return seqs
  }
  return surfaceSeqsAfter(session, atSeq)
}

/**
 * Every range this plugin has already shadowed in the session, including the
 * ranges written before the browser half started remembering its own keys.
 * The browser derives its hidden set from these ranges, so a reload (or a
 * rewind performed from another window) keeps the transcript consistent.
 */
function shadowedRanges(session) {
  const ranges = []
  const total = typeof session?.seq === 'number' ? session.seq : 0
  for (let seq = 0; seq < total; seq += 1) {
    const event = session.eventAt?.(seq)
    if (event === null || event === undefined) continue
    if (event.type !== 'user/message') continue
    const op = event.surfaceOp
    if (op === null || op === undefined || op.op !== 'replace') continue
    const content = event.data?.content
    const text = Array.isArray(content)
      ? content.map((part) => (part?.type === 'text' ? part.text : '')).join('')
      : ''
    if (text.includes(ROLLBACK_MARKER) === false) continue
    if (typeof op.startSeq !== 'number' || typeof op.endSeq !== 'number') continue
    ranges.push({ startSeq: op.startSeq, endSeq: op.endSeq, seq: event.seq })
  }
  return ranges
}

/**
 * Append the replacement node that shadows the whole rolled-back tail.
 * Returns the accepted candidate, or a description of every rejection.
 */
function shadowRange(session, seqs) {
  const failures = []
  const startSeq = seqs[0]
  const endSeq = seqs[seqs.length - 1]
  for (const candidate of SHADOW_CANDIDATES) {
    try {
      const event = session.append(candidate.type, candidate.data(startSeq, endSeq), {
        surfaceOp: { op: 'replace', startSeq, endSeq },
        sourceEventSeqs: seqs,
      })
      return { candidate: candidate.name, seq: event?.seq }
    } catch (error) {
      failures.push(`${candidate.name}: ${String(error?.message ?? error)}`)
    }
  }
  return { failures }
}

// ── workspace restore ───────────────────────────────────────────────────────

function splitLines(text) {
  if (text === '') return []
  const lines = text.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

function joinLines(lines) {
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`
}

function sideLines(hunk, prefixes) {
  const out = []
  for (const line of hunk.lines) {
    if (prefixes.includes(line[0] === ' ' ? ' ' : line[0])) out.push(line[1] === undefined ? '' : line.slice(1))
  }
  return out
}

/**
 * Undo one turn's file comparison on the current file contents.
 * The hunk anchors are verified first: when the file drifted after the turn we
 * refuse instead of writing a guess, and report it as skipped.
 */
async function revertFile(comparison, cwd) {
  const rawPath = typeof comparison.path === 'string' ? comparison.path : ''
  if (rawPath === '') return { path: '', status: 'skipped', reason: 'no path' }
  const absolute = isAbsolute(rawPath) ? rawPath : resolve(cwd ?? '', rawPath)
  const hunks = Array.isArray(comparison.hunks) ? [...comparison.hunks] : []

  if (comparison.before === false && comparison.after === true) {
    let current
    try {
      current = await readFile(absolute, 'utf8')
    } catch (error) {
      return { path: rawPath, status: 'skipped', reason: 'file is already gone' }
    }
    const created = hunks.flatMap((hunk) => sideLines(hunk, ['+']))
    const currentLines = splitLines(current)
    const matches = created.length === 0 || currentLines.length === created.length
    if (!matches) return { path: rawPath, status: 'skipped', reason: 'file changed after the turn' }
    await rm(absolute, { force: true })
    return { path: rawPath, status: 'deleted' }
  }

  if (comparison.after === false) {
    return { path: rawPath, status: 'skipped', reason: 'file was deleted during the turn' }
  }

  let current
  try {
    current = await readFile(absolute, 'utf8')
  } catch (error) {
    return { path: rawPath, status: 'skipped', reason: 'file is missing' }
  }
  const lines = splitLines(current)
  const ordered = [...hunks].sort((a, b) => b.newStart - a.newStart)
  for (const hunk of ordered) {
    const expected = sideLines(hunk, [' ', '+'])
    const start = hunk.newStart - 1
    const actual = lines.slice(start, start + hunk.newLines)
    const same =
      actual.length === expected.length && actual.every((line, index) => line === expected[index])
    if (!same) return { path: rawPath, status: 'skipped', reason: 'hunk does not match current file' }
    lines.splice(start, hunk.newLines, ...sideLines(hunk, [' ', '-']))
  }
  await writeFile(absolute, joinLines(lines), 'utf8')
  return { path: rawPath, status: 'restored' }
}

/** Revert every recorded turn inside the rolled-back range, newest first. */
async function revertWorkspace(ctx, session, sessionId, atSeq) {
  const changes = ctx.get('workspaceChanges')
  if (changes === undefined || changes === null || typeof changes.diff !== 'function') {
    return { supported: false, restored: [], deleted: [], skipped: [] }
  }
  const cwd = resolveCwd(session)
  const total = typeof session?.seq === 'number' ? session.seq : 0
  const records = []
  for (let seq = total - 1; seq > atSeq; seq -= 1) {
    let event
    try {
      event = session.eventAt?.(seq)
    } catch (error) {
      continue
    }
    if (event?.type !== 'workspace/changes') continue
    let summary
    try {
      summary = changes.summary?.(sessionId, seq)
    } catch (error) {
      summary = undefined
    }
    if (summary === undefined || !Array.isArray(summary?.files)) continue
    records.push({ seq, files: summary.files })
  }
  const restored = []
  const deleted = []
  const skipped = []
  for (const record of records) {
    for (let index = record.files.length - 1; index >= 0; index -= 1) {
      let comparison
      try {
        comparison = await changes.diff(sessionId, record.seq, index)
      } catch (error) {
        skipped.push({ path: record.files[index]?.path ?? '', reason: `diff failed: ${String(error?.message ?? error)}` })
        continue
      }
      if (comparison === undefined || comparison === null || comparison.kind !== 'text') {
        skipped.push({ path: record.files[index]?.path ?? '', reason: 'no text comparison (oversized or refused)' })
        continue
      }
      const result = await revertFile({ ...comparison, path: comparison.path ?? record.files[index]?.path }, cwd)
      if (result.status === 'restored') restored.push(result.path)
      else if (result.status === 'deleted') deleted.push(result.path)
      else skipped.push({ path: result.path, reason: result.reason })
    }
  }
  return { supported: true, restored, deleted, skipped }
}

// ── routes ──────────────────────────────────────────────────────────────────

async function handleRewind(ctx, payload, signal) {
  const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId : ''
  const atSeq = Number.isSafeInteger(payload?.atSeq) && payload.atSeq >= 0 ? payload.atSeq : null
  if (sessionId === '') return { status: 400, body: { ok: false, error: 'sessionId is required' } }
  if (atSeq === null) return { status: 400, body: { ok: false, error: 'atSeq must be a non-negative integer' } }

  const sessions = ctx.get('sessions')
  const session = typeof sessions?.get === 'function' ? sessions.get(sessionId) : undefined
  if (session === undefined || session === null) {
    return { status: 404, body: { ok: false, error: 'session is not live in this host' } }
  }

  const wasOpen = openTurnSeq(session) !== null
  if (wasOpen) {
    const closed = await waitForClosedTurn(session)
    log(`rewind wait ${sessionId} closed=${closed}`)
    if (!closed) {
      return { status: 409, body: { ok: false, error: 'the reply is still running; stop it and retry' } }
    }
  }

  let shadow = { candidate: null, count: 0 }
  let cursor = atSeq
  for (let pass = 0; pass < 3; pass += 1) {
    const seqs = shadowedNodesAfter(session, cursor)
    if (seqs.length === 0) {
      if (pass === 0) log(`rewind shadow ${sessionId} at=${atSeq} nothing to shadow`)
      break
    }
    const result = shadowRange(session, seqs)
    log(
      `rewind shadow ${sessionId} pass=${pass} ${seqs[0]}..${seqs[seqs.length - 1]} count=${seqs.length} -> ${JSON.stringify(result)}`,
    )
    if (result.candidate === undefined) {
      if (pass > 0) break
      return {
        status: 502,
        body: {
          ok: false,
          error: `could not shadow the rolled-back range (${(result.failures ?? []).join('; ').slice(0, 400)})`,
        },
      }
    }
    shadow = {
      candidate: result.candidate,
      count: Number(shadow.count ?? 0) + seqs.length,
      startSeq: seqs[0],
      endSeq: seqs[seqs.length - 1],
      seq: result.seq,
    }
    if (typeof result.seq !== 'number') break
    cursor = result.seq
  }

  let files = { supported: false, restored: [], deleted: [], skipped: [] }
  if (payload?.restoreFiles !== false && signal?.aborted !== true) {
    try {
      files = await revertWorkspace(ctx, session, sessionId, atSeq)
    } catch (error) {
      files = { supported: false, restored: [], deleted: [], skipped: [], error: String(error?.message ?? error) }
    }
    log(`rewind files ${sessionId} -> ${JSON.stringify(files).slice(0, 1200)}`)
  }

  return { status: 200, body: { ok: true, shadow, files } }
}

export function apply(ctx) {
  ctx.inject(['webServer'], (child) => {
    child.effect(() => {
      log('host:apply plugin loaded')
      const disposers = []

      disposers.push(
        child.webServer.register({
          kind: 'exact',
          path: REPORT_ROUTE,
          handler: (request, response) => {
            if (request.method !== 'POST') {
              send(response, 405, { ok: false, error: 'POST only' })
              return
            }
            readBody(request)
              .then(async (raw) => {
                let payload = raw
                try {
                  payload = JSON.parse(raw)
                } catch (error) {
                  /* keep the raw text */
                }
                const summary = typeof payload === 'string' ? payload : JSON.stringify(payload)
                await writeLog(`${new Date().toISOString()} client:${summary.slice(0, 4000)}`)
                send(response, 200, { ok: true })
              })
              .catch((error) => {
                log(`client:report-error ${String(error)}`)
                send(response, 400, { ok: false, error: String(error) })
              })
          },
        }),
      )

      disposers.push(
        child.webServer.register({
          kind: 'exact',
          path: REWIND_ROUTE,
          handler: (request, response) => {
            if (request.method !== 'POST') {
              send(response, 405, { ok: false, error: 'POST only' })
              return
            }
            const controller = new AbortController()
            request.once('close', () => controller.abort())
            readBody(request)
              .then(async (raw) => {
                let payload
                try {
                  payload = JSON.parse(raw)
                } catch (error) {
                  send(response, 400, { ok: false, error: 'invalid JSON body' })
                  return
                }
                const result = await handleRewind(ctx, payload, controller.signal)
                send(response, result.status, result.body)
              })
              .catch((error) => {
                log(`rewind-error ${String(error?.stack ?? error)}`)
                send(response, 500, { ok: false, error: String(error?.message ?? error) })
              })
          },
        }),
      )

      disposers.push(
        child.webServer.register({
          kind: 'exact',
          path: RANGES_ROUTE,
          handler: (request, response) => {
            if (request.method !== 'POST') {
              send(response, 405, { ok: false, error: 'POST only' })
              return
            }
            readBody(request)
              .then((raw) => {
                let payload
                try {
                  payload = JSON.parse(raw)
                } catch (error) {
                  send(response, 400, { ok: false, error: 'invalid JSON body' })
                  return
                }
                const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId : ''
                if (sessionId === '') {
                  send(response, 400, { ok: false, error: 'sessionId is required' })
                  return
                }
                const sessions = ctx.get('sessions')
                const session = typeof sessions?.get === 'function' ? sessions.get(sessionId) : undefined
                if (session === undefined || session === null) {
                  send(response, 404, { ok: false, error: 'session is not live in this host' })
                  return
                }
                send(response, 200, { ok: true, ranges: shadowedRanges(session) })
              })
              .catch((error) => {
                log(`ranges-error ${String(error?.stack ?? error)}`)
                send(response, 500, { ok: false, error: String(error?.message ?? error) })
              })
          },
        }),
      )

      return () => {
        for (const dispose of disposers) {
          if (typeof dispose === 'function') dispose()
        }
      }
    }, 'message-rollback: routes')
  })

  // Client side of the story: does the host know our browser bundle at all?
  // `clientModules.graph()` is exactly what the page receives as `__DSH_BOOT__`.
  ctx.inject(['clientModules'], (scope) => {
    scope.effect(() => {
      const modules = scope.clientModules
      if (modules === undefined || modules === null) {
        log('host:graph(skipped) clientModules service is not available')
        return () => {}
      }
      const report = (why) => {
        try {
          const graph = typeof modules.graph === 'function' ? modules.graph() : undefined
          const rows = Array.isArray(graph) ? graph : Array.isArray(graph?.entries) ? graph.entries : []
          const ids = rows.map((row) => row.id)
          const ours = ids.filter((id) => String(id).includes('message-rollback'))
          const clientPath = typeof modules.clientPath === 'function' ? modules.clientPath('dsh-message-rollback') : undefined
          log(`host:graph(${why}) entries=${ids.length} ours=${JSON.stringify(ours)} clientPath=${JSON.stringify(clientPath)}`)
        } catch (error) {
          log(`host:graph-error(${why}) ${String(error)}`)
        }
      }
      report('apply')
      const stop = typeof modules.onGraphChanged === 'function' ? modules.onGraphChanged(() => report('changed')) : undefined
      return () => {
        if (typeof stop === 'function') stop()
      }
    }, 'message-rollback: client graph introspection')
  })
}

/** Internals for the offline harness (`_test_rollback_host.mjs`). */
export const __test = {
  SURFACE_TYPES,
  SHADOW_CANDIDATES,
  readBody,
  resolveCwd,
  openTurnSeq,
  waitForClosedTurn,
  surfaceSeqsAfter,
  shadowedNodesAfter,
  shadowRange,
  shadowedRanges,
  splitLines,
  joinLines,
  sideLines,
  revertFile,
  revertWorkspace,
  handleRewind,
}