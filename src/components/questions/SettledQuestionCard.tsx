import { useState } from 'react'
import { IconChevronDownOutline14, IconChevronUpOutline14 } from '@/components/ui'
import { AssistantMarkdown } from '@/components/chat/AssistantMarkdown'
import type { SettledQuestionCard as SettledQuestionCardData } from '@/types/chat'
import css from './SettledQuestionCard.module.css'

const PLAN_VERDICTS = {
  approved: 'Kế hoạch đã được phê duyệt',
  rejected: 'Kế hoạch đã bị từ chối',
  timeout: 'Không nhận được phê duyệt',
} as const

/**
 * Read-only transcript record of a settled ask_user / plan review
 * (harness AskQuestionCard): questions in tertiary, answers in primary,
 * skipped answers labelled instead of blank.
 */
export function SettledQuestionCard({ card }: { card: SettledQuestionCardData }) {
  const [planOpen, setPlanOpen] = useState(false)

  if (card.kind === 'plan_review') {
    const verdict = PLAN_VERDICTS[card.decision ?? 'timeout']
    return (
      <div className={css.card}>
        <div className={css.verdictRow}>
          <p className={css.verdict}>{verdict}</p>
          {card.planContent && (
            <button
              type="button"
              className={css.toggle}
              aria-expanded={planOpen}
              onClick={() => setPlanOpen((open) => !open)}
            >
              {planOpen ? 'Ẩn kế hoạch' : 'Xem kế hoạch'}
              {planOpen ? <IconChevronUpOutline14 size={14} /> : <IconChevronDownOutline14 size={14} />}
            </button>
          )}
        </div>
        {planOpen && card.planContent && (
          <div className={css.planBody}>
            <AssistantMarkdown content={card.planContent} />
          </div>
        )}
      </div>
    )
  }

  return (
    <dl className={css.card}>
      {card.items.map((item, index) => (
        <div className={css.item} key={`${item.question}-${index}`}>
          <dt className={css.question}>{item.question}</dt>
          <dd className={css.answer}>
            {item.skipped || !item.answer ? (
              <span className={css.skipped}>Đã bỏ qua</span>
            ) : (
              item.answer
                .split('\n')
                .map((line, lineIndex) => (
                  <span className={css.answerLine} key={lineIndex}>
                    {line}
                  </span>
                ))
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
