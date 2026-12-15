import { useEffect, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { Switch, Tooltip } from '@/components/ui'
import { useChatStore } from '@/store/useChatStore'
import primCss from './SettingsPrimitives.module.css'
import css from './SettingControls.module.css'

/**
 * Shared rows for the Slice H settings tabs (Tools / Commands / Modes).
 * Layout mirrors the API Keys list rows (LLMKeysPanel): icon tile, title +
 * meta in the middle, one action cluster on the right.
 */

export function SettingSection({
  title,
  description,
  children,
  className,
}: {
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  // Same section markup/classes as the SettingsPrimitives section, plus an
  // optional description line under the title.
  return (
    <section className={clsx(primCss.section, className)}>
      {title && <h4 className={primCss.sectionTitle}>{title}</h4>}
      {description && <p className={css.sectionDescription}>{description}</p>}
      {children}
    </section>
  )
}

export function SettingPill({
  children,
  tone = 'muted',
  tooltip,
}: {
  children: ReactNode
  tone?: 'muted' | 'beta' | 'active'
  tooltip?: string
}) {
  const pill = (
    <span className={clsx(css.pill, tone === 'beta' && css.pillBeta, tone === 'active' && css.pillActive)}>
      {children}
    </span>
  )
  if (!tooltip) return pill
  return (
    <Tooltip label={tooltip} side="top" delayMs={300}>
      {pill}
    </Tooltip>
  )
}

/** Locked-but-visible marker for entries with no backend handler yet. */
export function BetaBadge({ children = 'Beta', tooltip }: { children?: ReactNode; tooltip?: string }) {
  return (
    <SettingPill tone="beta" tooltip={tooltip}>
      {children}
    </SettingPill>
  )
}

export interface SettingToggleRowProps {
  icon?: ReactNode
  name: ReactNode
  description?: ReactNode
  /** Switch state; ignored when `trailing` is provided. */
  checked?: boolean
  onToggle?: (next: boolean) => void
  disabled?: boolean
  /** Why the row is locked; shown via Tooltip on hover/focus. */
  disabledReason?: string | null
  /** Replaces the switch (e.g. a BetaBadge, a "Đang dùng" pill, a select). */
  trailing?: ReactNode
  busy?: boolean
}

export function SettingToggleRow({
  icon,
  name,
  description,
  checked = false,
  onToggle,
  disabled = false,
  disabledReason,
  trailing,
  busy = false,
}: SettingToggleRowProps) {
  const row = (
    <div className={clsx(css.row, disabled && css.rowDisabled)}>
      {icon && (
        <span className={css.iconTile} aria-hidden="true">
          {icon}
        </span>
      )}
      <div className={css.rowMain}>
        <div className={css.rowTitle}>{name}</div>
        {description && <div className={css.rowDescription}>{description}</div>}
      </div>
      <div className={css.rowTrailing}>
        {trailing ??
          (onToggle && (
            <Switch sm checked={checked} disabled={disabled || busy} onChange={onToggle} />
          ))}
      </div>
    </div>
  )
  if (!disabled || !disabledReason) return row
  return (
    <Tooltip label={disabledReason} side="top" delayMs={300} maxWidth={320}>
      {row}
    </Tooltip>
  )
}

/** Lightweight inline notice for load/save feedback inside a tab. */
export function SettingNotice({
  tone = 'muted',
  action,
  children,
}: {
  tone?: 'muted' | 'error'
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={clsx(css.notice, tone === 'error' && css.noticeError)} role={tone === 'error' ? 'alert' : 'status'}>
      <span className={css.noticeText}>{children}</span>
      {action}
    </div>
  )
}

/**
 * Fetch user preferences when a settings tab mounts and keep the shared
 * chat-store copy fresh, so toggling here is what the composer (slash
 * popup, citation default) reacts to. A failed refetch keeps any cached
 * copy visible and reports `error` alongside it; with no cache the tabs
 * render their empty guide instead.
 */
export function useUserPreferences() {
  const preferences = useChatStore((state) => state.userPreferences)
  const loadUserPreferences = useChatStore((state) => state.loadUserPreferences)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    loadUserPreferences()
      .then(() => {
        if (cancelled) return
        setError(null)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Không thể tải tùy chọn của bạn.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [loadUserPreferences, reloadKey])

  return {
    preferences,
    loading,
    error,
    reload: () => setReloadKey((key) => key + 1),
  }
}
