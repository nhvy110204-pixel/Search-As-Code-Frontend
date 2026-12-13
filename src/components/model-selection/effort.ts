import type { LlmProviderCatalog } from '@/services/api'

export interface EffortLevel {
  id: string
  name: string
  description?: string
}

/** Legacy levels for the platform-tier models that declare reasoning. */
export const EFFORT_LEVELS: EffortLevel[] = [
  { id: 'low', name: 'Low', description: 'Optimized speed for simple questions' },
  { id: 'medium', name: 'Medium', description: 'Balanced response speed and reasoning depth' },
  { id: 'high', name: 'High', description: 'Maximum reasoning and comprehensive logical analysis' },
]

/** Display names for every level id the backend catalog can declare. */
export const EFFORT_LABELS: Record<string, string> = {
  '': 'Auto',
  none: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Maximum',
  adaptive: 'Adaptive',
}

const EFFORT_DESCRIPTIONS: Record<string, string> = {
  '': 'Theo mặc định của nhà cung cấp',
  none: 'Tắt suy luận',
  minimal: 'Suy luận tối thiểu',
  low: 'Optimized speed for simple questions',
  medium: 'Balanced response speed and reasoning depth',
  high: 'Maximum reasoning and comprehensive logical analysis',
  xhigh: 'More reasoning than High',
  max: 'Maximum reasoning available',
  adaptive: 'Nhà cung cấp tự điều chỉnh theo độ khó',
}

/** Reasoning levels the catalog declares for one model (possibly none). */
export function effortIdsForModel(
  providers: readonly LlmProviderCatalog[] | undefined,
  providerId: string | undefined,
  modelId: string | undefined,
): string[] {
  if (!providers || !providerId || !modelId) return []
  return providers.find((p) => p.id === providerId)?.efforts_by_model?.[modelId] ?? []
}

/** Dropdown options for one model: Auto first, then its declared levels. */
export function effortOptionsForModel(
  providers: readonly LlmProviderCatalog[] | undefined,
  providerId: string | undefined,
  modelId: string | undefined,
): EffortLevel[] {
  return ['', ...effortIdsForModel(providers, providerId, modelId)].map((id) => ({
    id,
    name: EFFORT_LABELS[id] ?? id,
    description: EFFORT_DESCRIPTIONS[id],
  }))
}

/** Sensible default level for a model: high, then adaptive, then its top. */
export function defaultEffortId(ids: readonly string[]): string | undefined {
  if (ids.includes('high')) return 'high'
  if (ids.includes('adaptive')) return 'adaptive'
  return ids[ids.length - 1]
}

/**
 * Effort to apply when switching models: keep the current level when the
 * new model accepts it, otherwise fall back to that model's sensible
 * default. Models without any level keep the current value
 * retained-but-unsent, mirroring DeepSeek Harness.
 */
export function resolveEffortForModel(
  providers: readonly LlmProviderCatalog[] | undefined,
  providerId: string | undefined,
  modelId: string | undefined,
  current: string | undefined,
): string | undefined {
  const ids = effortIdsForModel(providers, providerId, modelId)
  if (ids.length === 0) return current
  if (current && ids.includes(current)) return current
  return defaultEffortId(ids)
}
