import { useMemo, useState, type ReactNode } from 'react'
import {
  Button,
  IconBranchOutline16,
  IconBrowseOutline16,
  IconChecklistOutline14,
  IconCodeOutline16,
  IconGlobeOutline14,
  IconInspectOutline12,
  IconListPenOutline16,
  IconSearchOutline16,
  IconSettingsOutline16,
  IconSparkle16,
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
  browser: <IconGlobeOutline14 size={18} />,
  debug: <IconSettingsOutline16 size={18} />,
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
  // citation_mode, so it gets its own toggle row below. The switch is
  // binary by design (same pill toggle as the command rows above): on
  // writes an explicit "verified", off writes an explicit "off" — there is
  // no passthrough to the server default.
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

  const saveCitationDefault = async (next: CitationMode) => {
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
    // paddingBottom: bottom clearance so the last row (/cite) sits clear of
    // the modal's rounded bottom corner and the corner help button (pinned
    // bottom-right) at full scroll. Mirrors ToolsTab's root padding.
    <div style={{ paddingBottom: 40 }}>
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

      {/* The slash-command explanation lives in the corner help tooltip;
          only the server-side rejection detail is kept here. */}
      <SettingSection description="Máy chủ cũng từ chối lệnh đã tắt khi gửi.">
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

      {/* The /cite popup-vs-typed explanation lives in the corner help
          tooltip; only the initial-state precedence detail is kept here. */}
      <SettingSection description="Mặc định này chỉ đặt trạng thái khởi tạo; bật/tắt trong lúc chat vẫn thắng cho phiên đang mở.">
        {preferences && (
          <SettingsCard style={{ padding: 0, overflow: 'hidden' }}>
            <SettingToggleRow
              icon={<IconInspectOutline12 size={18} />}
              name="/cite"
              description="Bật/kiểm chứng trích dẫn cho mọi lượt chat mặc định."
              checked={preferences.citation_mode_default === 'verified'}
              busy={savingCitationDefault}
              onToggle={(next) => void saveCitationDefault(next ? 'verified' : 'off')}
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
