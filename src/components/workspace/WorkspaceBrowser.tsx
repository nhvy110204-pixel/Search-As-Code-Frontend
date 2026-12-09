import { useState, useRef, useEffect, useMemo } from 'react'
import clsx from 'clsx'
import {
  Button, IconCloseOutline16, IconPersonalizationOutline16, IconProjectAddOutline16,
  IconSearchOutline16, Menu, Modal, Tooltip,
} from '@/components/ui'
import { CreateProjectModal } from '@/components/projects/CreateProjectModal'
import { useChatStore } from '@/store/useChatStore'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import { ProjectRow, SessionRow, formatCompactTime } from './Rows'
import type { ChatSession } from '@/types/chat'
import css from './WorkspaceBrowser.module.css'

const INITIAL_VISIBLE_SESSIONS = 5
const UNGROUPED_ID = '__ungrouped__'

type SessionFilter = 'all' | 'pinned'

export interface WorkspaceBrowserProps {
  wide?: boolean
}

export function WorkspaceBrowser({ wide = true }: WorkspaceBrowserProps) {
  const {
    sessions,
    activeSessionId,
    isStreaming,
    selectSession,
    newSession,
    deleteSession,
    forkSession,
    archiveSession,
    togglePinSession,
    updateSessionTitle,
    fetchSessionsForProject,
  } = useChatStore()

  const { projects, activeProjectId, setActiveProject, deleteProject } = useProjectStore()
  const { navigateToChat } = useViewStore()

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>('all')
  const [createProjectOpen, setCreateProjectOpen] = useState(false)

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() =>
    activeProjectId ? { [activeProjectId]: true } : {}
  )
  const [showAllMap, setShowAllMap] = useState<Record<string, boolean>>({})
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)

  // Dialog targets
  const [renameSessionTarget, setRenameSessionTarget] = useState<ChatSession | null>(null)
  const [renameSessionDraft, setRenameSessionDraft] = useState('')

  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (activeProjectId) {
      fetchSessionsForProject(activeProjectId)
      setExpandedIds((prev) => (prev[activeProjectId] ? prev : { ...prev, [activeProjectId]: true }))
    }
  }, [activeProjectId, fetchSessionsForProject])

  const handleStartSearch = () => {
    setSearchOpen(true)
  }

  const handleClearSearch = () => {
    setSearchQuery('')
    setSearchOpen(false)
  }

  const activeSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (s.isArchived) return false
      if (sessionFilter === 'pinned' && !s.isPinned) return false
      return true
    })
  }, [sessions, sessionFilter])

  const projectIdSet = useMemo(() => new Set(projects.map((p) => p.id)), [projects])

  const sortSessions = (list: ChatSession[]) =>
    [...list].sort((a, b) => {
      if (!!a.isPinned !== !!b.isPinned) return a.isPinned ? -1 : 1
      return b.updatedAt - a.updatedAt
    })

  const ungroupedSessions = useMemo(
    () => sortSessions(activeSessions.filter((s) => !s.projectId || !projectIdSet.has(s.projectId))),
    [activeSessions, projectIdSet]
  )

  const searchFilteredSessions = useMemo(
    () =>
      sortSessions(activeSessions).filter((s) =>
        s.title.toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [activeSessions, searchQuery]
  )

  const handleSelectSession = (sessionId: string, projectId?: string | null) => {
    if (projectId && projectId !== activeProjectId) {
      setActiveProject(projectId)
    }
    selectSession(sessionId)
    navigateToChat()
    setSearchOpen(false)
    setSearchQuery('')
  }

  const handleNewSession = (projectId: string | null) => {
    if (projectId) {
      setActiveProject(projectId)
      setExpandedIds((prev) => ({ ...prev, [projectId]: true }))
    } else {
      setExpandedIds((prev) => ({ ...prev, [UNGROUPED_ID]: true }))
    }
    newSession(projectId)
    navigateToChat()
  }

  const toggleWorkspace = (id: string, isVirtual: boolean) => {
    setExpandedIds((prev) => {
      const nextOpen = !prev[id]
      if (nextOpen && !isVirtual) {
        setActiveProject(id)
        fetchSessionsForProject(id)
      }
      return { ...prev, [id]: nextOpen }
    })
  }

  useEffect(() => {
    if (!searchOpen) return
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [searchOpen])

  const searchDialog = (
    <Modal
      open={searchOpen}
      onClose={handleClearSearch}
      closeLabel="Đóng tìm kiếm"
      title="Tìm kiếm hội thoại"
      className={css.searchDialog}
      headless
    >
      <div className={css.searchDialogInner}>
        <div className={css.searchModalInputWrap}>
          <IconSearchOutline16 size={18} />
          <input
            ref={searchInputRef}
            type="text"
            className={css.searchModalInput}
            placeholder="Tìm kiếm hội thoại..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button
            type="button"
            className={css.searchClose}
            onClick={handleClearSearch}
            aria-label="Đóng tìm kiếm"
          >
            <IconCloseOutline16 size={16} />
          </button>
        </div>
        <div className={css.searchResults}>
          <div className={css.recentHeading}>
            {searchQuery.trim() ? `Kết quả (${searchFilteredSessions.length})` : 'Gần đây'}
          </div>
          {(searchQuery.trim() ? searchFilteredSessions : sortSessions(activeSessions).slice(0, 8)).map((session) => (
            <button
              type="button"
              key={session.id}
              className={clsx(css.searchResult, session.id === activeSessionId && css.searchResultActive)}
              onClick={() => handleSelectSession(session.id, session.projectId)}
            >
              <span className={css.resultIcon}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M2 3.25A1.25 1.25 0 0 1 3.25 2h9.5A1.25 1.25 0 0 1 14 3.25v6.5A1.25 1.25 0 0 1 12.75 11H6l-3.5 2.5v-10.25Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={css.resultTitle}>{session.title}</span>
              <span className={css.resultTime}>{formatCompactTime(session.updatedAt)}</span>
            </button>
          ))}
          {searchQuery.trim() && searchFilteredSessions.length === 0 && (
            <div className={css.noSearchResults}>Không tìm thấy cuộc trò chuyện phù hợp.</div>
          )}
          {!searchQuery.trim() && activeSessions.length === 0 && (
            <div className={css.noSearchResults}>Chưa có cuộc trò chuyện gần đây.</div>
          )}
        </div>
      </div>
    </Modal>
  )

  if (!wide) {
    return (
      <div className={clsx(css.root, css.rail)}>
        <div className={css.sectionHeader}>
          <div className={css.headerActions}>
            <Tooltip label="Tìm kiếm hội thoại" delayMs={500}>
              <button
                type="button"
                className={css.iconButton}
                onClick={handleStartSearch}
                aria-label="Tìm kiếm"
              >
                <IconSearchOutline16 size={18} />
              </button>
            </Tooltip>
          </div>
        </div>
        {searchDialog}
      </div>
    )
  }

  const renderGroup = (
    id: string,
    name: string,
    groupSessions: ChatSession[],
    isVirtual: boolean,
    onDelete?: () => void
  ) => {
    const isOpen = !!expandedIds[id]
    const showAll = !!showAllMap[id]
    const visibleSessions = showAll ? groupSessions : groupSessions.slice(0, INITIAL_VISIBLE_SESSIONS)
    const remainingCount = groupSessions.length - visibleSessions.length

    return (
      <div key={id} className={css.groupSection} role="group" aria-label={name}>
        <ProjectRow
          workspace={{ id, name }}
          open={isOpen}
          active={!isVirtual && activeProjectId === id}
          isVirtual={isVirtual}
          onToggle={() => toggleWorkspace(id, isVirtual)}
          onNewSession={() => handleNewSession(isVirtual ? null : id)}
          onDelete={onDelete}
        />

        {isOpen && (
          <div className={css.groupChildren}>
            {visibleSessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                selected={session.id === activeSessionId}
                isRunning={isStreaming && session.id === activeSessionId}
                isEditing={editingSessionId === session.id}
                onSelect={() => handleSelectSession(session.id, isVirtual ? null : id)}
                onRename={() => {
                  setRenameSessionTarget(session)
                  setRenameSessionDraft(session.title)
                }}
                onPin={() => togglePinSession(session.id)}
                onFork={() => forkSession(session.id)}
                onArchive={() => archiveSession(session.id)}
                onDelete={() => deleteSession(session.id)}
                onSaveRename={(title) => {
                  updateSessionTitle(session.id, title)
                  setEditingSessionId(null)
                }}
                onCancelRename={() => setEditingSessionId(null)}
              />
            ))}

            {remainingCount > 0 && (
              <button
                type="button"
                className={css.sessionOverflowButton}
                onClick={() => setShowAllMap((prev) => ({ ...prev, [id]: true }))}
              >
                Show {remainingCount} more sessions
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={css.root}>
      {/* 1. Workspaces Header */}
      <div className={css.sectionHeader}>
        <span className={css.sectionLabel}>Không gian</span>

        <div className={css.headerActions}>
          <Tooltip label="Tìm kiếm hội thoại" delayMs={500}>
            <button
              type="button"
              className={css.iconButton}
              onClick={handleStartSearch}
              aria-label="Tìm kiếm hội thoại"
            >
              <IconSearchOutline16 size={15} />
            </button>
          </Tooltip>

          <Menu
            open={filterOpen}
            portal={true}
            side="bottom"
            align="end"
            anchor={
              <Tooltip label="Lọc hội thoại" delayMs={500}>
                <button
                  type="button"
                  className={clsx(css.iconButton, sessionFilter !== 'all' && css.iconButtonActive)}
                  onClick={() => setFilterOpen((v) => !v)}
                  aria-label="Lọc hội thoại"
                >
                  <IconPersonalizationOutline16 size={15} />
                </button>
              </Tooltip>
            }
            onClose={() => setFilterOpen(false)}
            onSelect={(id) => {
              setFilterOpen(false)
              setSessionFilter(id as SessionFilter)
            }}
            items={[
              { id: 'all', label: sessionFilter === 'all' ? '✓ Tất cả hội thoại' : 'Tất cả hội thoại' },
              { id: 'pinned', label: sessionFilter === 'pinned' ? '✓ Chỉ đã ghim' : 'Chỉ đã ghim' },
            ]}
          />

          <Tooltip label="Tạo Workspace mới" delayMs={500}>
            <button
              type="button"
              className={css.iconButton}
              onClick={() => setCreateProjectOpen(true)}
              aria-label="Tạo Workspace mới"
            >
              <IconProjectAddOutline16 size={15} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* 2. Scrolling Tree Area */}
      <div className={css.treeBody}>
        <div className={css.list} role="tree">
          {projects.map((project) => {
            const projectSessions = sortSessions(
              activeSessions.filter((s) => s.projectId === project.id)
            )
            return renderGroup(project.id, project.name, projectSessions, false, () =>
              deleteProject(project.id)
            )
          })}

          {renderGroup(UNGROUPED_ID, 'Chưa phân nhóm', ungroupedSessions, true)}
        </div>

        {/* Bottom Fade Gradient */}
        <div className={css.fade} />
      </div>

      {searchDialog}

      <CreateProjectModal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        onCreated={(projectId) => {
          setActiveProject(projectId)
          setExpandedIds((prev) => ({ ...prev, [projectId]: true }))
        }}
      />

      {/* Rename Session Modal */}
      <Modal
        open={renameSessionTarget !== null}
        onClose={() => setRenameSessionTarget(null)}
        closeLabel="Đóng"
        title="Đổi tên phiên trò chuyện"
        footer={(
          <>
            <Button variant="outline" onClick={() => setRenameSessionTarget(null)}>Hủy</Button>
            <Button
              variant="primary"
              disabled={!renameSessionDraft.trim()}
              onClick={() => {
                if (renameSessionTarget && renameSessionDraft.trim()) {
                  updateSessionTitle(renameSessionTarget.id, renameSessionDraft.trim())
                  setRenameSessionTarget(null)
                }
              }}
            >
              Lưu thay đổi
            </Button>
          </>
        )}
      >
        <input
          className={css.renameInput}
          value={renameSessionDraft}
          autoFocus
          onFocus={(e) => e.target.select()}
          onChange={(e) => setRenameSessionDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && renameSessionDraft.trim() && renameSessionTarget) {
              e.preventDefault()
              updateSessionTitle(renameSessionTarget.id, renameSessionDraft.trim())
              setRenameSessionTarget(null)
            }
          }}
        />
      </Modal>
    </div>
  )
}
