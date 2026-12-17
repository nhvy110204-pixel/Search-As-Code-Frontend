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
import { CitationEvidenceList } from './CitationEvidence'
import { SettledQuestionCard } from '@/components/questions/SettledQuestionCard'
import { useRightPanelStore } from '@/store/useRightPanelStore'
import { useChatStore } from '@/store/useChatStore'
import css from './MessageItem.module.css'

export interface MessageItemProps {
  message: ChatMessage
  sessionId?: string
  isStreamingTail?: boolean
  onFeedback?: (val: 'like' | 'dislike' | null) => void
  onOpenImage?: (url: string) => void
}

function sanitizeStepOutput(output: string): string {
  if (!output) return output
  const cleanedLines = output
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim()
      if (!trimmed) return true
      if (/^UserWarning:\s*Qdrant client version/i.test(trimmed)) return false
      if (/^WARNING:psycopg:unknown PostgreSQL timezone/i.test(trimmed)) return false
      if (/warnings\.warn\(/.test(trimmed)) return false
      return true
    })
  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n*STDERR:\s*$/i, '')
    .trim()
}

/**
 * Citation indexes already rendered as inline [n] markers in the body.
 * Fenced/inline code is excluded first: the markdown renderer never turns
 * code text into a marker, so a "[1]" shown as code must not suppress the
 * fallback chip for that source.
 */
