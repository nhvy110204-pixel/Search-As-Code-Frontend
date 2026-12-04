import type { CitationSource } from '@/types/chat'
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
