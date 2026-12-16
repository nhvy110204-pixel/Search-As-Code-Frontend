import { useMemo, useState, type ReactNode } from 'react'
import {
  Button,
  IconBranchOutline16,
  IconBrowseOutline16,
  IconCheckOutline16,
  IconChecklistOutline14,
  IconCloseOutline16,
  IconCodeOutline16,
  IconDataOutline16,
  IconDownloadOutline16,
  IconEyeOutline16,
  IconFolderOpen16,
  IconFolderOpenOutline16,
  IconGlobeOutline14,
  IconListPenOutline16,
  IconPinFill12,
  IconSearchOutline16,
  IconSkillOutline16,
  IconSparkle16,
  SlidingSegmentedControl,
} from '@/components/ui'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useChatStore } from '@/store/useChatStore'
import type { PreferenceTool } from '@/services/api'
import {
  BetaBadge,
  SettingNotice,
  SettingSection,
  SettingToggleRow,
  useUserPreferences,
} from '../SettingControls'
import { SettingsCard } from '../SettingsPrimitives'
import css from './ToolsTab.module.css'

type FilterTab = 'available' | 'connected'

/**
 * Client icon per tool id; the backend catalog carries no icons. One
 * distinct design-system icon per tool (no shared family glyphs); unknown
 * future tools fall back to the sparkle.
 */
const TOOL_ICONS: Record<string, ReactNode> = {
  'retrieval.query': <IconDataOutline16 size={18} />,
  'retrieval.fanout': <IconBranchOutline16 size={18} />,
  'document.outline': <IconListPenOutline16 size={18} />,
  'document.summaries': <IconSparkle16 size={18} />,
  'document.list': <IconFolderOpenOutline16 size={18} />,
  'document.read': <IconEyeOutline16 size={18} />,
  'facets.check': <IconCheckOutline16 size={18} />,
  'spill.read': <IconDownloadOutline16 size={18} />,
  'sandbox.exec': <IconCodeOutline16 size={18} />,
  'skill.list': <IconSkillOutline16 size={18} />,
  'skill.read': <IconBrowseOutline16 size={18} />,
  'memory.remember': <IconPinFill12 size={18} />,
  'todo.write': <IconChecklistOutline14 size={18} />,
  'web.search': <IconSearchOutline16 size={18} />,
  'web.fetch': <IconGlobeOutline14 size={18} />,
}

function toolIcon(tool: PreferenceTool): ReactNode {
  return TOOL_ICONS[tool.id] ?? <IconSparkle16 size={18} />
}

