import { useState, useEffect, useRef } from 'react'
import clsx from 'clsx'
import { Tooltip } from '@/components/ui/Tooltip'
import css from './PopupSelectView.module.css'

export interface CommandItem {
  id: string
  label: string
  detail?: string
  icon?: React.ReactNode
  /** Slice G: false = shown but locked (beta, no handler yet). Defaults true. */
  available?: boolean
  /** Tooltip text for an unavailable item; defaults to the beta hint. */
  disabledHint?: string
}

export interface PopupSelectViewProps {
  open: boolean
  query: string
  commands: CommandItem[]
  onSelect: (item: CommandItem) => void
  onClose: () => void
}

const DEFAULT_DISABLED_HINT = 'Beta — chưa có lệnh này'

function isEnabled(item: CommandItem | undefined): boolean {
  return item !== undefined && item.available !== false
}

/** Next enabled index when stepping `dir` (+1/-1) from `from`, wrapping around. */
function stepEnabled(filtered: CommandItem[], from: number, dir: 1 | -1): number {
  if (filtered.length === 0) return from
  let idx = from
  for (let steps = 0; steps < filtered.length; steps += 1) {
    idx = (idx + dir + filtered.length) % filtered.length
    if (isEnabled(filtered[idx])) return idx
  }
  return from
}

export function PopupSelectView({
  open,
  query,
  commands,
  onSelect,
  onClose,
}: PopupSelectViewProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const cardRef = useRef<HTMLDivElement>(null)

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(query.toLowerCase()) ||
    (c.detail && c.detail.toLowerCase().includes(query.toLowerCase()))
  )

  useEffect(() => {
    const firstEnabled = filtered.findIndex((c) => isEnabled(c))
    setActiveIndex(firstEnabled >= 0 ? firstEnabled : 0)
    // `filtered` is derived from commands+query; re-seed only on query change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  // If availability arrives/changes while open and the active row became
  // disabled, move the highlight to the next enabled row.
  useEffect(() => {
    if (filtered.length > 0 && !isEnabled(filtered[activeIndex])) {
      const next = stepEnabled(filtered, activeIndex, 1)
      if (next !== activeIndex) setActiveIndex(next)
    }
  }, [filtered, activeIndex])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((prev) => stepEnabled(filtered, prev, 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((prev) => stepEnabled(filtered, prev, -1))
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        const item = filtered[activeIndex]
        if (isEnabled(item)) {
          e.preventDefault()
          onSelect(item)
        }
        // Active row disabled (or no enabled rows): do not swallow the key,
        // so Enter does nothing and Tab moves focus naturally.
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, filtered, activeIndex, onSelect, onClose])

  if (!open || filtered.length === 0) return null

  return (
    <div ref={cardRef} className={css.card} role="listbox">
      <div className={css.viewport}>
        {filtered.map((item, idx) => {
          const disabled = !isEnabled(item)
          const isActive = !disabled && idx === activeIndex
          const row = (
            <div
              key={item.id}
              className={clsx(css.row, isActive && css.rowActive, disabled && css.rowDisabled)}
              role="option"
              aria-selected={isActive}
              aria-disabled={disabled || undefined}
              onClick={() => {
                if (!disabled) onSelect(item)
              }}
              onMouseEnter={() => {
                if (!disabled) setActiveIndex(idx)
              }}
            >
              {item.icon && <span style={{ flex: 'none', display: 'flex' }}>{item.icon}</span>}
              <span className={css.label}>{item.label}</span>
              {item.detail && <span className={css.detail}>{item.detail}</span>}
            </div>
          )
          if (!disabled) return row
          return (
            <Tooltip
              key={item.id}
              label={item.disabledHint ?? DEFAULT_DISABLED_HINT}
              delayMs={300}
            >
              {row}
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}
