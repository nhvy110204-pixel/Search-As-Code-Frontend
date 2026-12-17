import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import clsx from 'clsx'
import {
  Button, Tooltip, IconCheckOutline16, IconChevronDownOutline14, IconChevronLeftOutline14,
  IconChevronRightOutline14, IconChevronUpOutline14, IconEditOutline16
} from '@/components/ui'
import { AssistantMarkdown } from '@/components/chat/AssistantMarkdown'
import css from './QuestionComposer.module.css'

export interface QuestionOption {
  label: string
  description?: string
  recommended?: boolean
}

export interface QuestionItem {
  id: string
  question: string
  /** Supporting detail rendered as markdown under the question (the model's
      ``context``); kept out of the answer value. Mirrors the harness
      ``detail`` field of an AskUserQuestionItem. */
  context?: string
  options?: QuestionOption[]
  isMultiSelect?: boolean
}

export interface QuestionComposerProps {
  questions: QuestionItem[]
  onSubmit: (answers: Record<string, string | string[]>) => void
  onSkip?: () => void
  /** A submission is in flight: the whole surface freezes (harness ``locked``). */
  busy?: boolean
  /** Delivery failure shown in the footer feedback slot (role=status). */
  feedback?: string | null
  /** Epoch ms when the wait expires; drives the header countdown. */
  expiresAt?: number | null
}