function referencedCitationIndexes(content: string | undefined): Set<number> {
  const indexes = new Set<number>()
  if (!content) return indexes
  const prose = content
    .replace(/(?:```|~~~)[\s\S]*?(?:```|~~~|$)/g, '')
    .replace(/`[^`\n]*`/g, '')
  for (const match of prose.matchAll(/\[(\d+)\]/g)) {
    indexes.add(Number(match[1]))
  }
  return indexes
}

type StepGroup =
  | { kind: 'search'; steps: ToolStep[] }
  | { kind: 'single'; step: ToolStep }

/** Consecutive retrieval previews collapse into one timeline row (samples
 *  surface one "retrieve" call, not one row per chunk). */
function groupSteps(steps: ToolStep[]): StepGroup[] {
  const groups: StepGroup[] = []
  for (const step of steps) {
    const last = groups[groups.length - 1]
    if (step.type === 'search' && last?.kind === 'search') {
      last.steps.push(step)
    } else if (step.type === 'search') {
      groups.push({ kind: 'search', steps: [step] })
    } else {
      groups.push({ kind: 'single', step })
    }
  }
  return groups
}

function friendlyStep(step: ToolStep): { title: string; sub?: string } {
  if (step.id.startsWith('step-code-')) {
    return { title: 'Sinh mã tìm kiếm', sub: 'Search-as-Code (Python)' }
  }
  if (step.id.startsWith('step-exec-')) {
    return { title: step.title.replace('Thực thi Sandbox', 'Thực thi trong sandbox') }
  }
  switch (step.type) {
    case 'read':
      return { title: 'Đọc tài liệu', sub: step.title }
    case 'web':
      return { title: 'Truy xuất trang web', sub: step.title }
    case 'diff':
      return { title: 'Thay đổi tệp', sub: step.title }
    case 'search':
      return { title: step.title }
    default:
      return { title: step.title }
  }
}

function StepStatusIcon({ status }: { status?: ToolStep['status'] }) {
  if (status === 'running') {
    return <span className={`${css.stepIcon} ${css.stepIconRunning}`} aria-hidden="true" />
  }
  if (status === 'error') {
    return (
      <span className={`${css.stepIcon} ${css.stepIconError}`} aria-hidden="true">
        ✕
      </span>
    )
  }
  return (
    <span className={`${css.stepIcon} ${css.stepIconOk}`} aria-hidden="true">
      ✓
    </span>
  )
}

function StepGroupRow({ group }: { group: StepGroup }) {
  const [open, setOpen] = useState(false)
  const steps = group.kind === 'search' ? group.steps : [group.step]
  const status: ToolStep['status'] = steps.some((s) => s.status === 'error')
    ? 'error'
    : steps.some((s) => s.status === 'running')
      ? 'running'
      : 'ok'
  const first = steps[0]
  const label = group.kind === 'search'
    ? {
        title: `Truy xuất bằng chứng · ${steps.length} đoạn`,
        sub: first ? friendlyStep(first).title : undefined,
      }
    : friendlyStep(group.step)

  return (
    <div>
      <button
        type="button"
        className={css.stepRow}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <StepStatusIcon status={status} />
        <span className={css.stepTexts}>
          <span className={css.stepTitle}>{label.title}</span>
          {label.sub && <span className={css.stepSub}>{label.sub}</span>}
        </span>
        <span className={css.stepChevron} data-open={open || undefined} aria-hidden="true" />
      </button>
      {open && <div className={css.stepDetail}>{steps.map(renderStepBlock)}</div>}
    </div>
  )
}

function StepsAccordion({ steps, streaming }: { steps: ToolStep[]; streaming: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const isOpen = streaming || expanded

  return (
    <DisclosureRow
      icon={<IconCodeOutline16 size={14} />}
      title={streaming ? `Đang xử lý · ${steps.length} bước` : `Quá trình xử lý · ${steps.length} bước`}
      open={isOpen}
      expandable
      expandOnRowClick
      onToggle={() => setExpanded((v) => !v)}
    >
      <div className={css.timeline}>
        {groupSteps(steps).map((group, idx) => (
          <StepGroupRow
            key={group.kind === 'search' ? `search-${group.steps[0]?.id ?? idx}` : group.step.id}
            group={group}
          />
        ))}
      </div>
    </DisclosureRow>
  )
}

function renderStepBlock(step: ToolStep) {
  switch (step.type) {
    case 'terminal': {
      const isGeneratedCode = step.id.startsWith('step-code-')
      const isSandboxOutput = step.id.startsWith('step-exec-')
      const isAgentOutput = isGeneratedCode || isSandboxOutput
      const rawOutput = isGeneratedCode
        ? step.output
          .replace(/^```[^\r\n]*\r?\n/, '')
          .replace(/\r?\n```\s*$/, '')
        : sanitizeStepOutput(step.output)
      return (
        <TerminalBlock
          key={step.id}
          command={step.title}
          output={rawOutput}
          running={step.status === 'running'}
          exitCode={step.status === 'error' ? 1 : 0}
          maxLines={isGeneratedCode ? 8 : undefined}
          className={isGeneratedCode ? css.generatedCode : undefined}
          outputDimmed={isAgentOutput}
          copyable={!isAgentOutput}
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
      // Timeline evidence previews: muted and not copyable, same treatment
      // as generated code / sandbox output above.
      return (
        <SearchBlock
          key={step.id}
          kind="matches"
          truncated={false}
          total={1}
          dimmed
          copyable={false}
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
  sessionId,
  isStreamingTail = false,
  onFeedback,
  onOpenImage,
}: MessageItemProps) {
  const isUser = message.role === 'user'
  const [feedback, setFeedback] = useState<'like' | 'dislike' | null>(message.feedback || null)
  const [previewDocId, setPreviewDocId] = useState<string | null>(null)
  const openPdfPage = useRightPanelStore((state) => state.openPdfPage)
  const forkSession = useChatStore((state) => state.forkSession)
  const activeSessionId = useChatStore((state) => state.activeSessionId)
  const targetSessionId = sessionId || activeSessionId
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

  const handleFeedback = (val: 'like' | 'dislike' | null) => {
    setFeedback(val)
    onFeedback?.(val)
  }

  const handleOpenCitation = useCallback((citation: CitationSource) => {
    if (sessionId && previewableCitations.includes(citation)) {
      openPdfPage(sessionId, citation)
    } else if (citation.documentId) {
      setPreviewDocId(citation.documentId)
    }
  }, [openPdfPage, previewableCitations, sessionId])

  const handleOpenCitationMarker = useCallback((index: number) => {
    const citation = message.citations?.find((item) => item.index === index)
    if (citation) handleOpenCitation(citation)
  }, [handleOpenCitation, message.citations])

  // Inline [n] markers are the single affordance when present; chips below
  // cover only citations the body never referenced (displayIndex stays the
  // citation's position in the full list, matching the inline numbering).
  const unreferencedCitations = useMemo(() => {
    const referenced = referencedCitationIndexes(message.content)
    return (message.citations || [])
      .map((citation, position) => ({ citation, displayIndex: position + 1 }))
      .filter(({ citation }) => !referenced.has(citation.index))
  }, [message.content, message.citations])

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
      {/* 1. Safe progress updates (kept collapsed after completion) */}
      {message.isThinking && (
        <ReasoningRow
          text={message.reasoning || ''}
          running={isStreamingTail && !!message.isThinking}
        />
      )}

      {/* 2. Tool Execution Steps (visible live while streaming, collapsible after completion) */}
      {message.steps && message.steps.length > 0 && (
        <StepsAccordion steps={message.steps} streaming={isStreamingTail} />
      )}

      {/* 2b. Settled ask_user / plan-review record (harness AskQuestionCard) */}
      {message.questionCard && <SettledQuestionCard card={message.questionCard} />}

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

      {/* 4. Compact [n] chips only for citations not already cited inline */}
      {unreferencedCitations.length > 0 && (
        <CitationEvidenceList items={unreferencedCitations} onOpen={handleOpenCitation} />
      )}

      {/* 5. Produced Artifacts / Files */}
      {message.producedFiles && message.producedFiles.length > 0 && (
        <ProducedFiles files={message.producedFiles} />
      )}

      {/* 6. Message Action Bar (Copy, Fork, Thumbs Up/Down, Timestamp) */}
      {!isStreamingTail && message.content && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', marginTop: 4 }}>
          <MessageIconActions
            text={message.content}
            time={message.timestamp}
            onFork={targetSessionId ? () => forkSession(targetSessionId, message.id) : undefined}
            extraActions={<MessageFeedbackActions feedback={feedback} onFeedback={handleFeedback} />}
          />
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
    </div>
  )
}
