import { useState, useRef } from 'react'
import clsx from 'clsx'
import {
  IconArchiveOutline20, IconBranchOutline16, IconEditOutline16,
  IconEllipsisOutline16, IconFolderClose16, IconFolderOpen16, IconForkCircle14,
  IconLoadingOutline16, IconPinFill12, IconPlusOutline16, IconTrashOutline16,
  IconTriangleRightFill14, Menu, Tooltip,
} from '@/components/ui'
import type { ChatSession } from '@/types/chat'
import css from './Rows.module.css'

export function formatCompactTime(timestamp: number): string {
  const elapsed = Math.max(0, Date.now() - timestamp)
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return '1min'
  if (minutes < 60) return `${minutes}min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d`
  const months = Math.floor(days / 30)
  return `${months}mo`
}

export interface ProjectRowItem {
  id: string
  name: string
  description?: string | null
}

export interface ProjectRowProps {
  workspace: ProjectRowItem
  open: boolean
  active: boolean
  isVirtual?: boolean
  onToggle: () => void
  onNewSession: () => void
  onDelete?: () => void
}

export function ProjectRow({
  workspace,
  open,
  active,
  isVirtual = false,
  onToggle,
  onNewSession,
  onDelete,
}: ProjectRowProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement>(null)

  const handleSelect = (id: string) => {
    setMenuOpen(false)
    if (id === 'new') onNewSession()
    if (id === 'delete' && onDelete) onDelete()
  }

  const menuItems = [
    {
      id: 'new',
      label: 'New Session',
      icon: <IconPlusOutline16 size={14} />,
    },
    ...(onDelete && !isVirtual
      ? [{
          id: 'delete',
          label: 'Xóa workspace',
          icon: <IconTrashOutline16 size={14} style={{ color: 'var(--dsw-alias-state-error-primary)' }} />,
          danger: true,
        }]
      : []),
  ]

  return (
    <div
      className={clsx(css.projectRow, menuOpen && css.menuOpen)}
      onClick={onToggle}
      role="treeitem"
      aria-expanded={open}
    >
      <span className={clsx(css.slot, css.chevron)}>
        <IconTriangleRightFill14
          className={clsx(css.arrow, open && css.arrowOpen)}
          size={10}
        />
      </span>

      <span className={clsx(css.slot, css.folder, (open || active) && css.folderActive)}>
        {open ? <IconFolderOpen16 size={16} /> : <IconFolderClose16 size={16} />}
      </span>

      <div className={css.projectText}>
        <span className={css.title}>
          {workspace.name}
        </span>
      </div>

      <div className={css.rowActions} onClick={(e) => e.stopPropagation()}>
        <Tooltip label="New Session" delayMs={300}>
          <button
            type="button"
            className={css.iconButton}
            onClick={onNewSession}
            aria-label="New Session"
          >
            <IconPlusOutline16 size={15} />
          </button>
        </Tooltip>

        <Menu
          open={menuOpen}
          portal={true}
          side="right"
          align="start"
          anchor={
            <Tooltip label="Tùy chọn" delayMs={300}>
              <button
                ref={menuAnchor}
                type="button"
                className={css.iconButton}
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Tùy chọn workspace"
              >
                <IconEllipsisOutline16 size={15} />
              </button>
            </Tooltip>
          }
          onClose={() => setMenuOpen(false)}
          onSelect={handleSelect}
          items={menuItems}
        />
      </div>
    </div>
  )
}

export interface SessionRowProps {
  session: ChatSession
  selected: boolean
  isRunning?: boolean
  isEditing?: boolean
  onSelect: () => void
  onRename: () => void
  onPin?: () => void
  onFork: () => void
  onArchive: () => void
  onDelete: () => void
  onSaveRename?: (title: string) => void
  onCancelRename?: () => void
}

export function SessionRow({
  session,
  selected,
  isRunning = false,
  isEditing = false,
  onSelect,
  onRename,
  onPin,
  onFork,
  onArchive,
  onDelete,
  onSaveRename,
  onCancelRename,
}: SessionRowProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement>(null)
  const [draftTitle, setDraftTitle] = useState(session.title)

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') onSaveRename?.(draftTitle)
    if (e.key === 'Escape') onCancelRename?.()
  }

  const handleSelect = (id: string) => {
    setMenuOpen(false)
    if (id === 'rename') onRename()
    else if (id === 'pin') onPin?.()
    else if (id === 'fork') onFork()
    else if (id === 'archive') onArchive()
    else if (id === 'delete') onDelete()
  }

  return (
    <div
      className={clsx(css.sessionRow, selected && css.selected, menuOpen && css.menuOpen)}
      onClick={onSelect}
      role="treeitem"
    >
      <span className={css.statusSlot}>
        {isRunning ? (
          <IconLoadingOutline16 size={14} className={css.runningIcon} />
        ) : session.forkedFromId ? (
          <IconForkCircle14 size={14} className={css.forkIcon} />
        ) : null}
      </span>

      {isEditing ? (
        <input
          type="text"
          autoFocus
          className={css.renameInput}
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          onBlur={() => onSaveRename?.(draftTitle)}
          onKeyDown={handleKeyDown}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span className={css.title}>{session.title}</span>
      )}

      {!isEditing && (
        <span className={css.trailingMeta}>
          <span className={css.time}>{formatCompactTime(session.updatedAt)}</span>
          {session.isPinned && <IconPinFill12 size={11} className={css.pinIcon} />}
        </span>
      )}

      <div className={css.rowActions} onClick={(e) => e.stopPropagation()}>
        <Menu
          open={menuOpen}
          portal={true}
          side="right"
          align="start"
          anchor={
            <Tooltip label="Tùy chọn cuộc trò chuyện" delayMs={300}>
              <button
                ref={menuAnchor}
                type="button"
                className={css.iconButton}
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Tùy chọn cuộc trò chuyện"
              >
                <IconEllipsisOutline16 size={16} />
              </button>
            </Tooltip>
          }
          onClose={() => setMenuOpen(false)}
          onSelect={handleSelect}
          items={[
            {
              id: 'rename',
              label: 'Đổi tên',
              icon: <IconEditOutline16 size={14} />,
            },
            ...(onPin
              ? [{
                  id: 'pin',
                  label: session.isPinned ? 'Bỏ ghim' : 'Ghim hội thoại',
                  icon: <IconPinFill12 size={14} />,
                }]
              : []),
            {
              id: 'fork',
              label: 'Tạo nhánh (Fork)',
              icon: <IconBranchOutline16 size={14} />,
            },
            {
              id: 'archive',
              label: session.isArchived ? 'Bỏ lưu trữ' : 'Lưu trữ',
              icon: <IconArchiveOutline20 size={14} />,
            },
            {
              id: 'delete',
              label: 'Xóa hội thoại',
              icon: <IconTrashOutline16 size={14} style={{ color: 'var(--dsw-alias-state-error-primary)' }} />,
              danger: true,
            },
          ]}
        />
      </div>
    </div>
  )
}
