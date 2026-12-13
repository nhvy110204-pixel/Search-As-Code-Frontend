import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  IconCloseOutline16,
  IconExitFullscreenOutline16,
  IconFullscreenOutline16,
  IconLoadingOutline16,
  IconPanelLeftOutline16,
  Tooltip,
} from '@/components/ui'
import { SourcePreviewRequestError, sourcePreviewApi } from '@/services/api'
import type { RightPanelTab } from '@/store/useRightPanelStore'
import { useRightPanelStore } from '@/store/useRightPanelStore'
import css from './RightPanel.module.css'

function PdfPage({ tab }: { tab: Extract<RightPanelTab, { kind: 'pdf-page' }> }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null
    setImageUrl(null)
    setError(null)
    setLoading(true)

    sourcePreviewApi.getPage(tab.citation, controller.signal)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setImageUrl(objectUrl)
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        const requestError = cause instanceof SourcePreviewRequestError ? cause : null
        const status = requestError?.status
        const message = status === 409
          ? 'Tài liệu đã thay đổi kể từ khi câu trả lời được tạo. Hãy hỏi lại để nhận nguồn mới.'
          : status === 403
            ? 'Bạn không có quyền xem tài liệu này.'
            : status === 404
              ? 'Không tìm thấy trang nguồn này.'
              : requestError?.message || 'Không thể tải bản xem trước. Hãy thử lại.'
        setError(message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [tab.citation])

  const pageNumber = tab.citation.pageNumber ?? (tab.citation.pageIndex ?? 0) + 1

  return (
    <div className={css.pdfView} aria-live="polite">
      {loading && (
        <div className={css.status}>
          <IconLoadingOutline16 size={18} />
          <span>Đang tải trang nguồn…</span>
        </div>
      )}
      {error && <div className={css.error} role="alert">{error}</div>}
      {imageUrl && !error && (
        <img
          className={css.pageImage}
          src={imageUrl}
          alt={`Trang ${pageNumber} của ${tab.title}`}
        />
      )}
    </div>
  )
}

function CodeView({ tab }: { tab: Extract<RightPanelTab, { kind: 'code' }> }) {
  return (
    <div className={css.codeView}>
      {tab.language && <div className={css.codeLanguage}>{tab.language}</div>}
      <pre><code>{tab.code}</code></pre>
    </div>
  )
}

export function RightPanel({
  sessionId,
  width,
  fullscreen,
  fullscreenOffset,
  mobile,
  onResizeStart,
  onResizeMove,
  onResizeEnd,
  onResizeKeyDown,
}: {
  sessionId: string
  width: number
  fullscreen: boolean
  fullscreenOffset: number
  mobile: boolean
  onResizeStart: (event: PointerEvent<HTMLDivElement>) => void
  onResizeMove: (event: PointerEvent<HTMLDivElement>) => void
  onResizeEnd: (event: PointerEvent<HTMLDivElement>) => void
  onResizeKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void
}) {
  const tabs = useRightPanelStore((state) => state.bySession[sessionId]?.tabs ?? [])
  const activeTabId = useRightPanelStore((state) => state.bySession[sessionId]?.activeTabId ?? null)
  const selectTab = useRightPanelStore((state) => state.selectTab)
  const closeTab = useRightPanelStore((state) => state.closeTab)
  const closePanel = useRightPanelStore((state) => state.closePanel)
  const toggleFullscreen = useRightPanelStore((state) => state.toggleFullscreen)
  const activeTab = tabs.find((tab) => tab.id === activeTabId)
  const panelRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    if (mobile) closeButtonRef.current?.focus()
    return () => previousFocusRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && event.target instanceof Node && panelRef.current?.contains(event.target)) {
        event.preventDefault()
        closePanel(sessionId)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closePanel, sessionId])

  return (
    <aside
      ref={panelRef}
      className={css.panel}
      style={
        fullscreen
          ? mobile ? undefined : { left: fullscreenOffset }
          : mobile ? undefined : { width }
      }
      aria-label="Khung xem nội dung"
      role={mobile || fullscreen ? 'dialog' : undefined}
      aria-modal={mobile || fullscreen || undefined}
      data-mobile={mobile || undefined}
      data-fullscreen={fullscreen || undefined}
    >
      {!mobile && !fullscreen && (
        <div
          className={css.resizeHandle}
          onPointerDown={onResizeStart}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeEnd}
          onKeyDown={onResizeKeyDown}
          role="separator"
          aria-orientation="vertical"
          aria-label="Điều chỉnh độ rộng khung xem"
          aria-valuemin={320}
          aria-valuemax={720}
          aria-valuenow={width}
          tabIndex={0}
        />
      )}
      <header className={css.header}>
        {tabs.length > 0 && (
          <div className={css.tabList} role="tablist" aria-label="Nội dung đang mở">
            {tabs.map((tab) => (
              <div className={css.tabItem} key={tab.id}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab.id === activeTabId}
                  className={css.tab}
                  onClick={() => selectTab(sessionId, tab.id)}
                >
                  <span className={css.tabKind}>{tab.kind === 'pdf-page' ? 'PDF' : 'Code'}</span>
                  <span className={css.tabTitle}>{tab.title}</span>
                </button>
                <button
                  type="button"
                  className={css.tabClose}
                  onClick={() => closeTab(sessionId, tab.id)}
                  aria-label={`Đóng ${tab.title}`}
                >
                  <IconCloseOutline16 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className={css.headerActions}>
          <Tooltip label={fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'} delayMs={300}>
            <button
              type="button"
              className={css.closeButton}
              onClick={() => toggleFullscreen(sessionId)}
              aria-label={fullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'}
              aria-pressed={fullscreen}
            >
              <span className={css.fullscreenIcon} data-fullscreen={fullscreen || undefined}>
                {fullscreen
                  ? <IconExitFullscreenOutline16 size={16} />
                  : <IconFullscreenOutline16 size={16} />}
              </span>
            </button>
          </Tooltip>
          <Tooltip label="Thu gọn khung xem" delayMs={300}>
            <button
              ref={closeButtonRef}
              type="button"
              className={css.closeButton}
              onClick={() => closePanel(sessionId)}
              aria-label="Thu gọn khung xem"
            >
              <IconPanelLeftOutline16 size={16} className={css.collapseIcon} />
            </button>
          </Tooltip>
        </div>
      </header>

      <div className={css.body}>
        {activeTab?.kind === 'pdf-page' && <PdfPage tab={activeTab} />}
        {activeTab?.kind === 'code' && <CodeView tab={activeTab} />}
      </div>
    </aside>
  )
}
