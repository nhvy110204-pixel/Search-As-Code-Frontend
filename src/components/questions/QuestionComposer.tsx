import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import clsx from 'clsx'
import {
  Button, Tooltip, IconCheckOutline16, IconChevronDownOutline14, IconChevronLeftOutline14,
  IconChevronRightOutline14, IconChevronUpOutline14, IconSparkle16
} from '@/components/ui'
import css from './QuestionComposer.module.css'

export interface QuestionOption {
  label: string
  description?: string
  recommended?: boolean
}

export interface QuestionItem {
  id: string
  question: string
  /** Supporting detail kept for protocol compatibility; the panel layout
      follows the reference approval card (title + options), so the detail
      line is not rendered. */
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
  /** Epoch ms when the wait expires. Accepted for protocol symmetry with
      the plan panel; not rendered (countdown removed by design). */
  expiresAt?: number | null
}

/**
 * Split the conventional recommendation suffix without changing the answer
 * value (harness ``parseRecommendedLabel``): ``"Ngắn gọn (recommended)"``
 * displays as "Ngắn gọn" with a marker, but submits the original label.
 * The suffix alternatives are written with unicode escapes so the source
 * stays ASCII-safe.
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
  onFocus?: () => void
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
}

/**
 * Auto-growing free-text answer: a textarea over a hidden mirror that owns
 * the height, so a long answer soft-wraps and Shift+Enter breaks a line.
 * Mirror and textarea MUST share font, line-height, padding and wrapping
 * rules or the heights diverge.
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
        onFocus={props.onFocus}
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
  // Latest choose handler for the global number-key listener.
  const chooseRef = useRef<(label: string) => void>(() => {})

  // Number keys pick options (the reference card shows circled numbers);
  // never while typing in the free-text field or with modifiers held.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (busy || minimized || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement ||
        target?.isContentEditable
      ) {
        return
      }
      if (!/^[1-9]$/.test(event.key)) return
      const idx = Number(event.key) - 1
      const option = questions[currentIndex]?.options?.[idx]
      if (!option) return
      event.preventDefault()
      chooseRef.current(option.label)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, minimized, questions, currentIndex])

  const currentQ = questions[currentIndex]
  if (!currentQ) return null

  const locked = busy
  const isMulti = !!currentQ.isMultiSelect
  const currentAnswer = answers[currentQ.id] || (isMulti ? [] : '')
  const hasOptions = (currentQ.options?.length ?? 0) > 0
  // Nothing selected and nothing typed: the primary action stays disabled
  // instead of sending a silently empty answer.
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
      // Single-select advances to the next question.
      if (currentIndex < questions.length - 1) {
        setCurrentIndex((prev) => prev + 1)
        setCustomDraft('')
      }
    }
  }
  chooseRef.current = handleSelectOption

  const handleOptionKeyDown = (label: string, event: KeyboardEvent<HTMLButtonElement>) => {
    // Enter on an option answers with it immediately.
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

  // Clicking into the free-text row lifts the option selection (one
  // selection at a time): the previously chosen row loses its filled tone
  // immediately, before anything is typed.
  const handleCustomFocus = () => {
    if (isMulti || !currentAnswer) return
    setAnswers((prev) => ({ ...prev, [currentQ.id]: '' }))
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

  // Enter continues the flow, Shift+Enter breaks a line.
  const handleCustomKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || isComposing(event)) return
    event.preventDefault()
    if (hasAnswer && !locked) handleNext()
  }

  // Skip/Submit live on the free-text row itself (reference card layout);
  // the footer only carries pager/feedback, plus these actions when the
  // question has no options (block field) to host them.
  const footerActions = (
    <div className={css.footerActions}>
      {onSkip && (
        <Button
          variant="ghost"
          size="sm"
          className={css.skipButton}
          disabled={locked}
          onClick={onSkip}
        >
          Bỏ qua
        </Button>
      )}
      <Button
        variant="primary"
        size="sm"
        className={css.submitButton}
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
  )

  return (
    <div className={css.frame}>
      <section
        className={clsx(css.card, minimized && css.cardMinimized)}
        aria-label={currentQ.question}
        aria-busy={locked}
      >
        <header className={css.header}>
          <span className={css.headerIcon} aria-hidden="true">
            <IconSparkle16 size={16} />
          </span>
          <h2 className={css.title}>{currentQ.question}</h2>
          <div className={css.headerActions}>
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
                          {isSelected && <IconCheckOutline16 size={12} />}
                        </span>
                      ) : (
                        <span className={css.number} aria-hidden="true">
                          {idx + 1}
                        </span>
                      )}

                      <span className={css.optionCopy}>
                        <span className={css.optionLine}>
                          <span className={css.optionLabel}>{display.label}</span>
                          {recommended && <span className={css.badge}>Gợi ý</span>}
                        </span>
                        {opt.description && (
                          <span className={css.description}>{opt.description}</span>
                        )}
                      </span>
                    </button>
                  )
                })}

                {/* Custom answer: an option-shaped row when options exist,
                    the framed block when they don't. */}
                {hasOptions ? (
                  <div
                    className={clsx(css.customRow, customDraft && css.customRowActive)}
                  >
                    {isMulti ? (
                      <span className={clsx(css.checkbox, customDraft && css.checkboxChecked)} aria-hidden="true">
                        {customDraft && <IconCheckOutline16 size={10} />}
                      </span>
                    ) : (
                      <span className={css.number} aria-hidden="true">
                        {(currentQ.options?.length ?? 0) + 1}
                      </span>
                    )}
                    <AnswerField
                      variant="inline"
                      value={customDraft}
                      disabled={locked}
                      placeholder="Hoặc nhập câu trả lời khác của bạn..."
                      onFocus={handleCustomFocus}
                      onChange={(event) => handleCustomChange(event.target.value)}
                      onKeyDown={handleCustomKeyDown}
                    />
                    {footerActions}
                  </div>
                ) : (
                  <AnswerField
                    autoFocus={!locked}
                    variant="block"
                    value={customDraft}
                    disabled={locked}
                    placeholder="Nhập câu trả lời của bạn..."
                    onFocus={handleCustomFocus}
                    onChange={(event) => handleCustomChange(event.target.value)}
                    onKeyDown={handleCustomKeyDown}
                  />
                )}
              </div>
            </div>

            {(questions.length > 1 || feedback || !hasOptions) && (
            <footer className={css.footer}>
              {/* A one-question ask has nothing to page through: no dead chrome. */}
              {questions.length > 1 && (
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
              )}

              <div className={css.feedback} role="status">
                {feedback}
              </div>

              {!hasOptions && footerActions}
            </footer>
            )}
          </>
        )}
      </section>
    </div>
  )
}
