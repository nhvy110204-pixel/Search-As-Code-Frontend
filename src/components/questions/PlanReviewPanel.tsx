import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import {
  Button, StateDot, Tooltip, IconChevronDownOutline14, IconChevronUpOutline14
} from '@/components/ui'
import { AssistantMarkdown } from '@/components/chat/AssistantMarkdown'
import css from './PlanReviewPanel.module.css'

export interface PlanReviewPanelProps {
  planContent: string
  onApprove: () => void
  onReject: () => void
  /** A decision is in flight: both buttons freeze (harness ``busy``). */
  busy?: boolean
  /** Delivery failure shown in the footer feedback slot (role=status). */
  feedback?: string | null
  /** Epoch ms when the review wait expires; drives the strip countdown. */
  expiresAt?: number | null
}

/** Plain-text first heading of the plan markdown (harness summary title). */
function summaryTitle(plan: string): string {
  const heading = plan
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^#{1,6}\s*/, ''))
    .find((line) => line.length > 0)
  return heading ? heading.replace(/\*\*/g, '').trim() : 'Kế hoạch thực thi'
}

/** Plain-text first paragraph after the heading (harness summary body). */
function summaryDescription(plan: string): string {
  const lines = plan.split(/\r?\n/)
  const body: string[] = []
  let seenHeading = false
  for (const raw of lines) {
    const line = raw.trim()
    if (!seenHeading && line.startsWith('#')) {
      seenHeading = true
      continue
    }
    if (!seenHeading) continue
    if (line.length === 0) {
      if (body.length > 0) break
      continue
    }
    body.push(
      line
        .replace(/\*\*/g, '')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'),
    )
  }
  return body.join(' ').trim()
}

function formatRemaining(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}s`
}

export function PlanReviewPanel({
  planContent,
  onApprove,
  onReject,
  busy = false,
  feedback = null,
  expiresAt = null,
}: PlanReviewPanelProps) {
  const [expanded, setExpanded] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!expiresAt) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [expiresAt])

  const summary = useMemo(
    () => ({
      title: summaryTitle(planContent),
      description: summaryDescription(planContent),
    }),
    [planContent],
  )
  const remainingSeconds =
    expiresAt != null ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : null

  return (
    <div className={css.frame}>
      <div className={css.card} aria-busy={busy}>
        <div className={css.strip}>
          <StateDot state={busy ? 'ongoing' : 'warning'} />
          <span>Đang đợi xem xét và duyệt kế hoạch (Plan Review)</span>
          <div className={css.previewActions}>
            {remainingSeconds != null && (
              <span
                className={clsx(css.waitStatus, remainingSeconds <= 60 && css.waitStatusUrgent)}
                role="status"
              >
                {remainingSeconds > 0 ? `Còn ${formatRemaining(remainingSeconds)}` : 'Hết thời gian chờ'}
              </span>
            )}
            <Tooltip label={expanded ? 'Ẩn kế hoạch đầy đủ' : 'Xem toàn bộ kế hoạch'} delayMs={300}>
              <button
                type="button"
                className={css.iconButton}
                aria-expanded={expanded}
                aria-label={expanded ? 'Ẩn kế hoạch đầy đủ' : 'Xem toàn bộ kế hoạch'}
                disabled={busy}
                onClick={() => setExpanded((open) => !open)}
              >
                {expanded ? <IconChevronUpOutline14 size={16} /> : <IconChevronDownOutline14 size={16} />}
              </button>
            </Tooltip>
          </div>
        </div>

        <div className={css.body}>
          {expanded ? (
            <AssistantMarkdown content={planContent} />
          ) : (
            <div className={css.summary}>
              <h3 className={css.summaryTitle}>{summary.title}</h3>
              {summary.description && (
                <p className={css.summaryDescription}>{summary.description}</p>
              )}
              <p className={css.summaryHint}>
                Bấm nút mở rộng phía trên để xem toàn bộ kế hoạch trước khi phê duyệt.
              </p>
            </div>
          )}
        </div>

        <div className={css.footer}>
          <div className={css.feedback} role="status">{feedback}</div>
          <div className={css.actions}>
            <Button
              variant="outline"
              disabled={busy}
              onClick={onReject}
            >
              Từ chối kế hoạch
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={onApprove}
            >
              Phê duyệt kế hoạch
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
