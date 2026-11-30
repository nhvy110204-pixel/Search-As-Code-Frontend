import type { CitationSource, MessageStats } from '@/types/chat'

export type StreamCompletionCallback = (
  stats?: MessageStats,
  citations?: CitationSource[],
  finalContent?: string,
) => void

export type StreamEndReason = 'eof' | 'abort' | 'error'

export function createStreamCompletion(callback?: StreamCompletionCallback) {
  let hasMessageDone = false
  let finished = false
  let completion: [MessageStats?, CitationSource[]?, string?] = []

  return {
    messageDone(
      stats?: MessageStats,
      citations?: CitationSource[],
      finalContent?: string,
    ) {
      if (hasMessageDone) return
      hasMessageDone = true
      completion = [stats, citations, finalContent]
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
