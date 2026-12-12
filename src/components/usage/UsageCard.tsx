import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconCloseOutline16, IconRefreshOutline16, IconRightUpOutline16, Tooltip } from '@/components/ui'
import { useLlmKeysStore } from '@/store/useLlmKeysStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import css from './UsageCard.module.css'

function formatResetLabel(value: string | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
}

export interface UsageCardProps {
  /** Element the card is anchored to (the account trigger it was opened from). */
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
}

/**
 * Floating "Mức sử dụng" card (Cursor "My usage" reference): platform token
 * quota (percentage + tick ruler + reset time) and the BYOK state that
 * decides whether that quota applies at all.
 */
export function UsageCard({ anchorRef, onClose }: UsageCardProps) {
  const { openSettings } = useSettingsStore()
  const { usage, fetchUsage } = useLlmKeysStore()

  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)

  const cardRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  const refresh = useCallback(async (manual = false) => {
    setLoading(true)
    if (manual) setRefreshing(true)
    try {
      const ok = await fetchUsage()
      setFailed(!ok)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [fetchUsage])

  useEffect(() => {
    void refresh(false)
  }, [refresh])

  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current
      if (!anchor) return
      const r = anchor.getBoundingClientRect()
      const h = cardRef.current?.offsetHeight ?? 0
      const w = cardRef.current?.offsetWidth ?? 248
      setPos({
        left: Math.max(12, Math.min(r.right + 8, window.innerWidth - w - 8)),
        top: Math.max(12, r.bottom - h),
      })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [anchorRef, usage, loading])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node)) return
      if (cardRef.current?.contains(e.target) === true) return
      if (anchorRef.current?.contains(e.target) === true) return
      onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  const tokenLimit = usage?.daily_platform_tokens_limit ?? 0
  const tokenPercent = usage && tokenLimit > 0
    ? Math.min(100, Math.round((usage.daily_platform_tokens / tokenLimit) * 100))
    : 0
  const fillColor = tokenPercent >= 100
    ? 'var(--dsw-alias-state-error-primary)'
    : tokenPercent >= 80
      ? 'var(--dsw-alias-state-warn-primary)'
      : 'var(--dsw-alias-button-info-fill)'

  const usesUserKey = usage?.uses_user_key === true
  const byokMeta = usage?.byok_key_count ? `${usage.byok_key_count} khóa` : 'Chưa có'
  const activeKeyName = usage?.effective_key_label || usage?.effective_provider || 'khóa của bạn'

  return createPortal(
    <div
      ref={cardRef}
      className={css.card}
      style={pos === null ? { visibility: 'hidden' } : { left: `${pos.left}px`, top: `${pos.top}px` }}
      role="dialog"
      aria-label="Mức sử dụng"
    >
      <div className={css.head}>
        <div className={css.headText}>
          <span className={css.title}>Mức sử dụng</span>
          <span className={css.plan}>{usage?.plan_label ?? ''}</span>
        </div>
        <button
          type="button"
          className={css.close}
          onClick={onClose}
          aria-label="Đóng"
        >
          <IconCloseOutline16 size={14} />
        </button>
      </div>

      <div className={css.section}>
        <div className={css.sectionHead}>
          <span className={css.sectionTitle}>Token nền tảng</span>
          <span className={css.sectionMeta}>
            {usage ? `Đặt lại ${formatResetLabel(usage.resets_at)}` : ''}
          </span>
        </div>

        {loading && !usage ? (
          <div className={css.note}>Đang tải mức sử dụng…</div>
        ) : failed && !usage ? (
          <div className={css.note}>Không tải được dữ liệu mức sử dụng.</div>
        ) : (
          <>
            <div className={css.ticks}>
              {tokenPercent > 0 && (
                <div
                  className={css.ticksFill}
                  style={{ '--fill': fillColor, width: `${tokenPercent}%` } as CSSProperties}
                />
              )}
            </div>
            <div className={css.stats}>
              <span>Đã dùng {tokenPercent}%</span>
              <span>Còn lại {Math.max(0, 100 - tokenPercent)}%</span>
            </div>
          </>
        )}
      </div>

      <div className={css.section}>
        <div className={css.sectionHead}>
          <span className={css.sectionTitle}>Khóa API của bạn</span>
          <span className={css.sectionMeta}>{usage ? byokMeta : ''}</span>
        </div>
        <div className={css.note}>
          {usage ? (
            usesUserKey ? (
              <>
                Đang dùng <strong className={css.keyName}>{activeKeyName}</strong>
                {usage.effective_model ? ` · ${usage.effective_model}` : ''}. Hạn mức token nền tảng không áp dụng cho các lượt này.
              </>
            ) : (
              'Thêm khóa API riêng để không bị tính vào hạn mức token nền tảng.'
            )
          ) : (
            ''
          )}
        </div>
      </div>

      <div className={css.foot}>
        <Tooltip label="Làm mới" delayMs={300} side="bottom">
          <button
            type="button"
            className={css.refresh}
            disabled={refreshing}
            onClick={() => void refresh(true)}
            aria-label="Làm mới mức sử dụng"
          >
            <IconRefreshOutline16 size={14} className={refreshing ? css.spinning : undefined} />
          </button>
        </Tooltip>
        <button
          type="button"
          className={css.details}
          onClick={() => {
            onClose()
            openSettings('general')
          }}
        >
          Xem chi tiết
          <IconRightUpOutline16 size={11} />
        </button>
      </div>
    </div>,
    document.body,
  )
}
