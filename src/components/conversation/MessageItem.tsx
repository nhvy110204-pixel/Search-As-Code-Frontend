import { useCallback, useMemo, useState } from 'react'
import type { ChatMessage, ToolStep, CitationSource } from '@/types/chat'
import { ReasoningRow } from './ReasoningRow'
import { AssistantMarkdown } from '@/components/chat/AssistantMarkdown'
import {
  TerminalBlock, DiffBlock, ReadBlock, SearchBlock, WebBlock, DisclosureRow,
  IconCodeOutline16
} from '@/components/ui'
import { MessageFeedbackActions } from '@/components/feedback/MessageFeedbackActions'
import { ProducedFiles } from '@/components/deliverables/ProducedFiles'
import { MessageImage } from '@/components/attachment/MessageImage'
import { MessageIconActions } from '@/components/chat/MessageIconActions'
import { StatsLine } from '@/components/chat/StatsLine'
import { DocumentPreviewModal } from '@/components/projects/DocumentPreviewModal'
import { CitationEvidenceList, CitationPreviewModal } from './CitationEvidence'
import css from './MessageItem.module.css'

export interface MessageItemProps {
  message: ChatMessage
  isStreamingTail?: boolean
  onFeedback?: (val: 'like' | 'dislike' | null) => void
  onOpenImage?: (url: string) => void
}

function renderStepBlock(step: ToolStep) {
  switch (step.type) {
    case 'terminal': {
      const isGeneratedCode = step.id.startsWith('step-code-')
      const output = isGeneratedCode
        ? step.output
          .replace(/^```[^\r\n]*\r?\n/, '')
          .replace(/\r?\n```\s*$/, '')
        : step.output
      return (
        <TerminalBlock
          key={step.id}
          command={step.title}
          output={output}
          running={step.status === 'running'}
          exitCode={step.status === 'error' ? 1 : 0}
          maxLines={isGeneratedCode ? 8 : undefined}
          className={isGeneratedCode ? css.generatedCode : undefined}
          outputClassName={isGeneratedCode ? css.generatedCodeOutput : undefined}
        />
      )
    }
    case 'diff':
      return (
        <DiffBlock
          key={step.id}
          diffs={[{ path: step.title, oldText: null, newText: step.output }]}
        />
      )
    case 'search':
      return (
        <SearchBlock
          key={step.id}
          kind="matches"
          truncated={false}
          total={1}
          files={[{ path: step.title || 'search-result', matches: [{ lineNumber: 1, line: step.output }] }]}
        />
      )
    case 'web':
      return (
        <WebBlock
          key={step.id}
          kind="fetch"
          url={step.title}
          statusCode={step.status === 'error' ? 500 : 200}
          truncated={false}
        />
      )
    case 'read':
      return (
        <ReadBlock
          key={step.id}
          label={step.title}
          lines={step.output.split('\n').map((text, idx) => ({ number: idx + 1, text }))}
          totalLines={step.output.split('\n').length}
        />
      )
    default:
      return (
        <DisclosureRow
          key={step.id}
          icon={<IconCodeOutline16 size={14} />}
          title={step.title}
          open={false}
          expandable
          onToggle={() => {}}
        >
          <pre style={{ padding: 8, fontSize: 12 }}>{step.output}</pre>
        </DisclosureRow>
      )
  }
}

