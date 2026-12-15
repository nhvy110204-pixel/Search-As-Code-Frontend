import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import {
  IconSettingsOutline16,
  IconKeyOutline16,
  IconAgentPresetOutline16,
  IconPersonalizationOutline16,
  IconChecklistOutline14,
  IconThinkOutline16,
  IconCloseOutline16,
  IconLogoutOutline16,
  IconQuestionOutline14,
  Tooltip,
} from '@/components/ui'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useAuthStore } from '@/store/useAuthStore'
import { GeneralTab } from './tabs/GeneralTab'
import { ApiKeysTab } from './tabs/ApiKeysTab'
import { PresetsTab } from './tabs/PresetsTab'
import { ToolsTab } from './tabs/ToolsTab'
import { CommandsTab } from './tabs/CommandsTab'
import { ModesTab } from './tabs/ModesTab'
import css from './SettingsModal.module.css'

interface TabDef {
  id: string
  label: string
  icon: React.ReactNode
}

/** Per-tab explanations live in the corner help tooltip, not the tab body. */
const TAB_HELP_TEXTS: Record<string, string> = {
  'api-keys':
    'API key cá nhân (BYOK): Khóa được mã hóa trên máy chủ; sau khi lưu chỉ hiển thị phần đuôi. Khi dùng khóa của bạn, hạn mức token của nền tảng không áp dụng cho các lượt trò chuyện đó.',
  tools:
    'Công cụ bật/tắt được lưu trên máy chủ vào preferences và áp dụng từ các lượt chat sau. Công cụ chưa đủ điều kiện (ví dụ thiếu khóa web) bị khóa kèm lý do. MCP chưa có engine nên chỉ hiển thị dạng xem trước.',
  commands:
    'Lệnh slash là thao tác nhanh của một lượt chat (gõ / ở ô nhập). Tắt lệnh ở đây sẽ khóa lệnh đó trong popup. /cite đi đường riêng qua citation_mode: chọn trong popup là bật cho phiên, gõ đầu tin nhắn là bật cho một lượt.',
  modes:
    'Mode là luồng chính của cả lượt trả lời (hiện chỉ Normal chạy thật; Plan/Deep Research là Beta). Đừng nhầm với lệnh slash — lệnh chỉ đổi cách trả lời của lượt đó.',
}

const TABS: TabDef[] = [
  { id: 'general', label: 'Chung & Giao diện', icon: <IconSettingsOutline16 size={16} /> },
  { id: 'api-keys', label: 'API Keys', icon: <IconKeyOutline16 size={16} /> },
  { id: 'presets', label: 'Chế độ Agent', icon: <IconAgentPresetOutline16 size={16} /> },
  { id: 'tools', label: 'Công cụ & Tích hợp', icon: <IconPersonalizationOutline16 size={16} /> },
  { id: 'commands', label: 'Lệnh', icon: <IconChecklistOutline14 size={16} /> },
  { id: 'modes', label: 'Chế độ', icon: <IconThinkOutline16 size={16} /> },
]

export function SettingsModal() {
  const {
    isSettingsOpen,
    activeSettingsTab,
    closeSettings,
    setSettingsTab,
    hideContentTitle,
  } = useSettingsStore()

  const { logout, isAuthenticated } = useAuthStore()

  const modalRef = useRef<HTMLDivElement>(null)
  const [helpPos, setHelpPos] = useState<{ right: number; bottom: number } | null>(null)

  // Position the portaled help button at the modal's bottom-right corner.
  useLayoutEffect(() => {
    if (!isSettingsOpen) return
    const place = () => {
      const r = modalRef.current?.getBoundingClientRect()
      if (r) {
        setHelpPos({
          right: window.innerWidth - r.right + 20,
          bottom: window.innerHeight - r.bottom + 16,
        })
      }
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [isSettingsOpen, activeSettingsTab])

  // Close on Escape key
  useEffect(() => {
    if (!isSettingsOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isSettingsOpen, closeSettings])

  if (!isSettingsOpen) return null

  const currentTab = TABS.find((t) => t.id === activeSettingsTab) || TABS[0]

  return (
    <div className={css.overlay} role="presentation">
      {/* Backdrop */}
      <div className={css.mask} onClick={closeSettings} aria-hidden="true" />

      {/* Main Settings Modal */}
      <div
        ref={modalRef}
        className={css.modal}
        role="dialog"
        aria-modal="true"
        aria-label="Cài đặt hệ thống"
      >
        {/* Top-Right Circular Close Button */}
        <button
          type="button"
          className={css.modalClose}
          onClick={closeSettings}
          aria-label="Đóng cài đặt"
        >
          <IconCloseOutline16 size={15} />
        </button>

        {/* Left Sidebar (240px) */}
        <aside className={css.sidebar}>
          <div className={css.sidebarHeader}>
            <h2 className={css.sidebarTitle}>Cài đặt</h2>
          </div>

          <nav className={css.navList}>
            {TABS.map((tab) => {
              const isActive = activeSettingsTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={clsx(css.navItem, isActive && css.active)}
                  onClick={() => setSettingsTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className={css.navIcon}>{tab.icon}</span>
                  <span className={css.navLabel}>{tab.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Sidebar Footer with Logout */}
          <div className={css.sidebarFooter}>
            {isAuthenticated && (
              <button
                type="button"
                className={css.logoutBtn}
                onClick={() => {
                  closeSettings()
                  logout()
                }}
              >
                <span className={css.logoutIcon}>
                  <IconLogoutOutline16 size={16} />
                </span>
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        </aside>

        {/* Right Content Area */}
        <main className={css.content}>
          {!hideContentTitle && (
            <div className={css.contentHeader}>
              <h3 className={css.contentTitle}>{currentTab.label}</h3>
            </div>
          )}

          <div key={activeSettingsTab} className={css.tabContent}>
            {activeSettingsTab === 'general' && <GeneralTab />}
            {activeSettingsTab === 'api-keys' && <ApiKeysTab />}
            {activeSettingsTab === 'presets' && <PresetsTab />}
            {activeSettingsTab === 'tools' && <ToolsTab />}
            {activeSettingsTab === 'commands' && <CommandsTab />}
            {activeSettingsTab === 'modes' && <ModesTab />}
          </div>
        </main>

        {/* Portaled to body: inside the modal its overflow would clip the
            tooltip bubble when it flips below the corner button. */}
        {!hideContentTitle && TAB_HELP_TEXTS[activeSettingsTab] && helpPos && createPortal(
          <div className={css.helpTip} style={{ right: helpPos.right, bottom: helpPos.bottom }}>
            <Tooltip label={TAB_HELP_TEXTS[activeSettingsTab]} side="top" delayMs={200} maxWidth={300}>
              <button type="button" className={css.helpButton} aria-label="Giải thích thêm">
                <IconQuestionOutline14 size={16} />
              </button>
            </Tooltip>
          </div>,
          document.body,
        )}
      </div>
    </div>
  )
}
