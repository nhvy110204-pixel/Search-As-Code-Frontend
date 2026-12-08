import { useState, useRef, useEffect } from 'react'
import { Tooltip } from '@/components/ui'
import css from './ContextMeter.module.css'

const RADIUS = 5.5
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export interface ContextMeterProps {
  totalTokens?: number
  maxTokens?: number
  systemTokens?: number
  toolsTokens?: number
  messageTokens?: number
}

export function ContextMeter({
  totalTokens = 0,
  maxTokens = 64000,
  systemTokens = 0,
  toolsTokens = 0,
  messageTokens = 0,
}: ContextMeterProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)

  const percent = Math.min(100, Math.round((totalTokens / maxTokens) * 100))
  const strokeDashoffset = CIRCUMFERENCE - (percent / 100) * CIRCUMFERENCE

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const breakdownTotal = systemTokens + toolsTokens + messageTokens || 1
  const rows = [
    { key: 'system', label: 'System Prompt', value: systemTokens, color: css.colorSystem },
    { key: 'tools', label: 'Công cụ (Tools/MCP)', value: toolsTokens, color: css.colorTools },
    { key: 'messages', label: 'Tin nhắn hội thoại', value: messageTokens, color: css.colorMessages },
  ].filter((row) => row.value > 0)

  return (
    <span ref={rootRef} className={css.root}>
      <Tooltip label={`Dung lượng ngữ cảnh đã dùng: ${percent}%`} side="top" delayMs={200} disabled={open}>
        <button
          type="button"
          className={css.trigger}
          aria-label={`Ngữ cảnh ${percent}%`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14">
            <circle cx="7" cy="7" r={RADIUS} className={css.track} />
            <circle
              cx="7"
              cy="7"
              r={RADIUS}
              className={css.fill}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 7 7)"
            />
          </svg>
        </button>
      </Tooltip>

      {open && (
        <div className={css.panel} role="dialog">
          <div className={css.header}>
            <span className={css.headline}>Dung lượng ngữ cảnh</span>
            <span className={css.figures}>
              {totalTokens.toLocaleString()} / {maxTokens.toLocaleString()}
            </span>
          </div>

          <div className={css.bar}>
            {rows.map((row) => (
              <div
                key={row.key}
                className={`${css.segment} ${row.color}`}
                style={{ width: `${(row.value / breakdownTotal) * 100}%` }}
              />
            ))}
          </div>

          <dl className={css.rows}>
            {rows.map((row) => (
              <div className={css.row} key={row.key}>
                <dt>
                  <span className={`${css.swatch} ${row.color}`} />
                  {row.label}
                </dt>
                <dd>{row.value.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </span>
  )
}
