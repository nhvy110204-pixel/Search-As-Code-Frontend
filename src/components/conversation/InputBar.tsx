import { useState, useRef, useEffect, type KeyboardEvent, type ChangeEvent } from 'react'
import type { AttachmentFile } from '@/types/chat'
import { AttachmentRail } from '@/components/attachment/AttachmentRail'
import { DropOverlay } from '@/components/attachment/DropOverlay'
import { ModelSelect, EFFORT_LEVELS, displayModelForKey, effortOptionsForModel } from '@/components/model-selection/ModelSelect'
import { PopupSelectView, type CommandItem } from '@/components/commands/PopupSelectView'
import {
  Tooltip, SelectDropdown,
  IconSendOutline16, IconStopFill16, IconPlusOutline16, IconSparkle16,
  IconListPenOutline16, IconSearchOutline16, IconInspectOutline12,
  IconBrowseOutline16, IconCodeOutline16, IconCloseOutline16,
} from '@/components/ui'
import { useChatStore } from '@/store/useChatStore'
import { useAuthStore } from '@/store/useAuthStore'
import { useLlmKeysStore } from '@/store/useLlmKeysStore'
import { useLlmCatalogStore } from '@/store/useLlmCatalogStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import css from './InputBar.module.css'

const SLASH_COMMANDS: CommandItem[] = [
  { id: 'goal', label: '/goal', detail: 'Chạy tác vụ tự động dài hạn tới khi hoàn thành mục tiêu', icon: <IconSparkle16 size={14} /> },
  { id: 'plan', label: '/plan', detail: 'Lập kế hoạch hành động chi tiết trước khi thực hiện', icon: <IconListPenOutline16 size={14} /> },
  { id: 'browser', label: '/browser', detail: 'Duyệt web và trích xuất dữ liệu trang web', icon: <IconSearchOutline16 size={14} /> },
  { id: 'debug', label: '/debug', detail: 'Chẩn đoán lỗi và gỡ lỗi mã nguồn', icon: <IconInspectOutline12 size={14} /> },
  { id: 'explain', label: '/explain', detail: 'Giải thích chi tiết kiến trúc hoặc chức năng', icon: <IconBrowseOutline16 size={14} /> },
  { id: 'terminal', label: '/terminal', detail: 'Đề xuất lệnh bash / powershell an toàn', icon: <IconCodeOutline16 size={14} /> },
  { id: 'cite', label: '/cite', detail: 'Bật trích dẫn + kiểm chứng từng câu (cho tới khi tắt; gõ /cite đầu tin nhắn để bật riêng lượt đó)', icon: <IconInspectOutline12 size={14} /> },
]

export interface InputBarProps {
  hero?: boolean
  isStreaming: boolean
  onSendMessage: (content: string, attachments?: AttachmentFile[]) => void
  onStopStreaming: () => void
}

