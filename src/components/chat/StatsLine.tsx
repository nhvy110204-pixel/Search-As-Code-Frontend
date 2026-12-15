import type { MessageStats } from '@/types/chat'
import css from './StatsLine.module.css'

export interface StatsLineProps {
  stats?: MessageStats
  className?: string
}

export function StatsLine({ stats, className }: StatsLineProps) {
  if (!stats) return null
  const { durationMs, tokens, tps, cachedTokens, cacheHitRate } = stats
  if (durationMs === undefined && tokens === undefined && tps === undefined) {
    return null
  }

  const parts: string[] = []
  if (durationMs !== undefined) {
    parts.push(`Hoàn thành trong ${(durationMs / 1000).toFixed(1)}s`)
  }
  if (tokens !== undefined) {
    parts.push(`${tokens} tokens`)
  }
  if (cachedTokens !== undefined && cachedTokens > 0) {
    const pct = cacheHitRate !== undefined
      ? Math.round(cacheHitRate * 100)
      : stats.promptTokens
        ? Math.round((cachedTokens / stats.promptTokens) * 100)
        : undefined
    parts.push(pct !== undefined ? `cache ${pct}%` : `cache ${cachedTokens}`)
  }
  if (tps !== undefined) {
    parts.push(`${tps} tokens/s`)
  }

  return (
    <div className={`${css.root} ${className || ''}`}>
      {durationMs !== undefined && (
        <span className={css.check} aria-hidden="true">
          ✓
        </span>
      )}
      {parts.map((p, idx) => (
        <span key={idx}>
          {idx > 0 && <span className={css.sep}>·</span>}
          {p}
        </span>
      ))}
    </div>
  )
}
