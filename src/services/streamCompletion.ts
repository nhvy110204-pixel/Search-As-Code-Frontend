import type { CitationSource, MessageStats } from '@/types/chat'

export type StreamCompletionCallback = (
  stats?: MessageStats,
  citations?: CitationSource[],
  finalContent?: string,
  metadata?: { isFallback?: boolean; executionMode?: string; isReplay?: boolean },
) => void

export type StreamEndReason = 'eof' | 'abort' | 'error'

export function createStreamCompletion(callback?: StreamCompletionCallback) {
  let hasMessageDone = false
  let finished = false
  let completion: [MessageStats?, CitationSource[]?, string?, { isFallback?: boolean; executionMode?: string; isReplay?: boolean }?] = []

  return {
    messageDone(
      stats?: MessageStats,
      citations?: CitationSource[],
      finalContent?: string,
      metadata?: { isFallback?: boolean; executionMode?: string; isReplay?: boolean },
    ) {
      if (hasMessageDone) return
      hasMessageDone = true
      completion = [stats, citations, finalContent, metadata]
    },
    finish(reason: StreamEndReason = 'eof') {
      if (finished) return
      finished = true
      if (reason !== 'eof') return
      if (hasMessageDone) callback?.(...completion)
      else callback?.()
    },
  }
}
