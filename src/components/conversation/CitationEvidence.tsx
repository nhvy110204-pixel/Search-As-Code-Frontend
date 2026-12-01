import { useEffect, useId, useRef, useState } from 'react'
import type { CitationSource } from '@/types/chat'
import { sourcePreviewApi, SourcePreviewRequestError } from '@/services/api'
import {
  IconChevronLeftOutline14,
  IconChevronRightOutline14,
  IconCloseOutline16,
  IconLoadingOutline16,
} from '@/components/ui'
import css from './CitationEvidence.module.css'

export function CitationEvidenceList({
  citations,
  onOpen,
}: {
  citations: CitationSource[]
  onOpen: (citation: CitationSource) => void
}) {
  return (
    <section className={css.sources} aria-label="Nguồn trích dẫn">
      <h3 className={css.sourcesHeading}>Nguồn trích dẫn ({citations.length})</h3>
      <div className={css.cardList}>
        {citations.map((citation, position) => {
          const displayIndex = position + 1
          return (
          <button
            key={`${citation.index}-${citation.evidenceId || citation.documentId}`}
            type="button"
            className={css.evidenceCard}
            onClick={() => onOpen(citation)}
            aria-label={`Mở nguồn ${displayIndex}: ${citation.fileName}${citation.pageNumber ? `, trang ${citation.pageNumber}` : ''}`}
          >
            <span className={css.marker} aria-hidden="true">[{displayIndex}]</span>
            <span className={css.cardContent}>
              <span className={css.cardTitle}>{citation.fileName || `Nguồn [${citation.index}]`}</span>
              <span className={css.cardMeta}>
                {citation.pageNumber ? `Trang ${citation.pageNumber}` : 'Tài liệu'}
                {citation.assetType ? ` · ${citation.assetType}` : ''}
                {citation.score !== undefined && Number.isFinite(citation.score)
                  ? ` · ${Math.round(citation.score * 100)}%`
                  : ''}
              </span>
              {citation.snippet && <span className={css.snippet}>{citation.snippet}</span>}
            </span>
            <span className={css.openHint} aria-hidden="true">Xem trang</span>
          </button>
          )
        })}
      </div>
    </section>
  )
}

export function CitationPreviewModal({
  citation,
  position,
  total,
  onClose,
  onNavigate,
}: {
  citation: CitationSource | null
  position: number
  total: number
  onClose: () => void
  onNavigate: (direction: -1 | 1) => void
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<{ message: string; expired: boolean } | null>(null)
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!citation) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    closeRef.current?.focus()
    return () => previousFocusRef.current?.focus()
  }, [citation, onClose])

  useEffect(() => {
    if (!citation) return
    const controller = new AbortController()
    let objectUrl: string | null = null
    setImageUrl(null)
    setError(null)
    setLoading(true)

    sourcePreviewApi.getPage(citation, controller.signal)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setImageUrl(objectUrl)
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        const requestError = cause instanceof SourcePreviewRequestError ? cause : null
        const status = requestError?.status
        const expired = status === 409
        const message = expired
          ? 'Tài liệu đã thay đổi kể từ khi câu trả lời được tạo. Hãy hỏi lại để nhận nguồn mới.'
          : status === 403
            ? 'Bạn không có quyền xem tài liệu này.'
            : status === 404
              ? 'Không tìm thấy trang nguồn này.'
              : requestError?.message || 'Không thể tải bản xem trước. Hãy thử lại.'
        setError({ message, expired })
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [citation])

  useEffect(() => {
    if (!citation) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowLeft' && position > 0) {
        event.preventDefault()
        onNavigate(-1)
      } else if (event.key === 'ArrowRight' && position < total - 1) {
        event.preventDefault()
        onNavigate(1)
      } else if (event.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
        )
        if (!focusable?.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [citation, onClose, onNavigate, position, total])

  if (!citation) return null

  return (
    <div className={css.overlay} role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section
        ref={dialogRef}
        className={css.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label={`Xem trước nguồn trích dẫn ${citation.index}`}
      >
        <header className={css.header}>
          <div className={css.heading}>
            <h2 id={titleId} className={css.title}>{citation.fileName}</h2>
            <p className={css.subtitle}>
              Trang {citation.pageNumber ?? position + 1}
              {total > 1 ? ` · Nguồn ${position + 1}/${total}` : ''}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className={css.closeButton}
            onClick={onClose}
            aria-label="Đóng xem trước"
            title="Đóng (Esc)"
          >
            <IconCloseOutline16 size={18} />
          </button>
        </header>

        <div className={css.previewBody} aria-live="polite">
          {loading && (
            <div className={css.status}>
              <IconLoadingOutline16 size={20} />
              <span>Đang tải trang nguồn…</span>
            </div>
          )}
          {error && (
            <div className={error.expired ? css.expired : css.error} role="alert">
              <strong>{error.expired ? 'Nguồn đã hết hạn' : 'Không thể xem trước'}</strong>
              <span>{error.message}</span>
            </div>
          )}
          {imageUrl && !error && (
            <img className={css.pageImage} src={imageUrl} alt={`Trang ${citation.pageNumber ?? position + 1} của ${citation.fileName}`} />
          )}
        </div>

        {citation.snippet && (
          <blockquote className={css.snippetQuote}>{citation.snippet}</blockquote>
        )}

        <footer className={css.footer}>
          <button
            type="button"
            className={css.navigationButton}
            onClick={() => onNavigate(-1)}
            disabled={position <= 0}
            aria-label="Nguồn trước"
          >
            <IconChevronLeftOutline14 size={16} />
            Trước
          </button>
          <span className={css.keyboardHint}>Esc đóng · ←/→ chuyển nguồn</span>
          <button
            type="button"
            className={css.navigationButton}
            onClick={() => onNavigate(1)}
            disabled={position >= total - 1}
            aria-label="Nguồn tiếp theo"
          >
            Tiếp
            <IconChevronRightOutline14 size={16} />
          </button>
        </footer>
      </section>
    </div>
  )
}
