import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type CSSProperties,
  type ReactNode,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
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
  // Placement actually used for the current open: normally the requested
  // `placement`, flipped to its top counterpart per-open when the space
  // below the trigger cannot hold the menu (see toggleMenu).
  const [effectivePlacement, setEffectivePlacement] = useState(placement)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  // Fixed coordinates for the portaled menu, derived from the trigger rect
  // in a layout effect (mirrors Menu's portal mode): rendering in place lets
  // any overflow-hidden ancestor (e.g. a settings card) clip the menu — a
  // dropup from a row near a card's top edge loses every pixel above the
  // card, which reads as the text behind it covering the menu.
  const [fixedPos, setFixedPos] = useState<CSSProperties | null>(null)

  const selectedOption = options.find((o) => o.value === value)
  const displayLabel = selectedOption ? selectedOption.label : placeholder

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      // The menu is portaled to <body>, outside the trigger subtree; a press
      // on either the root or the menu itself is not an outside press.
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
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

  // Opening decides the direction fresh each time: a bottom placement drops
  // up to its top counterpart when the viewport below the trigger cannot
  // hold the menu and the space above is larger. The height estimate mirrors
  // the .menu/.option boxes in SelectDropdown.module.css (Menu-cell metrics:
  // standard rows are min-height 40px / 56px with a description line, the
  // pill variant's small rows 36px / 54px; plus menu padding and 1px
  // borders) and is capped by the menu's real max-height,
  // calc(100vh - 24px), so a short menu flips only when its few rows
  // genuinely do not fit below.
  const toggleMenu = () => {
    if (open) {
      setOpen(false)
      return
    }
    let next = placement
    if (placement === 'bottom' || placement === 'bottom-end') {
      const rect = rootRef.current?.getBoundingClientRect()
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom - 4
        const spaceAbove = rect.top - 4
        const isPill = variant === 'pill'
        const contentHeight = options.reduce(
          (total, opt) => total + (opt.description ? (isPill ? 54 : 56) : isPill ? 36 : 40),
          (isPill ? 6 : 8) + 2,
        )
        const neededHeight = Math.min(contentHeight, window.innerHeight - 24)
        if (neededHeight > spaceBelow && spaceAbove > spaceBelow) {
          next = placement === 'bottom' ? 'top' : 'top-end'
        }
      }
    }
    setEffectivePlacement(next)
    setOpen(true)
  }

  const isForm = variant === 'form'

  // Portal placement (mirrors Menu): measure the menu in the same commit it
  // mounts so end-alignment/clamping use real dimensions before paint, then
  // keep tracking the trigger through nested-pane scrolls and resizes.
  useLayoutEffect(() => {
    if (!open) {
      setFixedPos(null)
      return
    }
    const place = () => {
      const r = rootRef.current?.getBoundingClientRect()
      if (!r) return
      const menuEl = menuRef.current
      // Full-width menus take the trigger's width via inline style below, so
      // the first (pre-style) measurement already uses it instead of the
      // shrink-to-fit width.
      const lw = fullWidth || isForm ? r.width : menuEl?.offsetWidth ?? 0
      const lh = menuEl?.offsetHeight ?? 0
      const MARGIN = 12
      const vw = window.innerWidth
      const vh = window.innerHeight

      const alignEnd = effectivePlacement.endsWith('-end')
      const opensUp = effectivePlacement.startsWith('top')
      let x = alignEnd && lw > 0 ? r.right - lw : r.left
      // 4px trigger-to-menu gap, same as Menu's portal placement.
      let y = opensUp ? r.top - lh - 4 : r.bottom + 4
      if (lw > 0) x = Math.min(Math.max(x, MARGIN), vw - lw - MARGIN)
      if (lh > 0) y = Math.min(Math.max(y, MARGIN), vh - lh - MARGIN)

      setFixedPos({
        left: x,
        top: y,
        // Full-width menus size to the trigger; in a portal the old
        // width:100% would mean the viewport instead.
        ...(fullWidth || isForm ? { width: r.width } : null),
      })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, effectivePlacement, fullWidth, isForm])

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
          onClick={toggleMenu}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden' }}>
            {icon || selectedOption?.icon}
            <span className={css.triggerLabel}>{displayLabel}</span>
          </div>
          <IconChevronDownOutline14 className={clsx(css.chevron, open && css.chevronOpen)} />
        </button>
      </Tooltip>

      {open && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          style={fixedPos ?? undefined}
          className={clsx(
            css.menu,
            isForm && css.menuFullWidth,
            !isForm && css.menuSmall,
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
                {opt.icon !== undefined && <span className={css.itemIcon}>{opt.icon}</span>}
                <span className={css.optionCopy}>
                  <span className={css.optionLabel}>{opt.label}</span>
                  {opt.description && <span className={css.optionDesc}>{opt.description}</span>}
                </span>
                <span className={css.check}>
                  {isSelected && <IconCheckOutline16 />}
                </span>

              </button>
            )
            // The tooltip anchors on a block wrapper around the button (a
            // disabled <button> swallows hover events in some browsers);
            // the button's own disabled attribute still blocks selection.
            // Any option may carry a tooltip: beta reasons on disabled
            // options, descriptions on enabled ones.
            if (opt.tooltip) {
              return (
                <Tooltip key={opt.value} label={opt.tooltip} delayMs={300}>
                  <span style={{ display: 'block', width: '100%' }}>{button}</span>
                </Tooltip>
              )
            }
            return <span key={opt.value} style={{ display: 'block', width: '100%' }}>{button}</span>
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}