export function ToolsTab() {
  const { preferences, loading, error, reload } = useUserPreferences()
  const updateUserPreferences = useChatStore((state) => state.updateUserPreferences)
  // MCP entries are display-only preview rows now (no MCP engine yet); the
  // names/urls still come from the local settings list, nothing toggles.
  const mcpServers = useSettingsStore((state) => state.mcpServers)

  const [filterTab, setFilterTab] = useState<FilterTab>('available')
  const [query, setQuery] = useState('')
  const [pendingToolId, setPendingToolId] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const tools = useMemo(() => preferences?.tools ?? [], [preferences])

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tools.filter((tool) => {
      if (filterTab === 'connected' && !tool.enabled) return false
      if (!q) return true
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.id.toLowerCase().includes(q) ||
        (tool.description ?? '').toLowerCase().includes(q)
      )
    })
  }, [tools, filterTab, query])

  const filteredMcp = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return mcpServers
    return mcpServers.filter(
      (server) => server.name.toLowerCase().includes(q) || server.url.toLowerCase().includes(q),
    )
  }, [mcpServers, query])

  const toggleTool = async (tool: PreferenceTool, nextEnabled: boolean) => {
    // disabled_tools is derived from the currently loaded preferences:
    // `enabled` is exactly "not in disabled_tools" on the backend (even
    // for readiness-locked tools), so preserving every !enabled id keeps
    // a previously disabled web/skill tool disabled across this update.
    const disabledTools = tools.filter((t) => !t.enabled).map((t) => t.id)
    const nextDisabledTools = nextEnabled
      ? disabledTools.filter((id) => id !== tool.id)
      : [...new Set([...disabledTools, tool.id])]
    setPendingToolId(tool.id)
    setSaveError(null)
    try {
      await updateUserPreferences({ disabled_tools: nextDisabledTools })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Không thể lưu thay đổi. Thử lại sau.')
    } finally {
      setPendingToolId(null)
    }
  }

  return (
    <div className={css.root}>
      {/* Search + scope filter (connected = enabled in preferences). */}
      <div className={css.searchBar}>
        <IconSearchOutline16 size={16} className={css.searchIcon} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm kiếm công cụ..."
          aria-label="Tìm kiếm công cụ"
          className={css.searchInput}
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} className={css.searchClear} aria-label="Xóa tìm kiếm">
            <IconCloseOutline16 size={14} />
          </button>
        )}
      </div>

      <div className={css.segmented}>
        <SlidingSegmentedControl<FilterTab>
          options={[
            { id: 'available', label: 'Có sẵn' },
            { id: 'connected', label: 'Đã kết nối' },
          ]}
          value={filterTab}
          onChange={setFilterTab}
        />
      </div>

      {error && (
        <SettingNotice
          tone="error"
          action={
            <Button size="sm" variant="ghost" type="button" onClick={reload}>
              Thử lại
            </Button>
          }
        >
          Không tải được danh sách công cụ. {error}
        </SettingNotice>
      )}
      {saveError && (
        <SettingNotice tone="error">Không lưu được thay đổi: {saveError}</SettingNotice>
      )}

      {/* Storage/application/locking details live in the corner help tooltip. */}
      <SettingSection>
        {loading && !preferences && <SettingNotice>Đang tải danh sách công cụ…</SettingNotice>}
        {!preferences && !loading && (
          <SettingNotice>
            Chưa tải được công cụ nào. Kiểm tra kết nối rồi bấm “Thử lại” ở trên.
          </SettingNotice>
        )}
        {preferences && filteredTools.length === 0 && (
          <SettingNotice>
            {filterTab === 'connected'
              ? 'Chưa có công cụ nào đang bật.'
              : 'Không có công cụ phù hợp với tìm kiếm.'}
          </SettingNotice>
        )}
        {preferences && filteredTools.length > 0 && (
          <SettingsCard style={{ padding: 0, overflow: 'hidden' }}>
            {filteredTools.map((tool) => (
              <SettingToggleRow
                key={tool.id}
                icon={toolIcon(tool)}
                name={tool.name}
                description={tool.description ?? undefined}
                checked={tool.enabled}
                disabled={!tool.available}
                disabledReason={
                  tool.available
                    ? null
                    : tool.unavailable_reason ?? 'Công cụ chưa sẵn sàng để sử dụng.'
                }
                busy={pendingToolId === tool.id}
                onToggle={(next) => void toggleTool(tool, next)}
              />
            ))}
          </SettingsCard>
        )}
      </SettingSection>

      {/* MCP: no engine yet — every row is a locked preview, no connect. */}
      <SettingSection
        title="MCP Servers"
        description="MCP chưa có trên máy chủ nên chưa kết nối được. Các mục dưới đây chỉ để xem trước."
      >
        {filteredMcp.length === 0 ? (
          <SettingNotice>Không có MCP server nào để hiển thị.</SettingNotice>
        ) : (
          <SettingsCard style={{ padding: 0, overflow: 'hidden' }}>
            {filteredMcp.map((server) => (
              <SettingToggleRow
                key={`${server.name}-${server.url}`}
                icon={<IconFolderOpen16 size={18} />}
                name={server.name}
                description={server.url}
                disabled
                disabledReason="Beta — chưa có MCP. Tính năng này chưa khả dụng."
                trailing={<BetaBadge>Beta — chưa có MCP</BetaBadge>}
              />
            ))}
          </SettingsCard>
        )}
      </SettingSection>
    </div>
  )
}
