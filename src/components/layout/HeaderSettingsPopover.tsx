import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  IconEllipsisOutline16, IconDownloadOutline16, IconLightOutline16, IconDarkOutline16, IconFollowsystemOutline16,
  IconGlobeOutline14, IconFlagOutline16,
  Tooltip
} from '@/components/ui'
import { useThemeStore } from '@/store/useThemeStore'
import css from './HeaderSettingsPopover.module.css'

export function HeaderSettingsPopover({ onDownloadSessionLog }: { onDownloadSessionLog?: () => void }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const [lang, setLang] = useState<'vi' | 'en'>('vi')
  const [feedbackSuccess, setFeedbackSuccess] = useState(false)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const { theme, setTheme } = useThemeStore()

  // Calculate popover position relative to trigger button
  useEffect(() => {
    if (!open || !triggerRef.current) return

    const rect = triggerRef.current.getBoundingClientRect()
    setPos({
      top: rect.bottom + 8,
      right: window.innerWidth - rect.right,
    })

    const handleClickOutside = (e: MouseEvent) => {
      if (
        triggerRef.current?.contains(e.target as Node) ||
        popoverRef.current?.contains(e.target as Node)
      ) {
        return
      }
      setOpen(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleToggleLanguage = () => {
    setLang((prev) => (prev === 'vi' ? 'en' : 'vi'))
  }

  const handleFeedback = () => {
    setFeedbackSuccess(true)
    setTimeout(() => {
      setFeedbackSuccess(false)
      setOpen(false)
    }, 1200)
  }

  return (
    <>
      <Tooltip label="Tùy chọn giao diện & cài đặt" delayMs={400}>
        <button
          ref={triggerRef}
          type="button"
          className={css.settingsTrigger}
          aria-label="Mở menu tùy chọn"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <IconEllipsisOutline16 size={16} />
        </button>
      </Tooltip>

      {open && pos && createPortal(
        <div
          ref={popoverRef}
          className={css.popover}
          style={{ top: `${pos.top}px`, right: `${pos.right}px` }}
          role="dialog"
          aria-label="Cài đặt nhanh"
        >
          {/* 1. Theme Mode Switcher */}
          <div className={css.themeRow} role="radiogroup" aria-label="Chọn chủ đề giao diện">
            <Tooltip label="Chủ đề Sáng (Light)" delayMs={300}>
              <button
                type="button"
                className={css.themeBtn}
                data-active={theme === 'light' || undefined}
                onClick={() => setTheme('light')}
                aria-label="Light mode"
              >
                <IconLightOutline16 size={17} />
              </button>
            </Tooltip>

            <Tooltip label="Chủ đề Tối (Dark)" delayMs={300}>
              <button
                type="button"
                className={css.themeBtn}
                data-active={theme === 'dark' || undefined}
                onClick={() => setTheme('dark')}
                aria-label="Dark mode"
              >
                <IconDarkOutline16 size={17} />
              </button>
            </Tooltip>

            <Tooltip label="Tự động theo Hệ thống (System)" delayMs={300}>
              <button
                type="button"
                className={css.themeBtn}
                data-active={theme === 'system' || undefined}
                onClick={() => setTheme('system')}
                aria-label="System mode"
              >
                <IconFollowsystemOutline16 size={17} />
              </button>
            </Tooltip>
          </div>

          <div className={css.divider} />

          {onDownloadSessionLog && (
            <>
              <button
                type="button"
                className={css.menuItem}
                onClick={() => {
                  onDownloadSessionLog()
                  setOpen(false)
                }}
              >
                <IconDownloadOutline16 size={16} className={css.itemIcon} />
                <span className={css.itemLabel}>Tải xuống nhật ký phiên</span>
              </button>
              <div className={css.divider} />
            </>
          )}

          {/* 2. Language Switcher */}
          <button
            type="button"
            className={css.menuItem}
            onClick={handleToggleLanguage}
          >
            <IconGlobeOutline14 size={16} className={css.itemIcon} />
            <span className={css.itemLabel}>Language</span>
            <span className={css.itemValue}>{lang === 'vi' ? 'Tiếng Việt' : 'English'}</span>
          </button>

          {/* 3. Feedback Action */}
          <button
            type="button"
            className={css.menuItem}
            onClick={handleFeedback}
          >
            <IconFlagOutline16 size={16} className={css.itemIcon} />
            <span className={css.itemLabel}>
              {feedbackSuccess ? '✓ Cảm ơn góp ý!' : 'Feedback'}
            </span>
          </button>
        </div>,
        document.body
      )}
    </>
  )
}
