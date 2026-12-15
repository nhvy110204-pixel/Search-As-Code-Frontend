import { useState, useRef, useEffect, type ReactNode, type KeyboardEvent } from 'react'
import clsx from 'clsx'
import { IconCheckOutline16, IconChevronDownOutline14 } from '@/components/ui/icons'
import { Tooltip } from './Tooltip'
import css from './SelectDropdown.module.css'

export interface SelectOption {
  value: string
  label: string
  description?: string
  icon?: ReactNode
  disabled?: boolean
  /** Tooltip shown for a disabled option (e.g. beta mode not built yet). */
  tooltip?: string
}

export interface SelectDropdownProps {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  variant?: 'pill' | 'form'
  placement?: 'top' | 'top-end' | 'bottom' | 'bottom-end'
  className?: string
  menuClassName?: string
  fullWidth?: boolean
  /** Trigger tooltip text, rendered with the design-system Tooltip (never
      the native title attribute). Defaults to the selected option label. */
  title?: string
  ariaLabel?: string
  icon?: ReactNode
}

export function SelectDropdown({
  value,
  options,
  onChange,
  placeholder = 'Chọn một tùy chọn...',
  disabled = false,
  variant = 'pill',
  placement = 'bottom',
  className,
  menuClassName,
  fullWidth = false,
  title,
  ariaLabel,
  icon,
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  const selectedOption = options.find((o) => o.value === value)
  const displayLabel = selectedOption ? selectedOption.label : placeholder

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
    }
  }

  const handleSelect = (val: string) => {
    // Disabled options never fire onChange (the button is disabled); this
    // guard keeps that invariant even if a caller wires clicks elsewhere.
    if (options.find((o) => o.value === val)?.disabled) return
    onChange(val)
    setOpen(false)
  }

  const placementClass = {
    'top': css.placementTop,
    'top-end': css.placementTopEnd,
    'bottom': css.placementBottom,
    'bottom-end': css.placementBottomEnd,
  }[placement]

  const isForm = variant === 'form'

  return (
    <div
      ref={rootRef}
      className={clsx(css.root, (fullWidth || isForm) && css.rootFull, className)}
      onKeyDown={handleKeyDown}
    >
      <Tooltip label={title ?? displayLabel} side="top" delayMs={300} disabled={open}>
        <button
          type="button"
          className={clsx(isForm ? css.triggerForm : css.triggerPill)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
            {icon || selectedOption?.icon}
            <span className={css.triggerLabel}>{displayLabel}</span>
          </div>
          <IconChevronDownOutline14 className={clsx(css.chevron, open && css.chevronOpen)} />
        </button>
      </Tooltip>

      {open && (
        <div
          role="listbox"
          className={clsx(
            css.menu,
            placementClass,
            isForm && css.menuFullWidth,
            menuClassName
          )}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value
            const button = (
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                className={clsx(css.option, isSelected && css.optionSelected)}
                onClick={() => handleSelect(opt.value)}
              >
                <span className={css.optionCopy}>
                  <span className={css.optionLabel} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    {opt.icon}
                    <span>{opt.label}</span>
                  </span>
                  {opt.description && <span className={css.optionDesc}>{opt.description}</span>}
                </span>
                <span className={css.check}>
                  {isSelected && <IconCheckOutline16 />}
                </span>

              </button>
            )
            // A disabled <button> swallows hover events in some browsers, so
            // the tooltip anchors on a block wrapper around the button; the
            // button's own disabled attribute still blocks selection.
            if (opt.disabled && opt.tooltip) {
              return (
                <Tooltip key={opt.value} label={opt.tooltip} delayMs={300}>
                  <span style={{ display: 'block', width: '100%' }}>{button}</span>
                </Tooltip>
              )
            }
            return <span key={opt.value} style={{ display: 'block', width: '100%' }}>{button}</span>
          })}
        </div>
      )}
    </div>
  )
}
