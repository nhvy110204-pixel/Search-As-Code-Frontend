import { useState, useRef, useEffect } from 'react'
import clsx from 'clsx'
import {
  Button, IconCloseOutline16, IconSearchOutline16, Modal, Tooltip
} from '@/components/ui'
import { useChatStore } from '@/store/useChatStore'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import { SessionRow } from './Rows'
import type { ChatSession } from '@/types/chat'
import css from './WorkspaceBrowser.module.css'

function formatSessionTime(timestamp: number): string {
  const elapsed = Math.max(0, Date.now() - timestamp)
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Hôm qua'
  if (days < 7) return `${days} ngày`
  return new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short' }).format(timestamp)
}

export interface WorkspaceBrowserProps {
  wide?: boolean
  onOpenAddWorkspace?: () => void
}

export function WorkspaceBrowser({ wide = true }: WorkspaceBrowserProps) {
  const {
    sessions,
    activeSessionId,
    selectSession,
    newSession,
    deleteSession,
    forkSession,
    archiveSession,
    updateSessionTitle,
    fetchSessionsForProject,
  } = useChatStore()

  const { activeProjectId } = useProjectStore()
  const { navigateToChat } = useViewStore()

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)

  // Dialog targets
  const [renameSessionTarget, setRenameSessionTarget] = useState<ChatSession | null>(null)
  const [renameSessionDraft, setRenameSessionDraft] = useState('')

  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (activeProjectId) {
      fetchSessionsForProject(activeProjectId)
    }
  }, [activeProjectId, fetchSessionsForProject])

  const handleStartSearch = () => {
    setSearchOpen(true)
  }

  const handleClearSearch = () => {
    setSearchQuery('')
    setSearchOpen(false)
  }

  // Filter sessions: only show sessions of active project (or unassigned if no active project)
  const projectSessions = activeProjectId
    ? sessions.filter((s) => s.projectId === activeProjectId && !s.isArchived)
    : sessions.filter((s) => !s.isArchived)

  const filteredSessions = projectSessions.filter((s) =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleSelectSession = (sessionId: string) => {
    selectSession(sessionId)
    navigateToChat()
    setSearchOpen(false)
    setSearchQuery('')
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
        <input ref={searchInputRef} type="text" className={css.searchModalInput} placeholder="Tìm kiếm hội thoại..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        <button type="button" className={css.searchClose} onClick={handleClearSearch} aria-label="Đóng tìm kiếm"><IconCloseOutline16 size={16} /></button>
      </div>
      <div className={css.searchResults}>
        <div className={css.recentHeading}>{searchQuery.trim() ? `Kết quả (${filteredSessions.length})` : 'Gần đây'}</div>
        {searchQuery.trim() ? (
          filteredSessions.length ? filteredSessions.map((session) => (
            <button
              type="button"
              key={session.id}
              className={css.searchResult}
              onClick={() => handleSelectSession(session.id)}
            >
              <span className={css.resultIcon}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 3.25A1.25 1.25 0 0 1 3.25 2h9.5A1.25 1.25 0 0 1 14 3.25v6.5A1.25 1.25 0 0 1 12.75 11H6l-3.5 2.5v-10.25Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg></span>
              <span className={css.resultTitle}>{session.title}</span>
              <span className={css.resultTime}>{formatSessionTime(session.updatedAt)}</span>
            </button>
          )) : <div className={css.noSearchResults}>Không tìm thấy cuộc trò chuyện phù hợp.</div>
        ) : (
          projectSessions.slice(0, 8).map((session) => (
            <button
              type="button"
              key={session.id}
              className={clsx(css.searchResult, session.id === activeSessionId && css.searchResultActive)}
              onClick={() => handleSelectSession(session.id)}
            >
              <span className={css.resultIcon}><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 3.25A1.25 1.25 0 0 1 3.25 2h9.5A1.25 1.25 0 0 1 14 3.25v6.5A1.25 1.25 0 0 1 12.75 11H6l-3.5 2.5v-10.25Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg></span>
              <span className={css.resultTitle}>{session.title}</span>
              <span className={css.resultTime}>{formatSessionTime(session.updatedAt)}</span>
            </button>
          ))
        )}
        {!searchQuery.trim() && projectSessions.length === 0 && (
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

  return (
    <div className={css.root}>
      {/* 1. Section Header: Title "Gần đây" + Expandable Search */}
      <div className={css.sectionHeader}>
        <span className={css.sectionLabel}>Gần đây</span>
        <Tooltip label="Tìm kiếm hội thoại" delayMs={500}>
          <button type="button" className={css.searchButton} onClick={handleStartSearch} aria-label="Tìm kiếm hội thoại">
            <IconSearchOutline16 size={16} />
          </button>
        </Tooltip>
      </div>

      {/* 2. Scrolling Tree / List Area */}
      <div className={css.treeBody}>
        <div className={css.list}>
          {searchQuery.trim() ? (
            <div className={css.flatList}>
              <div className={css.searchStatus}>
                Kết quả ({filteredSessions.length})
              </div>
              {filteredSessions.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  selected={session.id === activeSessionId}
                  isEditing={editingSessionId === session.id}
                  onSelect={() => handleSelectSession(session.id)}
                  onRename={() => {
                    setRenameSessionTarget(session)
                    setRenameSessionDraft(session.title)
                  }}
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
            </div>
          ) : (
            <div className={css.flatList}>
              {filteredSessions.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  selected={session.id === activeSessionId}
                  isEditing={editingSessionId === session.id}
                  onSelect={() => handleSelectSession(session.id)}
                  onRename={() => {
                    setRenameSessionTarget(session)
                    setRenameSessionDraft(session.title)
                  }}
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

              {filteredSessions.length === 0 && (
                <div className={css.empty}>
                  <p style={{ margin: '8px 0 12px', fontSize: 13, color: 'var(--dsw-alias-label-tertiary)' }}>
                    Chưa có cuộc trò chuyện nào trong dự án này
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Fade Gradient */}
        <div className={css.fade} />
      </div>

      {searchDialog}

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
