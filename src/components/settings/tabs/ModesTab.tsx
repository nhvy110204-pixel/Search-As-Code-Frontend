import type { ReactNode } from 'react'
import {
  Button,
  IconAgentPresetOutline16,
  IconListPenOutline16,
  IconSearchOutline16,
  IconSendOutline16,
} from '@/components/ui'
import type { PreferenceMode } from '@/services/api'
import {
  BetaBadge,
  SettingNotice,
  SettingPill,
  SettingSection,
  SettingToggleRow,
  useUserPreferences,
} from '../SettingControls'
import { SettingsCard } from '../SettingsPrimitives'

const BETA_MODE_REASON = 'Beta — chưa có mode này'

function modeIcon(mode: PreferenceMode): ReactNode {
  const id = mode.id.toLowerCase()
  if (id === 'normal' || id === 'chat' || id === 'standard') return <IconSendOutline16 size={18} />
  if (id === 'plan') return <IconListPenOutline16 size={18} />
  if (id.includes('research')) return <IconSearchOutline16 size={18} />
  return <IconAgentPresetOutline16 size={18} />
}

function modeFallbackDescription(mode: PreferenceMode): string | undefined {
  const id = mode.id.toLowerCase()
  if (id === 'normal' || id === 'chat' || id === 'standard') {
    return 'Trò chuyện trực tiếp và trả lời ngay — luồng đang dùng.'
  }
  if (id === 'plan') return 'Lập kế hoạch chi tiết trước khi thực thi.'
  if (id.includes('research')) return 'Tra cứu nhiều bước trên tài liệu dự án.'
  return undefined
}


export function ModesTab() {
  const { preferences, loading, error, reload } = useUserPreferences()
  const modes = preferences?.modes ?? []

  return (
    <div>
      {error && (
        <SettingNotice
          tone="error"
          action={
            <Button size="sm" variant="ghost" type="button" onClick={reload}>
              Thử lại
            </Button>
          }
        >
          Không tải được danh sách chế độ. {error}
        </SettingNotice>
      )}

      {/* The mode-vs-command explanation lives in the modal's corner help
          tooltip; only the cross-tab pointer is kept here. */}
      <SettingSection description="Bật/tắt lệnh ở tab Lệnh.">
        {loading && !preferences && <SettingNotice>Đang tải danh sách chế độ…</SettingNotice>}
        {!preferences && !loading && (
          <SettingNotice>
            Chưa tải được chế độ nào. Kiểm tra kết nối rồi bấm “Thử lại” ở trên.
          </SettingNotice>
        )}
        {preferences && modes.length === 0 && (
          <SettingNotice>Không có chế độ nào để hiển thị.</SettingNotice>
        )}
        {preferences && modes.length > 0 && (
          <SettingsCard style={{ padding: 0, overflow: 'hidden' }}>
            {modes.map((mode) => (
              <SettingToggleRow
                key={mode.id}
                icon={modeIcon(mode)}
                name={mode.label?.trim() ? mode.label : mode.id}
                description={
                  mode.description ?? mode.detail ?? modeFallbackDescription(mode)
                }
                disabled={!mode.available}
                disabledReason={
                  mode.available ? null : mode.unavailable_reason ?? BETA_MODE_REASON
                }
                trailing={
                  mode.available ? (
                    <SettingPill tone="active">Đang dùng</SettingPill>
                  ) : (
                    <BetaBadge>Beta</BetaBadge>
                  )
                }
              />
            ))}
          </SettingsCard>
        )}
      </SettingSection>
    </div>
  )
}
