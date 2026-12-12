import { useCallback, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import {
  Tooltip, Menu, type MenuEntry,
  IconSettingsOutline14, IconUserOutline16, IconLogoutOutline16, IconClockOutline16, IconSparkle16
} from '@/components/ui'
import { UsageCard } from '@/components/usage/UsageCard'
import { useAuthStore } from '@/store/useAuthStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useLlmKeysStore } from '@/store/useLlmKeysStore'
import css from './SidebarUserControl.module.css'

export interface SidebarUserControlProps {
  wide: boolean
}

export function SidebarUserControl({ wide }: SidebarUserControlProps) {
  const {
    user,
    isAuthenticated,
    openLoginModal,
    openProfileModal,
    logout,
  } = useAuthStore()
  const { openSettings } = useSettingsStore()
  const { usage, fetchUsage, clearUsage } = useLlmKeysStore()

  const [menuOpen, setMenuOpen] = useState(false)
  const [usageOpen, setUsageOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const userId = user?.id ?? null

  // Usage is per user: drop the previous user's numbers when the account changes.
  useEffect(() => {
    clearUsage()
  }, [userId, clearUsage])

  // The quota row shows a live percentage, so pull fresh numbers with the menu.
  useEffect(() => {
    if (!menuOpen || !userId) return
    void fetchUsage()
  }, [menuOpen, userId, fetchUsage])

  const closeUsage = useCallback(() => setUsageOpen(false), [])

  // Wide mode: the chat session menu's left edge sits at its ellipsis anchor
  // (trigger right - gap), and that anchor is inset from the sidebar content
  // edge by the list edge inset + the session row's inline padding (the
  // scrollbar tokens cancel out by design in WorkspaceBrowser's list). Shift
  // the wide trigger rect left by the same two tokens so this menu — opened
  // to the right of the trigger — shares the session menu's left edge.
  const getWideAnchorRect = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return null
    const rect = trigger.getBoundingClientRect()
    const styles = getComputedStyle(trigger)
    const edgeInset = Number.parseFloat(styles.getPropertyValue('--dsh-sidebar-inline-padding')) || 0
    const rowPadding = Number.parseFloat(styles.getPropertyValue('--dsh-session-row-inline-padding')) || 0
    const shift = edgeInset + rowPadding
    return new DOMRect(rect.left - shift, rect.top, rect.width, rect.height)
  }, [])

  const toggleMenu = () => {
    setUsageOpen(false)
    setMenuOpen((v) => !v)
  }

  // When not logged in
  if (!isAuthenticated || !user) {
    return (
      <div className={css.root}>
        {wide ? (
          <button
            type="button"
            className={css.guestBtnWide}
            onClick={() => openLoginModal('login')}
            aria-label="Đăng nhập hoặc đăng ký"
          >
            <IconUserOutline16 size={15} />
            <span className={css.guestBtnLabel}>Đăng nhập / Đăng ký</span>
          </button>
        ) : (
          <Tooltip label="Đăng nhập" delayMs={400} side="right">
            <button
              type="button"
              className={css.userTriggerRail}
              onClick={() => openLoginModal('login')}
              aria-label="Đăng nhập"
            >
              <div className={css.guestAvatar}>
                <IconUserOutline16 size={15} />
              </div>
            </button>
          </Tooltip>
        )}
      </div>
    )
  }

  // When logged in
  const displayName = user.full_name || user.username || 'Người dùng'
  const displayEmail = user.email || `@${user.username}`
  const initialLetter = displayName.charAt(0).toUpperCase()

  const tokenLimit = usage?.daily_platform_tokens_limit ?? 0
  const usagePercent = usage && tokenLimit > 0
    ? Math.min(100, Math.round((usage.daily_platform_tokens / tokenLimit) * 100))
    : null

  const menuItems: MenuEntry[] = [
    {
      id: 'profile',
      label: 'Hồ sơ người dùng',
      icon: <IconUserOutline16 size={14} />,
    },
    {
      id: 'settings',
      label: 'Cài đặt',
      icon: <IconSettingsOutline14 size={14} />,
    },
    {
      id: 'usage',
      label: 'Mức sử dụng',
      icon: <IconClockOutline16 size={14} />,
      value: usagePercent === null ? undefined : `${usagePercent}%`,
    },
    {
      type: 'separator',
      id: 'sep-auth-1',
    },
    {
      id: 'logout',
      label: 'Đăng xuất',
      icon: <IconLogoutOutline16 size={14} />,
      danger: true,
    },
  ]

  const handleMenuSelect = (id: string) => {
    setMenuOpen(false)
    if (id === 'profile') {
      openProfileModal()
    } else if (id === 'settings') {
      openSettings('general')
    } else if (id === 'usage') {
      setUsageOpen(true)
    } else if (id === 'logout') {
      logout()
    }
  }

  const triggerNode = wide ? (
    <button
      ref={triggerRef}
      type="button"
      className={clsx(css.userTriggerWide, menuOpen && css.open)}
      onClick={toggleMenu}
      aria-label="Tài khoản cá nhân"
      aria-expanded={menuOpen}
    >
      <div className={css.avatar}>
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={displayName}
            className={css.avatarImg}
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = 'none'
            }}
          />
        ) : (
          <span>{initialLetter}</span>
        )}
      </div>
      <div className={css.userInfo}>
        <span className={css.displayName}>{displayName}</span>
        <span className={css.displayEmail}>{displayEmail}</span>
      </div>
    </button>
  ) : (
    <Tooltip label={`${displayName} (${displayEmail})`} delayMs={400} side="right">
      <button
        ref={triggerRef}
        type="button"
        className={clsx(css.userTriggerRail, menuOpen && css.open)}
        onClick={toggleMenu}
        aria-label="Tài khoản cá nhân"
        aria-expanded={menuOpen}
      >
        <div className={css.avatar}>
          {user.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={displayName}
              className={css.avatarImg}
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = 'none'
              }}
            />
          ) : (
            <span>{initialLetter}</span>
          )}
        </div>
      </button>
    </Tooltip>
  )

  return (
    <div className={css.root}>
      <Menu
        open={menuOpen}
        anchor={triggerNode}
        items={menuItems}
        onSelect={handleMenuSelect}
        onClose={() => setMenuOpen(false)}
        side="right"
        align="end"
        small
        className={clsx(css.menuWrapper, wide && css.menuWrapperWide)}
        portal
        getAnchorRect={wide ? getWideAnchorRect : undefined}
      />
      {usageOpen && <UsageCard anchorRef={triggerRef} onClose={closeUsage} />}
    </div>
  )
}
