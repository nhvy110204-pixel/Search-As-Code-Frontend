import type { ReactNode } from 'react'
import {
  IconAgentPresetOutline16,
  IconListPenOutline16,
  IconSearchOutline16,
  IconSendOutline16,
} from '@/components/ui'
import type { PreferenceMode } from '@/services/api'

/**
 * Shared mode-dropdown options built from the backend mode list
 * (`preferences.modes`, the same source as the Settings Modes tab).
 * Descriptions fall back to the Modes tab's copy when the backend sends
 * none, and every option carries a hover tooltip with its description
 * (beta-locked options keep their unavailable reason instead).
 */
const FALLBACK_MODE_DESCRIPTIONS: Record<string, string> = {
  normal: 'Trò chuyện trực tiếp và trả lời ngay — luồng đang dùng.',
  plan: 'Lập kế hoạch chi tiết trước khi thực thi.',
  deep_research: 'Tra cứu nhiều bước trên tài liệu dự án.',
}

function modeIcon(modeId: string): ReactNode {
  const id = modeId.toLowerCase()
  if (id === 'plan') return <IconListPenOutline16 size={14} />
  if (id.includes('research')) return <IconSearchOutline16 size={14} />
  if (id === 'normal' || id === 'chat' || id === 'standard') {
    return <IconSendOutline16 size={14} />
  }
  return <IconAgentPresetOutline16 size={14} />
}

export function buildModeDropdownOptions(modes?: PreferenceMode[] | null) {
  const list =
    modes && modes.length > 0
      ? modes
      : [
          {
            id: 'normal',
            label: 'Normal',
            available: true,
            enabled: true,
          } as PreferenceMode,
        ]
  return list.map((m) => {
    const description =
      m.description ?? m.detail ?? FALLBACK_MODE_DESCRIPTIONS[m.id.toLowerCase()]
    return {
      value: m.id,
      label: m.label,
      description,
      icon: modeIcon(m.id),
      disabled: !m.available,
      tooltip: m.available
        ? description
        : (m.unavailable_reason ?? 'Beta — chưa có mode này'),
    }
  })
}
