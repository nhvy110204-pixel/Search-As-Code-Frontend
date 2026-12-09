import { useState, useCallback, useRef, useEffect } from 'react'
import clsx from 'clsx'
import { SidebarRoot } from '@/components/sidebar/SidebarRoot'
import { ConversationRoot } from '@/components/conversation/ConversationRoot'
import { ProjectsRoot } from '@/components/projects/ProjectsRoot'
import { SettingsModal } from '@/components/settings'
import { LoginModal } from '@/components/auth/LoginModal'
import { UserProfileModal } from '@/components/auth/UserProfileModal'
import { useAuthStore } from '@/store/useAuthStore'
import { useChatStore } from '@/store/useChatStore'
import { useViewStore } from '@/store/useViewStore'
import { RightPanel } from './RightPanel'
import { useRightPanelStore } from '@/store/useRightPanelStore'
import css from './AppFrame.module.css'

const SIDEBAR_AUTO_COLLAPSE = 1024
const MOBILE_BREAKPOINT = 768

export function AppFrame() {
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1200))
  const isMobile = viewportWidth <= MOBILE_BREAKPOINT
  const isNarrow = viewportWidth < SIDEBAR_AUTO_COLLAPSE

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < SIDEBAR_AUTO_COLLAPSE : false))
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(260)
  const [dragging, setDragging] = useState(false)
  const [detailsWidth, setDetailsWidth] = useState(440)
  const [detailsDragging, setDetailsDragging] = useState(false)

  const originX = useRef(0)
  const startWidth = useRef(260)
  const detailsOriginX = useRef(0)
  const detailsStartWidth = useRef(440)
  const frameRef = useRef<HTMLDivElement>(null)

  // Initialize auth session on mount
  useEffect(() => {
    useAuthStore.getState().initAuth()
  }, [])

  // Track viewport width changes
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth
      setViewportWidth(w)
      if (w < SIDEBAR_AUTO_COLLAPSE && !sidebarCollapsed && !isMobile) {
        setSidebarCollapsed(true)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [sidebarCollapsed, isMobile])

  // Drag handle for sidebar resizing on desktop
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    originX.current = e.clientX
    startWidth.current = sidebarWidth
    setDragging(true)
  }, [sidebarWidth, isMobile])

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dx = e.clientX - originX.current
    const newWidth = Math.max(200, Math.min(420, startWidth.current + dx))
    setSidebarWidth(newWidth)
  }, [])

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.currentTarget.releasePointerCapture(e.pointerId)
    setDragging(false)
  }, [])

  const handleToggleSidebar = () => {
    if (isMobile) {
      setMobileDrawerOpen((v) => !v)
    } else {
      setSidebarCollapsed((v) => !v)
    }
  }

  const { isAuthenticated } = useAuthStore()
  const { currentView } = useViewStore()
  const activeSessionId = useChatStore((state) => state.activeSessionId)

  useEffect(() => {
    if (isMobile) {
      setMobileDrawerOpen(false)
    }
  }, [isMobile, activeSessionId, currentView])
  const panelSessionId = useChatStore((state) =>
    state.sessions.find((session) => session.id === state.activeSessionId)?.id
      ?? state.sessions[0]?.id
      ?? null,
  )
  const rightPanelOpen = useRightPanelStore((state) =>
    panelSessionId ? state.bySession[panelSessionId]?.isOpen ?? false : false,
  )
  const rightPanelFullscreen = useRightPanelStore((state) =>
    panelSessionId ? state.bySession[panelSessionId]?.isFullscreen ?? false : false,
  )
  const closeRightPanel = useRightPanelStore((state) => state.closePanel)
  const showRightPanel = rightPanelOpen && currentView === 'chat' && panelSessionId !== null
  const fullscreenLeft = isAuthenticated && !isMobile
    ? sidebarCollapsed ? 56 : sidebarWidth
    : 0

  const handleDetailsPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    detailsOriginX.current = event.clientX
    detailsStartWidth.current = detailsWidth
    setDetailsDragging(true)
  }, [detailsWidth, isMobile])

  const handleDetailsPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const delta = detailsOriginX.current - event.clientX
    setDetailsWidth(Math.max(320, Math.min(720, detailsStartWidth.current + delta)))
  }, [])

  const handleDetailsPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    setDetailsDragging(false)
  }, [])

  const handleDetailsResizeKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const delta = event.key === 'ArrowLeft' ? 16 : -16
    setDetailsWidth((width) => Math.max(320, Math.min(720, width + delta)))
  }, [])

  // Grid columns definition:
  // Unauthenticated: 1fr (no sidebar)
  // Authenticated:
  //   Desktop: 56px (rail) or sidebarWidth (expanded) + 1fr (chat)
  //   Mobile: 1fr (chat full width, sidebar is fixed overlay)
  const gridColumns = [
    ...(isAuthenticated && !isMobile ? [sidebarCollapsed ? '56px' : `${sidebarWidth}px`] : []),
    'minmax(0, 1fr)',
    ...(showRightPanel && !isMobile ? [`${detailsWidth}px`] : []),
  ].join(' ')

  return (
    <div
      ref={frameRef}
      className={css.frame}
      style={{ gridTemplateColumns: gridColumns }}
      data-dragging={dragging || detailsDragging || undefined}
    >
      {/* Mobile Drawer Mask */}
      {isMobile && isAuthenticated && (
        <div
          className={clsx(css.mobileBackdrop, mobileDrawerOpen && css.mobileBackdropActive)}
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Column (Only rendered when user is authenticated) */}
      {isAuthenticated && (
        <div
          className={clsx(
            css.sidebarCol,
            isMobile && css.sidebarDrawer,
            isMobile && mobileDrawerOpen && css.sidebarDrawerOpen
          )}
        >
          <SidebarRoot
            collapsed={!isMobile && sidebarCollapsed}
            isMobile={isMobile}
            width={sidebarWidth}
            onToggleCollapse={handleToggleSidebar}
            onNavigate={() => {
              if (isMobile) setMobileDrawerOpen(false)
            }}
          />
        </div>
      )}

      {/* Resize Drag Handle (Desktop only when authenticated) */}
      {isAuthenticated && !sidebarCollapsed && !isMobile && (
        <div
          className={css.handle}
          style={{ left: sidebarWidth }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label="Resize sidebar"
        />
      )}

      {/* Main Center Column (Chat or Projects) */}
      <div className={css.centerCol}>
        {currentView === 'projects' ? (
          <ProjectsRoot />
        ) : (
          <ConversationRoot onOpenMobileSidebar={() => setMobileDrawerOpen(true)} isMobile={isMobile} />
        )}
      </div>

      {showRightPanel && panelSessionId !== null && isMobile && (
        <div
          className={css.detailsBackdrop}
          onClick={() => closeRightPanel(panelSessionId)}
          aria-hidden="true"
        />
      )}
      {showRightPanel && panelSessionId !== null && (
        <RightPanel
          sessionId={panelSessionId}
          width={detailsWidth}
          fullscreen={rightPanelFullscreen}
          fullscreenOffset={fullscreenLeft}
          mobile={isMobile}
          onResizeStart={handleDetailsPointerDown}
          onResizeMove={handleDetailsPointerMove}
          onResizeEnd={handleDetailsPointerUp}
          onResizeKeyDown={handleDetailsResizeKeyDown}
        />
      )}

      {/* Settings Modal Layer */}
      <SettingsModal />

      {/* Auth Modals Layer */}
      <LoginModal />
      <UserProfileModal />
    </div>
  )
}
