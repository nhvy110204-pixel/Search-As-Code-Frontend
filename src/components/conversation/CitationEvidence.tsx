import type { CitationSource } from '@/types/chat'
import { Tooltip } from '@/components/ui'
import css from './CitationEvidence.module.css'

/** Accessible/tooltip label for a citation marker, shared by inline and chip markers. */
export function citationOpenLabel(citation: CitationSource, displayIndex: number): string {
  return `Mở nguồn ${displayIndex}: ${citation.fileName || `Nguồn [${citation.index}]`}${citation.pageNumber ? `, trang ${citation.pageNumber}` : ''}`
}

export interface CitationMarkerItem {
  citation: CitationSource
  displayIndex: number
}

/**
 * Compact [n] chips for citations NOT already cited inline in the message
 * body — inline markers remain the single [n] affordance when present.
 */
export function CitationEvidenceList({
  items,
  onOpen,
}: {
  items: readonly CitationMarkerItem[]
  onOpen: (citation: CitationSource) => void
}) {
  if (items.length === 0) return null
  return (
    <div className={css.list} role="group" aria-label="Nguồn trích dẫn">
      {items.map(({ citation, displayIndex }) => {
        const label = citationOpenLabel(citation, displayIndex)
        return (
          <Tooltip key={`${citation.index}-${citation.evidenceId || citation.documentId}`} label={label} side="top" delayMs={300}>
            <button
              type="button"
              className={css.markerButton}
              onClick={() => onOpen(citation)}
              aria-label={label}
            >
              [{displayIndex}]
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
