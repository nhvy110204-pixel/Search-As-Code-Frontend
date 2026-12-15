import { useState, useRef } from 'react'
import {
  IconChevronDownOutline14, BrandWordmark, Menu, Tooltip,
  IconFolderClose16, IconFolderOpen16, IconSettingsOutline14, IconBrowseOutline16,
  IconSendOutline16, IconCodeOutline16, IconSparkle16, IconAgentPresetOutline16,
  IconThinkOutline16, IconChecklistOutline14,
} from '@/components/ui'
import type { MenuEntry } from '@/components/ui/Menu'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useAuthStore } from '@/store/useAuthStore'
import css from './HeroShell.module.css'

export interface EmptyHeroProps {
  onOpenWorkspacePicker?: () => void
}

function getPresetIcon(iconName?: string, size = 14) {
  switch (iconName) {
    case 'Send':
      return <IconSendOutline16 size={size} />
    case 'Calendar':
      return <IconChecklistOutline14 size={size} />
    case 'Code2':
      return <IconCodeOutline16 size={size} />
    case 'Sparkles':
      return <IconSparkle16 size={size} />
    case 'Cpu':
      return <IconAgentPresetOutline16 size={size} />
    case 'Bot':
      return <IconThinkOutline16 size={size} />
    default:
      return <IconSendOutline16 size={size} />
  }
}

export function EmptyHero({ onOpenWorkspacePicker }: EmptyHeroProps) {
  const { getActiveProject } = useProjectStore()
  const { navigateToProjects, navigateToProjectDetail } = useViewStore()
  const { presets, selectedPresetId, setSelectedPreset, openSettings } = useSettingsStore()
  const [presetMenuOpen, setPresetMenuOpen] = useState(false)
  const presetAnchorRef = useRef<HTMLButtonElement>(null)

  const { isAuthenticated, openLoginModal } = useAuthStore()

  const activeProject = getActiveProject()
  const activePreset = presets.find((p) => p.id === selectedPresetId) || presets[0]

  const handleProjectClick = () => {
    if (!isAuthenticated) {
      openLoginModal('login')
      return
    }
    if (activeProject) {
      navigateToProjectDetail(activeProject.id, 'documents')
    } else {
      navigateToProjects()
    }
  }

  const menuItems: MenuEntry[] = [
    {
      type: 'label',
      id: 'header-presets',
      text: 'AGENT PRESETS',
    },
    ...presets.map((preset) => {
      // Slice G: Plan mode has no handler yet — keep the hero preset row
      // visible but locked, mirroring the composer mode dropdown. The
      // pair/cordis presets are inherited harness decorations with no
      // backend behaviour in this product, so they are locked the same way.
      const isBetaPreset = preset.id === 'plan' || preset.id === 'pair' || preset.id === 'cordis'
      const labelContent = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontWeight: 500 }}>{preset.name}</span>
          <span
            style={{
              fontSize: 11,
              color: 'var(--dsw-alias-label-tertiary)',
              maxWidth: 220,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {preset.description}
          </span>
        </div>
      )
      return {
        id: preset.id,
        disabled: isBetaPreset,
        label: isBetaPreset ? (
          <Tooltip label="Beta — chưa có mode này" delayMs={300}>
            {labelContent}
          </Tooltip>
        ) : labelContent,
        icon: getPresetIcon(preset.icon, 15),
      }
    }),
    {
      type: 'separator',
      id: 'sep-settings',
    },
    {
      id: 'manage-presets',
      label: 'Manage Agent Presets...',
      icon: <IconSettingsOutline14 size={14} />,
    },
  ]

  const handleSelectPreset = (id: string) => {
    // Beta preset rows are disabled in the menu; guard here too.
    if (id === 'plan' || id === 'pair' || id === 'cordis') return
    setPresetMenuOpen(false)
    if (id === 'manage-presets') {
      openSettings('presets')
    } else {
      setSelectedPreset(id)
    }
  }

  return (
    <div className={css.root}>
      <div className={css.stack}>
        {/* Title Headline with VAI HARNESS Logo */}
        <div className={css.headline}>
          <span className={css.fishHitbox}>
            <BrandWordmark className={css.fish} size={60} />
          </span>
          <span className={css.headlineText}>Tôi có thể giúp gì cho bạn?</span>
        </div>

        <div className={css.body}>
          {/* Workspace Chip & Agent Preset Chip Row */}
          <div className={css.workspaceRow}>
            {/* 1. Project selector chip */}
            <Tooltip label="Xem và quản lý tài liệu dự án" delayMs={300}>
              <button
                type="button"
                className={css.workspace}
                onClick={handleProjectClick}
                aria-label="Chọn dự án làm việc"
              >
                <span className={css.folder}>
                  <IconFolderClose16 size={15} className={css.iconClosed} />
                  <IconFolderOpen16 size={15} className={css.iconOpen} />
                </span>
                <span className={css.workspaceLabel}>
                  {activeProject ? `Dự án: ${activeProject.name}` : 'Chọn không gian dự án'}
                </span>
                {activeProject && (
                  <span
                    style={{
                      fontSize: 11,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: 'var(--dsw-alias-bg-module-platform)',
                      color: 'var(--dsw-alias-label-secondary)',
                      marginLeft: 4,
                    }}
                  >
                    <IconBrowseOutline16 size={10} style={{ display: 'inline', marginRight: 2 }} />
                    {activeProject.document_count || 0} file
                  </span>
                )}
                <IconChevronDownOutline14 className={css.chevron} size={12} />
              </button>
            </Tooltip>

            {/* 2. Agent Preset selector on the right */}
            <Menu
              open={presetMenuOpen}
              portal={true}
              align="start"
              side="bottom"
              selectedId={selectedPresetId}
              onClose={() => setPresetMenuOpen(false)}
              onSelect={handleSelectPreset}
              items={menuItems}
              anchor={
                <Tooltip label={activePreset ? activePreset.description : 'Chọn cấu hình Agent'} delayMs={300}>
                  <button
                    ref={presetAnchorRef}
                    type="button"
                    className={css.workspace}
                    onClick={() => setPresetMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={presetMenuOpen}
                  >
                    <span className={css.folder}>
                      {getPresetIcon(activePreset?.icon, 14)}
                    </span>
                    <span className={css.workspaceLabel}>
                      {activePreset ? activePreset.name : 'Agent preset'}
                    </span>
                    <IconChevronDownOutline14 className={css.chevron} size={12} />
                  </button>
                </Tooltip>
              }
            />
          </div>
        </div>
      </div>
    </div>
  )
}
