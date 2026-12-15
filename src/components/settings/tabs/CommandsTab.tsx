import { useMemo, useState, type ReactNode } from 'react'
import {
  Button,
  IconBranchOutline16,
  IconBrowseOutline16,
  IconChecklistOutline14,
  IconCodeOutline16,
  IconInspectOutline12,
  IconListPenOutline16,
  IconSearchOutline16,
  IconSparkle16,
  SelectDropdown,
} from '@/components/ui'
import { useChatStore } from '@/store/useChatStore'
import type { CitationMode, PreferenceCommand } from '@/services/api'
import {
  BetaBadge,
  SettingNotice,
  SettingSection,
  SettingToggleRow,
  useUserPreferences,
} from '../SettingControls'
import { SettingsCard } from '../SettingsPrimitives'

const BETA_COMMAND_REASON = 'Beta — chưa có lệnh này'

/** Client icons keyed by command id, mirroring the composer slash popup. */
const COMMAND_ICONS: Record<string, ReactNode> = {
  goal: <IconSparkle16 size={18} />,
  plan: <IconListPenOutline16 size={18} />,
  browser: <IconSearchOutline16 size={18} />,
  debug: <IconInspectOutline12 size={18} />,
  explain: <IconBrowseOutline16 size={18} />,
  compare: <IconBranchOutline16 size={18} />,
  find: <IconSearchOutline16 size={18} />,
  table: <IconChecklistOutline14 size={18} />,
  terminal: <IconCodeOutline16 size={18} />,
  cite: <IconInspectOutline12 size={18} />,
}

function commandTitle(command: PreferenceCommand): string {
  const label = command.label?.trim()
  if (label?.startsWith('/')) return label
  // Backend labels are human names ("Giải thích"); keep the slash form
  // the user types next to it.
  return label ? `/${command.id} · ${label}` : `/${command.id}`
}

export function CommandsTab() {
  const { preferences, loading, error, reload } = useUserPreferences()
  const updateUserPreferences = useChatStore((state) => state.updateUserPreferences)
  const [pendingCommandId, setPendingCommandId] = useState<string | null>(null)
  const [savingCitationDefault, setSavingCitationDefault] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // `/cite` is not a registry command (Slice F): it travels through
  // citation_mode, so it gets its own row below instead of a toggle row.
  const commands = useMemo(
    () => (preferences?.commands ?? []).filter((c) => c.id !== 'cite'),
    [preferences],
  )

  const toggleCommand = async (command: PreferenceCommand, nextEnabled: boolean) => {
    const disabledCommands = commands
      .filter((c) => c.available && !c.enabled)
      .map((c) => c.id)
    const nextDisabled = nextEnabled
      ? disabledCommands.filter((id) => id !== command.id)
      : [...new Set([...disabledCommands, command.id])]
    setPendingCommandId(command.id)
    setSaveError(null)
    try {
      await updateUserPreferences({ disabled_commands: nextDisabled })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Không thể lưu thay đổi. Thử lại sau.')
    } finally {
      setPendingCommandId(null)
    }
  }

  const saveCitationDefault = async (value: string) => {
    const next: CitationMode | null = value === '' ? null : (value as CitationMode)
    setSavingCitationDefault(true)
    setSaveError(null)
    try {
      await updateUserPreferences({ citation_mode_default: next })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Không thể lưu mặc định trích dẫn.')
    } finally {
      setSavingCitationDefault(false)
    }
  }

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
          Không tải được danh sách lệnh. {error}
        </SettingNotice>
      )}
      {saveError && (
        <SettingNotice tone="error">Không lưu được thay đổi: {saveError}</SettingNotice>
      )}

      <SettingSection
        title="Lệnh slash"
        description="Lệnh là thao tác nhanh trong một lượt chat (gõ / ở ô nhập). Tắt một lệnh ở đây thì lệnh đó khóa trong popup và máy chủ cũng từ chối khi gửi."
      >
        {loading && !preferences && <SettingNotice>Đang tải danh sách lệnh…</SettingNotice>}
        {!preferences && !loading && (
          <SettingNotice>
            Chưa tải được lệnh nào. Kiểm tra kết nối rồi bấm “Thử lại” ở trên.
          </SettingNotice>
        )}
        {preferences && commands.length === 0 && (
          <SettingNotice>Không có lệnh nào để hiển thị.</SettingNotice>
        )}
        {preferences && commands.length > 0 && (
          <SettingsCard style={{ padding: 0, overflow: 'hidden' }}>
            {commands.map((command) => (
              <SettingToggleRow
                key={command.id}
                icon={COMMAND_ICONS[command.id] ?? <IconSparkle16 size={18} />}
                name={commandTitle(command)}
                description={command.detail ?? undefined}
                checked={command.enabled}
                disabled={!command.available}
                disabledReason={
                  command.available
                    ? null
                    : command.unavailable_reason ?? BETA_COMMAND_REASON
                }
                busy={pendingCommandId === command.id}
                trailing={
                  command.available
                    ? undefined
                    : <BetaBadge>Beta</BetaBadge>
                }
                onToggle={
                  command.available
                    ? (next) => void toggleCommand(command, next)
                    : undefined
                }
              />
            ))}
          </SettingsCard>
        )}
      </SettingSection>

      <SettingSection
        title="/cite — mặc định kiểm chứng trích dẫn"
        description="Chọn /cite trong popup slash để bật kiểm chứng cho phiên hiện tại, hoặc gõ /cite đầu tin nhắn để bật riêng lượt đó. Chọn mặc định dưới đây chỉ đặt trạng thái khởi tạo; bật/tắt trong lúc chat vẫn thắng cho phiên đang mở."
      >
        {preferences && (
          <SettingsCard style={{ padding: 0, overflow: 'hidden' }}>
            <SettingToggleRow
              icon={<IconInspectOutline12 size={18} />}
              name="/cite"
              description="Bật/kiểm chứng trích dẫn — để trống là theo mặc định của máy chủ."
              trailing={
                <SelectDropdown
                  ariaLabel="Mặc định kiểm chứng trích dẫn"
                  value={preferences.citation_mode_default ?? ''}
                  disabled={savingCitationDefault}
                  options={[
                    { value: '', label: 'Theo mặc định máy chủ' },
                    { value: 'off', label: 'Tắt' },
                    { value: 'verified', label: 'Bật' },
                  ]}
                  onChange={(value) => void saveCitationDefault(value)}
                />
              }
            />
          </SettingsCard>
        )}
        {!preferences && !loading && (
          <SettingNotice>Không tải được mặc định trích dẫn.</SettingNotice>
        )}
      </SettingSection>
    </div>
  )
}
