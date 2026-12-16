import {
  IconChevronDownOutline14, BrandWordmark, Tooltip, SelectDropdown,
  IconFolderClose16, IconFolderOpen16, IconBrowseOutline16,
} from '@/components/ui'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import { useAuthStore } from '@/store/useAuthStore'
import { useChatStore } from '@/store/useChatStore'
import { buildModeDropdownOptions } from './modeDropdown'
import css from './HeroShell.module.css'

export interface EmptyHeroProps {
  onOpenWorkspacePicker?: () => void
}

export function EmptyHero({ onOpenWorkspacePicker }: EmptyHeroProps) {
  const { getActiveProject } = useProjectStore()
  const { navigateToProjects, navigateToProjectDetail } = useViewStore()
  const userPreferences = useChatStore((state) => state.userPreferences)
  const selectedModeId = useChatStore((state) => state.selectedModeId)
  const setMode = useChatStore((state) => state.setMode)

  const { isAuthenticated, openLoginModal } = useAuthStore()

  const activeProject = getActiveProject()
  // Same backend-driven mode dropdown as the composer pill (the hero hides
  // that pill): options come from preferences.modes and the picked mode is
  // the one in effect. No frontend-only preset concept.
  const modeOptions = buildModeDropdownOptions(userPreferences?.modes)
  const activeModeId = modeOptions.some((o) => o.value === selectedModeId)
    ? selectedModeId
    : (modeOptions.find((o) => !o.disabled)?.value ?? 'normal')
  const activeModeDescription =
    modeOptions.find((o) => o.value === activeModeId)?.description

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
          {/* Workspace Chip & Active Mode Chip Row */}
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

            {/* 2. Mode dropdown — identical to the composer pill in normal
                chats: opens upward with backend modes, beta ones locked. */}
            <SelectDropdown
              variant="pill"
              placement="top"
              value={activeModeId}
              options={modeOptions}
              title={activeModeDescription}
              ariaLabel="Mode hiện tại"
              onChange={(val) => {
                setMode(val)
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