export function MessageItem({
  message,
  isStreamingTail = false,
  onFeedback,
  onOpenImage,
}: MessageItemProps) {
  const isUser = message.role === 'user'
  const [feedback, setFeedback] = useState<'like' | 'dislike' | null>(message.feedback || null)
  const [previewDocId, setPreviewDocId] = useState<string | null>(null)
  const [previewEvidenceIndex, setPreviewEvidenceIndex] = useState<number | null>(null)
  const previewableCitations = useMemo(
    () => (message.citations || []).filter((citation) =>
      Boolean(
        citation.documentId &&
        citation.previewUrl?.startsWith('/api/v1/source-preview/documents/') &&
        /^[0-9a-f]{64}$/.test(citation.sourceDigest || '') &&
        Number.isInteger(citation.pageIndex ?? (citation.pageNumber ? citation.pageNumber - 1 : undefined)),
      ),
    ),
    [message.citations],
  )
  const activePreviewCitation = previewableCitations.find(
    (citation) => citation.index === previewEvidenceIndex,
  ) || null
  const activePreviewPosition = activePreviewCitation
    ? previewableCitations.indexOf(activePreviewCitation)
    : -1

  const handleFeedback = (val: 'like' | 'dislike' | null) => {
    setFeedback(val)
    onFeedback?.(val)
  }

  const handleOpenCitation = useCallback((citation: CitationSource) => {
    if (previewableCitations.includes(citation)) {
      setPreviewDocId(null)
      setPreviewEvidenceIndex(citation.index)
    } else if (citation.documentId) {
      setPreviewEvidenceIndex(null)
      setPreviewDocId(citation.documentId)
    }
  }, [previewableCitations])

  const handleOpenCitationMarker = useCallback((index: number) => {
    const citation = message.citations?.find((item) => item.index === index)
    if (citation) handleOpenCitation(citation)
  }, [handleOpenCitation, message.citations])

  const closeCitationPreview = useCallback(() => setPreviewEvidenceIndex(null), [])
  const navigateCitationPreview = useCallback((direction: -1 | 1) => {
    const next = previewableCitations[activePreviewPosition + direction]
    if (next) setPreviewEvidenceIndex(next.index)
  }, [activePreviewPosition, previewableCitations])

  if (isUser) {
    return (
      <div className={css.userRow}>
        <div className={css.userStack}>
          {message.attachments && message.attachments.length > 0 && (
            <MessageImage
              attachments={message.attachments}
              onOpenLightbox={onOpenImage}
            />
          )}

          {message.content && (
            <div className={css.bubble} data-role="user-bubble">
              {message.content}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
      {/* 1. Reasoning CoT disclosure row */}
      {isStreamingTail && (message.reasoning || message.isThinking) && (
        <ReasoningRow
          text={message.reasoning || ''}
          running={isStreamingTail && !!message.isThinking}
        />
      )}

      {/* 2. Tool Execution Steps */}
      {isStreamingTail && message.steps && message.steps.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {message.steps.map(renderStepBlock)}
        </div>
      )}

      {/* 3. Assistant Markdown Content */}
      {message.isFallback && (
        <span className={css.fallbackBadge}>Câu trả lời dự phòng · {message.executionMode || 'direct_rag'}</span>
      )}
      {message.content && (
        <AssistantMarkdown
          content={message.content}
          citations={message.citations}
          onOpenCitation={handleOpenCitationMarker}
        />
      )}

      {/* 4. Validated citation evidence cards */}
      {message.citations && message.citations.length > 0 && (
        <CitationEvidenceList citations={message.citations} onOpen={handleOpenCitation} />
      )}

      {/* 5. Produced Artifacts / Files */}
      {message.producedFiles && message.producedFiles.length > 0 && (
        <ProducedFiles files={message.producedFiles} />
      )}

      {/* 6. Message Action Bar (Copy, Stats, Thumbs Up/Down) */}
      {!isStreamingTail && message.content && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <MessageIconActions text={message.content} time={message.timestamp} />
          <MessageFeedbackActions feedback={feedback} onFeedback={handleFeedback} />
        </div>
      )}

      {message.stats && !isStreamingTail && (
        <StatsLine stats={message.stats} />
      )}

      {/* Document Preview Modal on citation click */}
      <DocumentPreviewModal
        documentId={previewDocId}
        onClose={() => setPreviewDocId(null)}
      />
      <CitationPreviewModal
        citation={activePreviewCitation}
        position={activePreviewPosition}
        total={previewableCitations.length}
        onClose={closeCitationPreview}
        onNavigate={navigateCitationPreview}
      />
    </div>
  )
}