function formatRemaining(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}s`
}

/**
 * Split the conventional recommendation suffix without changing the answer
 * value (harness ``parseRecommendedLabel``): ``"Ngắn gọn (recommended)"``
 * displays as "Ngắn gọn" with a badge, but submits the original label.
 */
export function parseRecommendedLabel(label: string): { label: string; recommended: boolean } {
  const suffix = /\s*(?:\((?:recommended|\u0111\u1ec1 xu\u1ea5t|khu\u00ean d\u00f9ng|\u63a8\u8350)\)|\uFF08(?:recommended|\u0111\u1ec1 xu\u1ea5t|khu\u00ean d\u00f9ng|\u63a8\u8350)\uFF09)\s*$/i
  return suffix.test(label)
    ? { label: label.replace(suffix, ''), recommended: true }
    : { label, recommended: false }
}

/** Implicit draft selection: marked choices, or a marked first choice. */
function recommendedOptions(question: QuestionItem): string[] {
  const labels = (question.options ?? []).map((option) => option.label)
  const candidates = question.isMultiSelect ? labels : labels.slice(0, 1)
  return candidates.filter((label) => parseRecommendedLabel(label).recommended)
}

/** Whether a text-field key event belongs to an active IME composition. */
function isComposing(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return event.nativeEvent.isComposing || Reflect.get(event.nativeEvent, 'keyCode') === 229
}

interface AnswerFieldProps {
  variant: 'inline' | 'block'
  value: string
  placeholder: string
  disabled: boolean
  autoFocus?: boolean
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
}

/**
 * Auto-growing free-text answer (harness AnswerField): a textarea over a
 * hidden mirror that owns the height, so a long answer soft-wraps and
 * Shift+Enter breaks a line. Mirror and textarea MUST share font,
 * line-height, padding and wrapping rules or the heights diverge.
 */
function AnswerField(props: AnswerFieldProps) {
  return (
    <div className={clsx(css.field, props.variant === 'inline' ? css.customInline : css.customBlock)}>
      <div aria-hidden className={css.fieldMirror}>{`${props.value}\n`}</div>
      <textarea
        autoFocus={props.autoFocus}
        className={css.fieldInput}
        value={props.value}
        disabled={props.disabled}
        rows={1}
        placeholder={props.placeholder}
        onChange={props.onChange}
        onKeyDown={props.onKeyDown}
      />
    </div>
  )
}

export function QuestionComposer({
  questions,
  onSubmit,
  onSkip,
  busy = false,
  feedback = null,
  expiresAt = null,
}: QuestionComposerProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string | string[]>>(() => {
    const initial: Record<string, string | string[]> = {}
    for (const question of questions) {
      const recommended = recommendedOptions(question)
      if (recommended.length > 0) {
        initial[question.id] = question.isMultiSelect ? recommended : recommended[0]
      }
    }
    return initial
  })
  const [customDraft, setCustomDraft] = useState('')
  const [minimized, setMinimized] = useState(false)
  // Long-copy clamp state (harness title/description preview): measured
  // overflow decides whether the expand toggle exists at all.
  const [titleExpanded, setTitleExpanded] = useState(false)
  const [titleOverflow, setTitleOverflow] = useState(false)
  const titleRef = useRef<HTMLHeadingElement | null>(null)
  const [expandedDescriptions, setExpandedDescriptions] = useState<ReadonlySet<number>>(new Set())
  const [overflowDescriptions, setOverflowDescriptions] = useState<ReadonlySet<number>>(new Set())
  const descriptionRefs = useRef(new Map<number, HTMLElement | null>())
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setTitleExpanded(false)
    setExpandedDescriptions(new Set())
  }, [currentIndex])

  useEffect(() => {
    if (titleExpanded) return
    const el = titleRef.current
    if (el) setTitleOverflow(el.scrollHeight > el.clientHeight + 1)
  }, [questions, currentIndex, titleExpanded, minimized])

  useEffect(() => {
    const overflowing = new Set<number>()
    descriptionRefs.current.forEach((el, idx) => {
      if (el && el.scrollHeight > el.clientHeight + 1) overflowing.add(idx)
    })
    setOverflowDescriptions(overflowing)
  }, [questions, currentIndex, minimized])

  useEffect(() => {
    if (!expiresAt) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [expiresAt])

  const currentQ = questions[currentIndex]
  if (!currentQ) return null

  const remainingSeconds =
    expiresAt != null ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : null

  const locked = busy
  const isMulti = !!currentQ.isMultiSelect
  const currentAnswer = answers[currentQ.id] || (isMulti ? [] : '')
  const hasOptions = (currentQ.options?.length ?? 0) > 0
  // Nothing selected and nothing typed: the primary action stays disabled
  // instead of sending a silently empty answer (harness ``answered``).
  const hasAnswer = Array.isArray(currentAnswer)
    ? currentAnswer.length > 0
    : String(currentAnswer).trim().length > 0

  const handleSelectOption = (label: string) => {
    if (isMulti) {
      const arr = Array.isArray(currentAnswer) ? [...currentAnswer] : []
      const idx = arr.indexOf(label)
      if (idx >= 0) arr.splice(idx, 1)
      else arr.push(label)
      setAnswers((prev) => ({ ...prev, [currentQ.id]: arr }))
    } else {
      setAnswers((prev) => ({ ...prev, [currentQ.id]: label }))
      setCustomDraft('')
      // Single-select advances to the next question (harness ``choose``).
      if (currentIndex < questions.length - 1) {
        setCurrentIndex((prev) => prev + 1)
        setCustomDraft('')
      }
    }
  }

  const handleOptionKeyDown = (label: string, event: KeyboardEvent<HTMLButtonElement>) => {
    // Enter on an option answers with it immediately (harness behaviour).
    if (event.key !== 'Enter') return
    event.preventDefault()
    const nextAnswers = {
      ...answers,
      [currentQ.id]: isMulti ? currentAnswer : label,
    }
    if (!isMulti && currentIndex < questions.length - 1) {
      setAnswers(nextAnswers)
      setCurrentIndex((prev) => prev + 1)
      setCustomDraft('')
    } else {
      onSubmit(nextAnswers)
    }
  }

  const handleCustomChange = (text: string) => {
    setCustomDraft(text)
    if (!isMulti) {
      setAnswers((prev) => ({ ...prev, [currentQ.id]: text }))
    }
  }

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1)
      setCustomDraft('')
    } else {
      onSubmit(answers)
    }
  }

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1)
      setCustomDraft('')
    }
  }

  // Enter continues the flow, Shift+Enter breaks a line (harness).
  const handleCustomKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || isComposing(event)) return
    event.preventDefault()
    if (hasAnswer && !locked) handleNext()
  }

  const detail = currentQ.context?.trim()

  return (
    <div className={css.frame}>
      <section className={clsx(css.card, minimized && css.cardMinimized)} aria-label={currentQ.question}>
        <header className={css.header}>
          <div className={css.headingBlock}>
            <div className={css.eyebrow}>CÂU HỎI TỪ ASSISTANT</div>
            {minimized && <h3 className={css.title}>{currentQ.question}</h3>}
          </div>
          <div className={css.headerActions}>
            {remainingSeconds != null && (
              <span
                className={clsx(css.waitStatus, remainingSeconds <= 60 && css.waitStatusUrgent)}
                role="status"
              >
                {remainingSeconds > 0 ? `Còn ${formatRemaining(remainingSeconds)}` : 'Hết thời gian chờ'}
              </span>
            )}
            <Tooltip label={minimized ? 'Mở rộng' : 'Thu gọn'} delayMs={300}>
              <button
                type="button"
                className={css.iconButton}
                aria-expanded={!minimized}
                aria-label={minimized ? 'Mở rộng' : 'Thu gọn'}
                disabled={locked}
                onClick={() => setMinimized((current) => !current)}
              >
                {minimized ? <IconChevronUpOutline14 size={18} /> : <IconChevronDownOutline14 size={18} />}
              </button>
            </Tooltip>
          </div>
        </header>

        {!minimized && (
          <>
            <div className={css.body}>
              <div className={css.questionTitle}>
                <h2
                  ref={titleRef}
                  className={clsx(
                    css.title,
                    !titleExpanded && css.titlePreview,
                    titleExpanded && css.titleExpanded,
                  )}
                >
                  {currentQ.question}
                </h2>
                {(titleOverflow || titleExpanded) && (
                  <div className={css.copyToggleRow}>
                    <Tooltip label={titleExpanded ? 'Thu gọn' : 'Mở rộng'} delayMs={300}>
                      <button
                        type="button"
                        className={css.iconButton}
                        aria-expanded={titleExpanded}
                        aria-label={titleExpanded ? 'Thu gọn câu hỏi' : 'Mở rộng câu hỏi'}
                        onClick={() => setTitleExpanded((open) => !open)}
                      >
                        {titleExpanded ? <IconChevronUpOutline14 size={16} /> : <IconChevronDownOutline14 size={16} />}
                      </button>
                    </Tooltip>
                  </div>
                )}
              </div>
              {detail && (
                <div className={css.detail}>
                  <AssistantMarkdown content={detail} />
                </div>
              )}

              <div className={css.options} role={isMulti ? 'group' : 'radiogroup'}>
                {currentQ.options?.map((opt, idx) => {
                  const display = parseRecommendedLabel(opt.label)
                  const recommended = opt.recommended ?? display.recommended
                  const isSelected = isMulti
                    ? Array.isArray(currentAnswer) && currentAnswer.includes(opt.label)
                    : currentAnswer === opt.label

                  return (
                    <button
                      key={opt.label}
                      type="button"
                      role={isMulti ? 'checkbox' : 'radio'}
                      aria-checked={isSelected}
                      aria-label={display.label}
                      disabled={locked}
                      className={clsx(css.option, isSelected && css.optionSelected)}
                      onClick={() => handleSelectOption(opt.label)}
                      onKeyDown={(event) => handleOptionKeyDown(opt.label, event)}
                    >
                      {isMulti ? (
                        <span className={clsx(css.checkbox, isSelected && css.checkboxChecked)} aria-hidden="true">
                          {isSelected && <IconCheckOutline16 size={10} />}
                        </span>
                      ) : (
                        <span className={css.number}>{idx + 1}</span>
                      )}

                      <span className={css.optionCopy}>
                        <span className={css.optionLine}>
                          <span className={css.optionLabel}>{display.label}</span>
                          {recommended && <span className={css.badge}>Gợi ý</span>}
                        </span>
                        {opt.description && (
                          <>
                            <span
                              ref={(el) => { descriptionRefs.current.set(idx, el) }}
                              className={clsx(
                                css.description,
                                !expandedDescriptions.has(idx) && css.descriptionPreview,
                                expandedDescriptions.has(idx) && css.descriptionExpanded,
                              )}
                            >
                              {opt.description}
                            </span>
                            {(overflowDescriptions.has(idx) || expandedDescriptions.has(idx)) && (
                              <Tooltip label={expandedDescriptions.has(idx) ? 'Thu gọn' : 'Mở rộng'} delayMs={300}>
                                <button
                                  type="button"
                                  className={css.iconButton}
                                  aria-expanded={expandedDescriptions.has(idx)}
                                  aria-label={expandedDescriptions.has(idx) ? 'Thu gọn mô tả' : 'Mở rộng mô tả'}
                                  onClick={() => setExpandedDescriptions((prev) => {
                                    const next = new Set(prev)
                                    if (next.has(idx)) next.delete(idx)
                                    else next.add(idx)
                                    return next
                                  })}
                                >
                                  {expandedDescriptions.has(idx)
                                    ? <IconChevronUpOutline14 size={14} />
                                    : <IconChevronDownOutline14 size={14} />}
                                </button>
                              </Tooltip>
                            )}
                          </>
                        )}
                      </span>
                      {/* SelectDropdown trailing check: selected = check, no fill change */}
                      {!isMulti && isSelected && (
                        <IconCheckOutline16 size={16} className={css.check} aria-hidden="true" />
                      )}
                    </button>
                  )
                })}

                {/* Custom answer: an option-shaped row when options exist
                    (harness inline variant), the framed block when they don't. */}
                {hasOptions ? (
                  <div
                    className={clsx(
                      css.customRow,
                      customDraft && css.customRowActive,
                      !isMulti && !Array.isArray(currentAnswer) && currentAnswer && css.customRowYielded,
                    )}
                  >
                    {isMulti ? (
                      <span className={clsx(css.checkbox, customDraft && css.checkboxChecked)} aria-hidden="true">
                        {customDraft && <IconCheckOutline16 size={10} />}
                      </span>
                    ) : (
                      <span className={css.number} aria-hidden="true">
                        <IconEditOutline16 size={12} />
                      </span>
                    )}
                    <AnswerField
                      variant="inline"
                      value={customDraft}
                      disabled={locked}
                      placeholder="Hoặc nhập câu trả lời khác của bạn..."
                      onChange={(event) => handleCustomChange(event.target.value)}
                      onKeyDown={handleCustomKeyDown}
                    />
                  </div>
                ) : (
                  <AnswerField
                    autoFocus={!locked}
                    variant="block"
                    value={customDraft}
                    disabled={locked}
                    placeholder="Nhập câu trả lời của bạn..."
                    onChange={(event) => handleCustomChange(event.target.value)}
                    onKeyDown={handleCustomKeyDown}
                  />
                )}
              </div>
            </div>

            <footer className={css.footer}>
              <div className={css.pager}>
                <button
                  type="button"
                  className={css.iconButton}
                  disabled={currentIndex === 0 || locked}
                  onClick={handlePrev}
                  aria-label="Câu trước"
                >
                  <IconChevronLeftOutline14 size={16} />
                </button>
                <span className={css.progress}>
                  {currentIndex + 1} / {questions.length}
                </span>
                <button
                  type="button"
                  className={css.iconButton}
                  disabled={currentIndex === questions.length - 1 || locked}
                  onClick={() => {
                    setCurrentIndex((prev) => prev + 1)
                    setCustomDraft('')
                  }}
                  aria-label="Câu tiếp theo"
                >
                  <IconChevronRightOutline14 size={16} />
                </button>
              </div>

              <div className={css.feedback} role="status">
                {feedback}
              </div>

              <div className={css.footerActions}>
                {onSkip && (
                  <Button variant="outline" disabled={locked} onClick={onSkip}>
                    Bỏ qua (Skip)
                  </Button>
                )}
                <Button
                  variant="primary"
                  disabled={locked || !hasAnswer}
                  onClick={handleNext}
                >
                  {locked
                    ? 'Đang gửi...'
                    : currentIndex === questions.length - 1
                      ? 'Gửi câu trả lời'
                      : 'Tiếp theo'}
                </Button>
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
