import { Button, StateDot } from '@/components/ui'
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
}

export function PlanReviewPanel({
  planContent,
  onApprove,
  onReject,
  busy = false,
  feedback = null,
}: PlanReviewPanelProps) {
  return (
    <div className={css.frame}>
      <div className={css.card} aria-busy={busy}>
        <div className={css.strip}>
          <StateDot state={busy ? 'ongoing' : 'warning'} />
          <span>Đang đợi xem xét và duyệt kế hoạch (Plan Review)</span>
        </div>

        <div className={css.body}>
          <AssistantMarkdown content={planContent} />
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