export function InputBar({
  hero = false,
  isStreaming,
  onSendMessage,
  onStopStreaming,
}: InputBarProps) {
  const { availableModels, selectedModelId, selectedEffort, setSelectedModel, isPlanMode, togglePlanMode, citationVerified, setCitationVerified, limitNotice, dismissLimitNotice } = useChatStore()
  const { isAuthenticated, openLoginModal } = useAuthStore()
  const { keys, fetchKeys } = useLlmKeysStore()
  const catalogProviders = useLlmCatalogStore((state) => state.providers)
  const openSettings = useSettingsStore((state) => state.openSettings)

  const currentModel = availableModels.find((m) => m.id === selectedModelId) || availableModels[0]

  const activeSession = useChatStore((state) => {
    return state.sessions.find((s) => s.id === state.activeSessionId)
  })

  // Reasoning effort is per model, not per provider: the catalog declares
  // levels for some models of a provider (gpt-5) and none for others
  // (gpt-4o-mini). The pill appears only when the selected key's model
  // declares levels; the platform tier has no effort selector.
  const selectedKey = (keys || []).find((k) => k.id === (activeSession?.llmKeyId ?? null)) || null
  const selectedKeyModel = selectedKey ? displayModelForKey(selectedKey, catalogProviders) : null
  const catalogEffortOptions = selectedKey && selectedKeyModel
    ? effortOptionsForModel(catalogProviders, selectedKey.provider, selectedKeyModel)
    : []
  const effortOptions = catalogEffortOptions.length > 1
    ? catalogEffortOptions
    : !selectedKey && currentModel?.id !== 'platform-default' && currentModel?.reasoningEnabled === true
      ? EFFORT_LEVELS
      : []
  const effectiveEffort = effortOptions.some((o) => o.id === selectedEffort)
    ? selectedEffort
    : (effortOptions.find((o) => o.id === 'high')?.id
      ?? effortOptions.find((o) => o.id === 'adaptive')?.id
      ?? effortOptions[effortOptions.length - 1]?.id
      ?? '')

  // Chat is grounded in project documents: sending needs a project that
  // has at least one document (attached files count as supplied context).
  const projects = useProjectStore((state) => state.projects)
  const activeProjectId = useProjectStore((state) => state.activeProjectId)
  const navigateToProjects = useViewStore((state) => state.navigateToProjects)
  const effectiveProjectId = activeSession?.projectId || activeProjectId || null
  const effectiveProject = effectiveProjectId ? projects.find((p) => p.id === effectiveProjectId) : undefined
  const chatBlockReason: 'no-project' | 'no-documents' | null = !effectiveProjectId || (projects.length > 0 && !effectiveProject)
    ? 'no-project'
    : effectiveProject && effectiveProject.document_count === 0
      ? 'no-documents'
      : null

  const setSessionLlmKey = useChatStore((state) => state.setSessionLlmKey)

  useEffect(() => {
    if (!isAuthenticated) return
    if (keys.length === 0) void fetchKeys()
  }, [isAuthenticated, keys.length, fetchKeys])

  const [text, setText] = useState('')
  const [attachments, setAttachments] = useState<AttachmentFile[]>([])
  const isChatBlocked = chatBlockReason !== null && attachments.length === 0
  const [isDragging, setIsDragging] = useState(false)
  const [showCommands, setShowCommands] = useState(false)
  const [commandQuery, setCommandQuery] = useState('')

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Auto resize
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const targetHeight = Math.max(hero ? 48 : 34, Math.min(el.scrollHeight, 220))
    el.style.height = `${targetHeight}px`
  }, [text, hero])

  const requireAuth = (): boolean => {
    if (!isAuthenticated) {
      openLoginModal('login')
      return false
    }
    return true
  }

  // Handle slash commands detection
  const handleTextChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    if (!requireAuth()) return
    const val = e.target.value
    setText(val)

    // The popup only applies while the text is a single slash token;
    // once a space follows (e.g. typed `/cite câu hỏi...`) it closes so
    // Enter sends the message instead of being swallowed by the popup.
    if (val.startsWith('/') && !/\s/.test(val)) {
      setShowCommands(true)
      setCommandQuery(val.slice(1))
    } else {
      setShowCommands(false)
    }
  }

  const handleSelectCommand = (cmd: CommandItem) => {
    if (!requireAuth()) return
    if (cmd.id === 'cite') {
      // Unlike the decorative commands, /cite is a session toggle: turn
      // citation verification on and clear the input (no `/cite ` text
      // left behind); the chip next to Plan mode shows it is active.
      setCitationVerified(true)
      setText('')
      setShowCommands(false)
      textareaRef.current?.focus()
      return
    }
    setText(`${cmd.label} `)
    setShowCommands(false)
    textareaRef.current?.focus()
  }

  const handleSend = () => {
    if (!requireAuth()) return
    if ((!text.trim() && attachments.length === 0) || isStreaming) return
    if (isChatBlocked) return
    onSendMessage(text, attachments.length > 0 ? attachments : undefined)
    setText('')
    setAttachments([])
    setShowCommands(false)
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !showCommands) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const newAtts: AttachmentFile[] = Array.from(files).map((f) => ({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: f.name,
      size: f.size,
      type: f.type,
      url: URL.createObjectURL(f),
    }))
    setAttachments((prev) => [...prev, ...newAtts])
    e.target.value = ''
  }

  return (
    <div
      className={hero ? `${css.root} ${css.hero}` : css.root}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={(e) => { e.preventDefault(); setIsDragging(false) }}
      onDrop={(e) => {
        e.preventDefault()
        setIsDragging(false)
        if (e.dataTransfer.files?.length) {
          const newAtts = Array.from(e.dataTransfer.files).map((f) => ({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: f.name,
            size: f.size,
            type: f.type,
            url: URL.createObjectURL(f),
          }))
          setAttachments((prev) => [...prev, ...newAtts])
        }
      }}
    >
      <DropOverlay active={isDragging} />

      {isChatBlocked && (
        <div className={`${css.notice} ${css.limitNotice}`} role="alert">
          <span className={css.limitNoticeText}>
            {chatBlockReason === 'no-project'
              ? 'Chọn hoặc tạo dự án để bắt đầu trò chuyện trên tài liệu của dự án.'
              : 'Dự án chưa có tài liệu nào. Thêm tài liệu vào dự án để bắt đầu chat.'}
          </span>
          <button
            type="button"
            className={css.limitNoticeAction}
            onClick={() => navigateToProjects()}
          >
            {chatBlockReason === 'no-project' ? 'Chọn dự án' : 'Thêm tài liệu'}
          </button>
        </div>
      )}

      {limitNotice && (
        <div className={`${css.notice} ${css.noticeError} ${css.limitNotice}`} role="alert">
          <span className={css.limitNoticeText}>
            {limitNotice.message.replace(/\*\*/g, '')}
          </span>
          {(limitNotice.code === 'daily_quota_exceeded' || limitNotice.code === 'budget_exceeded') && (
            <button
              type="button"
              className={css.limitNoticeAction}
              onClick={() => {
                dismissLimitNotice()
                openSettings('api-keys')
              }}
            >
              Thêm API key
            </button>
          )}
          <Tooltip label="Đóng thông báo" delayMs={300}>
            <button
              type="button"
              className={css.limitNoticeDismiss}
              onClick={dismissLimitNotice}
              aria-label="Đóng thông báo"
            >
              <IconCloseOutline16 size={14} />
            </button>
          </Tooltip>
        </div>
      )}

      <div className={css.card}>
        {/* Floating Overlay Anchor for Popups */}
        <div className={css.overlayAnchor}>
          <PopupSelectView
            open={showCommands}
            query={commandQuery}
            commands={SLASH_COMMANDS}
            onSelect={handleSelectCommand}
            onClose={() => setShowCommands(false)}
          />
        </div>

        {attachments.length > 0 && (
          <div className={css.attachments}>
            <AttachmentRail
              items={attachments}
              onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
            />
          </div>
        )}

        <div className={css.scroll}>
          <div className={css.grow}>
            <textarea
              ref={textareaRef}
              className={css.input}
              rows={hero ? 2 : 1}
              placeholder={
                !isAuthenticated
                  ? 'Nhấp vào đây hoặc đăng nhập để bắt đầu trò chuyện...'
                  : isPlanMode
                  ? 'Nhập mục tiêu để lập kế hoạch hoặc gõ / để mở lệnh...'
                  : 'Gửi tin nhắn hoặc gõ / để xem lệnh nhanh...'
              }
              value={text}
              onFocus={() => {
                if (!isAuthenticated) {
                  openLoginModal('login')
                  textareaRef.current?.blur()
                }
              }}
              onClick={() => {
                if (!isAuthenticated) {
                  openLoginModal('login')
                  textareaRef.current?.blur()
                }
              }}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
            />
          </div>
        </div>

        {/* Toolbar Row */}
        <div className={css.row}>
          <div className={css.tools}>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <Tooltip label="Đính kèm tệp / hình ảnh" delayMs={300}>
              <button
                type="button"
                className={css.add}
                onClick={() => {
                  if (!requireAuth()) return
                  fileInputRef.current?.click()
                }}
                aria-label="Đính kèm"
              >
                <IconPlusOutline16 size={16} />
              </button>
            </Tooltip>

            {/* Hero (new chat) already carries the mode/preset selector in
                the workspace row above, so the pill would be a duplicate. */}
            {!hero && (
              <div className={css.modes}>
                <SelectDropdown
                  variant="pill"
                  placement="top"
                  value={isPlanMode ? 'plan' : 'chat'}
                  options={[
                    {
                      value: 'chat',
                      label: 'Normal',
                      description: 'Direct conversation & immediate response',
                    },
                    {
                      value: 'plan',
                      label: 'Plan Mode',
                      description: 'Auto create and review action plan before execution',
                    },
                  ]}
                  onChange={(val) => {
                    if ((val === 'plan') !== isPlanMode) togglePlanMode()
                  }}
                />
              </div>
            )}

            {citationVerified && (
              <span className={css.citeChip}>
                <IconInspectOutline12 size={12} />
                <span>Trích dẫn: Bật</span>
                <Tooltip label="Tắt kiểm chứng trích dẫn" delayMs={300}>
                  <button
                    type="button"
                    className={css.citeChipClose}
                    onClick={() => setCitationVerified(false)}
                    aria-label="Tắt kiểm chứng trích dẫn"
                  >
                    <IconCloseOutline16 size={12} />
                  </button>
                </Tooltip>
              </span>
            )}
          </div>

          <div className={css.trailing}>
            <ModelSelect
              models={availableModels}
              selectedModelId={selectedModelId}
              selectedEffort={selectedEffort}
              llmKeys={keys}
              selectedLlmKeyId={activeSession?.llmKeyId ?? null}
              onSelectLlmKey={(keyId) => {
                if (!activeSession) return
                void setSessionLlmKey(activeSession.id, keyId)
              }}
              onSelect={setSelectedModel}
            />

            {effortOptions.length > 0 && (
              <SelectDropdown
                className={css.effortPill}
                variant="pill"
                placement="top-end"
                title={effortOptions.find((o) => o.id === effectiveEffort)?.description}
                value={effectiveEffort}
                ariaLabel="Chọn mức độ suy luận"
                options={effortOptions.map((lvl) => ({
                  value: lvl.id,
                  label: lvl.name,
                  description: lvl.description,
                }))}
                onChange={(effortId) => setSelectedModel(selectedModelId, effortId)}
              />
            )}

            {isStreaming ? (
              <Tooltip label="Dừng phản hồi" delayMs={300}>
                <button
                  type="button"
                  className={css.primary}
                  onClick={onStopStreaming}
                  aria-label="Dừng"
                  style={{ background: 'var(--dsw-alias-button-info-fill)' }}
                >
                  <IconStopFill16 size={14} />
                </button>
              </Tooltip>
            ) : (
              <Tooltip label={isChatBlocked ? (chatBlockReason === 'no-project' ? 'Chọn dự án trước khi gửi' : 'Thêm tài liệu vào dự án trước khi gửi') : 'Gửi tin nhắn (Enter)'} delayMs={300}>
                <button
                  type="button"
                  className={css.primary}
                  disabled={(!text.trim() && attachments.length === 0) || isChatBlocked}
                  onClick={handleSend}
                  aria-label="Gửi tin nhắn"
                >
                  <IconSendOutline16 size={18} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
