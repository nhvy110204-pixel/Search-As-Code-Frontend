import assert from 'node:assert/strict'
import test from 'node:test'
import type { CitationSource, MessageStats } from '../src/types/chat.ts'
import { createStreamCompletion } from '../src/services/streamCompletion.ts'

type Completion = {
  stats?: MessageStats
  citations?: CitationSource[]
  finalContent?: string
}

function createRecordingCompletion() {
  const calls: Completion[] = []
  const completion = createStreamCompletion((stats, citations, finalContent) => {
    calls.push({ stats, citations, finalContent })
  })
  return { calls, completion }
}

const backendCompletion: Completion = {
  stats: { durationMs: 1200, tokens: 321, tps: 42 },
  citations: [{
    index: 4,
    documentId: 'document-1',
    fileName: 'report.pdf',
    snippet: 'Relevant excerpt',
  }],
  finalContent: 'Answer [4]',
}

test('message.done followed by EOF notifies once and preserves backend payload', () => {
  const { calls, completion } = createRecordingCompletion()

  completion.messageDone(backendCompletion.stats, backendCompletion.citations, backendCompletion.finalContent)
  completion.finish()

  assert.deepEqual(calls, [backendCompletion])
})

test('message.done followed by [DONE] and EOF notifies once', () => {
  const { calls, completion } = createRecordingCompletion()

  completion.messageDone(backendCompletion.stats, backendCompletion.citations, backendCompletion.finalContent)
  completion.finish()
  completion.finish()

  assert.deepEqual(calls, [backendCompletion])
})

test('[DONE] and EOF without message.done use the one-time fallback', () => {
  const { calls, completion } = createRecordingCompletion()

  completion.finish()
  completion.finish()

  assert.deepEqual(calls, [{ stats: undefined, citations: undefined, finalContent: undefined }])
})

test('repeated message.done events cannot replace the first backend payload', () => {
  const { calls, completion } = createRecordingCompletion()
  const laterCompletion: Completion = {
    stats: { durationMs: 9, tokens: 2, tps: 1 },
    citations: [],
    finalContent: 'duplicate',
  }

  completion.messageDone(backendCompletion.stats, backendCompletion.citations, backendCompletion.finalContent)
  completion.messageDone(laterCompletion.stats, laterCompletion.citations, laterCompletion.finalContent)
  completion.finish()

  assert.deepEqual(calls, [backendCompletion])
})

test('abort before EOF does not report successful completion', () => {
  const { calls, completion } = createRecordingCompletion()

  completion.messageDone(backendCompletion.stats, backendCompletion.citations, backendCompletion.finalContent)
  completion.finish('abort')

  assert.deepEqual(calls, [])
})

test('stream failure before EOF does not report successful completion', () => {
  const { calls, completion } = createRecordingCompletion()

  completion.messageDone(backendCompletion.stats, backendCompletion.citations, backendCompletion.finalContent)
  completion.finish('error')

  assert.deepEqual(calls, [])
})
