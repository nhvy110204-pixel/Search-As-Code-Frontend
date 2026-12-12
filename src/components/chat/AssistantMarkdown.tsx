import { memo } from 'react'
import { MarkdownText } from '@/components/ui/markdown/MarkdownText'
import { citationOpenLabel } from '@/components/conversation/CitationEvidence'
import type { CitationSource } from '@/types/chat'
import css from './AssistantMarkdown.module.css'

export interface AssistantMarkdownProps {
  content: string
  streaming?: boolean
  interrupted?: boolean
  citations?: CitationSource[]
  onOpenCitation?: (index: number) => void
}

export const AssistantMarkdown = memo(function AssistantMarkdown({
  content,
  streaming = false,
  interrupted = false,
  citations = [],
  onOpenCitation,
}: AssistantMarkdownProps) {
  if (!content && !streaming && !interrupted) return null

  const citationDisplayIndexes = new Map(
    citations.map((citation, position) => [citation.index, position + 1]),
  )

  return (
    <div className={css.root} data-streaming={streaming || undefined}>
      <div className={css.body}>
        <MarkdownText
          text={content || ''}
          streaming={streaming}
          codeLabels={{ copyLabel: 'Sao chép', copiedLabel: 'Đã sao chép' }}
          citationMarkers={onOpenCitation ? {
            indexes: new Set(citations.map((citation) => citation.index)),
            displayIndexes: citationDisplayIndexes,
            labels: new Map(citations.map((citation) => [
              citation.index,
              citationOpenLabel(citation, citationDisplayIndexes.get(citation.index) ?? citation.index),
            ])),
            onOpen: onOpenCitation,
          } : undefined}
        />
        {interrupted && <span className={css.stopped}>Đã dừng phản hồi</span>}
      </div>
    </div>
  )
})
