import { useState } from 'react'
import {
  IconEllipsisOutline16, IconDownloadOutline16, IconLightOutline16, IconDarkOutline16, IconFollowsystemOutline16,
  IconSettingsOutline16,
  Menu, Tooltip, type MenuEntry,
} from '@/components/ui'
import { useThemeStore } from '@/store/useThemeStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import css from './HeaderSettingsPopover.module.css'

export function HeaderSettingsPopover({ onDownloadSessionLog }: { onDownloadSessionLog?: () => void }) {
  const [open, setOpen] = useState(false)

  const { theme, setTheme } = useThemeStore()
  const openSettings = useSettingsStore((state) => state.openSettings)

  const handleSelect = (id: string) => {
    if (id === 'light' || id === 'dark' || id === 'system') {
      // Theme applies immediately; keep the menu open for comparison.
      setTheme(id)
    } else if (id === 'download') {
      onDownloadSessionLog?.()
      setOpen(false)
    } else if (id === 'settings') {
      setOpen(false)
      openSettings('general')
    }
  }

  const items: MenuEntry[] = [
    { type: 'label', id: 'group-theme', text: 'Giao diện' },
    { id: 'light', label: 'Sáng', icon: <IconLightOutline16 size={14} /> },
    { id: 'dark', label: 'Tối', icon: <IconDarkOutline16 size={14} /> },
    { id: 'system', label: 'Hệ thống', icon: <IconFollowsystemOutline16 size={14} /> },
    { type: 'separator', id: 'sep-session' },
  ]
  if (onDownloadSessionLog) {
    items.push({
      id: 'download',
      label: 'Tải xuống nhật ký phiên',
      icon: <IconDownloadOutline16 size={14} />,
    })
  }
  items.push({
    id: 'settings',
    label: 'Cài đặt',
    icon: <IconSettingsOutline16 size={14} />,
  })

  const trigger = (
    <Tooltip label="Tùy chọn giao diện & cài đặt" delayMs={400}>
      <button
        type="button"
        className={css.settingsTrigger}
        aria-label="Mở menu tùy chọn"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <IconEllipsisOutline16 size={16} />
      </button>
    </Tooltip>
  )

  return (
    <Menu
      open={open}
      anchor={trigger}
      items={items}
      selectedId={theme}
      onSelect={handleSelect}
      onClose={() => setOpen(false)}
      side="bottom"
      align="end"
      portal
      small
    />
  )
}
