import { useState, useRef, useEffect, useMemo, type KeyboardEvent, type ChangeEvent, type ReactNode } from 'react'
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
  IconBranchOutline16, IconChecklistOutline14,
  IconGlobeOutline14, IconSettingsOutline16,
} from '@/components/ui'
import { fetchChatCommands, type ChatCommand, type ChatCommandsResponse } from '@/services/api'
import { buildModeDropdownOptions } from './modeDropdown'
import { useChatStore } from '@/store/useChatStore'
import { useAuthStore } from '@/store/useAuthStore'
import { useLlmKeysStore } from '@/store/useLlmKeysStore'
import { useLlmCatalogStore } from '@/store/useLlmCatalogStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useProjectStore } from '@/store/useProjectStore'
import { useViewStore } from '@/store/useViewStore'
import css from './InputBar.module.css'

// Slice G: client icons keyed by command id (backend registry carries no
// icons). Unknown ids fall back to the sparkle icon used by /goal.
const COMMAND_ICONS: Record<string, ReactNode> = {
  goal: <IconSparkle16 size={14} />,
  plan: <IconListPenOutline16 size={14} />,
  browser: <IconGlobeOutline14 size={14} />,
  debug: <IconSettingsOutline16 size={14} />,
  explain: <IconBrowseOutline16 size={14} />,
  compare: <IconBranchOutline16 size={14} />,
  find: <IconSearchOutline16 size={14} />,
  table: <IconChecklistOutline14 size={14} />,
  terminal: <IconCodeOutline16 size={14} />,
  cite: <IconInspectOutline12 size={14} />,
}
const DEFAULT_COMMAND_ICON: ReactNode = COMMAND_ICONS.goal

const BETA_COMMAND_HINT = 'Beta — chưa có lệnh này'
const DISABLED_IN_SETTINGS_HINT = 'Đã tắt trong Cài đặt'

// Static fallback used before/unless GET /chat/commands succeeds. Available:
// cite/explain/compare/find/table. Beta rows stay visible but locked.
const FALLBACK_SLASH_COMMANDS: CommandItem[] = [
  { id: 'goal', label: '/goal', detail: 'Chạy tác vụ tự động dài hạn tới khi hoàn thành mục tiêu', icon: COMMAND_ICONS.goal, available: false, disabledHint: BETA_COMMAND_HINT },
  { id: 'plan', label: '/plan', detail: 'Lập kế hoạch hành động chi tiết trước khi thực hiện', icon: COMMAND_ICONS.plan, available: false, disabledHint: BETA_COMMAND_HINT },
  { id: 'browser', label: '/browser', detail: 'Duyệt web và trích xuất dữ liệu trang web', icon: COMMAND_ICONS.browser, available: false, disabledHint: BETA_COMMAND_HINT },
  { id: 'debug', label: '/debug', detail: 'Chẩn đoán lỗi và gỡ lỗi mã nguồn', icon: COMMAND_ICONS.debug, available: false, disabledHint: BETA_COMMAND_HINT },
  { id: 'explain', label: '/explain', detail: 'Giải thích chi tiết kiến trúc hoặc chức năng', icon: COMMAND_ICONS.explain },
  { id: 'compare', label: '/compare', detail: 'Đối chiếu hai hoặc nhiều đối tượng theo cùng tiêu chí', icon: COMMAND_ICONS.compare },
  { id: 'find', label: '/find', detail: 'Tìm thông tin trong tài liệu dự án', icon: COMMAND_ICONS.find },
  { id: 'table', label: '/table', detail: 'Trình bày kết quả dạng bảng', icon: COMMAND_ICONS.table },
  { id: 'terminal', label: '/terminal', detail: 'Đề xuất lệnh bash / powershell an toàn', icon: COMMAND_ICONS.terminal, available: false, disabledHint: BETA_COMMAND_HINT },
  { id: 'cite', label: '/cite', detail: 'Trích dẫn và kiểm chứng từng câu)', icon: COMMAND_ICONS.cite },
]

const FALLBACK_BY_ID = new Map(FALLBACK_SLASH_COMMANDS.map((c) => [c.id, c]))

/**
 * Backend registry is the source of truth: available commands first, then
 * unavailable ones. Client icons/details fill the gaps, and any known id
 * the payload omits (notably /cite, whose toggle lives here) is appended
 * from the static list so no known row silently disappears.
 */
function mergeBackendCommands(data: ChatCommandsResponse): CommandItem[] {
  const seen = new Set<string>()
  const merged: CommandItem[] = []
  const push = (c: ChatCommand, available: boolean) => {
    if (!c?.id || seen.has(c.id)) return
    seen.add(c.id)
    const fallback = FALLBACK_BY_ID.get(c.id)
    const rawLabel = c.label?.trim()
    merged.push({
      id: c.id,
      // Selecting a command inserts `${label} ` into the composer, so the
      // label must carry the slash prefix the store strips on send.
      label: rawLabel?.startsWith('/') ? rawLabel : `/${c.id}`,
      detail: c.detail ?? fallback?.detail,
      icon: COMMAND_ICONS[c.id] ?? DEFAULT_COMMAND_ICON,
      available,
      ...(available ? {} : { disabledHint: fallback?.disabledHint }),
    })
  }
  for (const c of data.commands ?? []) push(c, c.available !== false)
  for (const c of data.unavailable ?? []) push(c, false)
  for (const c of FALLBACK_SLASH_COMMANDS) {
    if (!seen.has(c.id)) merged.push(c)
  }
  return merged
}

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
  const { availableModels, selectedModelId, selectedEffort, setSelectedModel, citationVerified, setCitationVerified, limitNotice, dismissLimitNotice, disabledCommandIds, loadUserPreferences, userPreferences } = useChatStore()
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

  // Slice G: fetch the backend command registry once on mount; on any
  // failure the static fallback list above stays in place.
  const [slashCommands, setSlashCommands] = useState<CommandItem[]>(FALLBACK_SLASH_COMMANDS)
  useEffect(() => {
    let cancelled = false
    fetchChatCommands()
      .then((data) => {
        if (cancelled) return
        const merged = mergeBackendCommands(data)
        if (merged.length > 0) setSlashCommands(merged)
      })
      .catch(() => {
        // Keep FALLBACK_SLASH_COMMANDS.
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Slice H: load user preferences once authenticated. The store applies
  // `citation_mode_default` to the session toggle exactly once (and never
  // over a /cite flip the user already made) and publishes
  // `disabledCommandIds` for the popup below; failures leave the static
  // fallback list and the current toggle untouched.
  useEffect(() => {
    if (!isAuthenticated) return
    let cancelled = false
    loadUserPreferences().catch(() => {
      if (cancelled) return
      // Keep FALLBACK_SLASH_COMMANDS and the current citation toggle.
    })
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, loadUserPreferences])

  // Commands the user disabled in Settings show as unavailable with their
  // own hint; registry-unavailable commands keep their beta hint.
  const displayedSlashCommands = useMemo(() => {
    if (disabledCommandIds.length === 0) return slashCommands
    const disabledSet = new Set(disabledCommandIds)
    return slashCommands.map((c) =>
      disabledSet.has(c.id)
        ? { ...c, available: false, disabledHint: DISABLED_IN_SETTINGS_HINT }
        : c,
    )
  }, [slashCommands, disabledCommandIds])

  const [text, setText] = useState('')
  // Completed one-shot commands live ONLY as chips in the toolbar row,
  // never as text: as soon as a token is finished (typed with a trailing
  // space, or picked from the popup) it is stripped from the textarea and
  // recorded here; sending re-attaches the prefixes so the store's parser
  // sees the same draft shape as before.
  const [draftCommands, setDraftCommands] = useState<string[]>([])
  const addDraftCommand = (id: string) => {
    setDraftCommands((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  // Composer mode pill mirrors the backend mode registry via
  // preferences.modes — the same source as the Settings Modes tab and the
  // hero mode dropdown — so availability (Normal now, Plan/Deep Research
  // when shipped) is decided server-side in exactly one place. The picked
  // mode is stored per session and sent with every turn.
  const modeOptions = buildModeDropdownOptions(userPreferences?.modes)
  const selectedModeId = useChatStore((state) => state.selectedModeId)
  const setMode = useChatStore((state) => state.setMode)
  const activeModeId = modeOptions.some((o) => o.value === selectedModeId)
    ? selectedModeId
    : (modeOptions.find((o) => !o.disabled)?.value ?? 'normal')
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
    let val = e.target.value

    // Move finished head tokens into chip state: a token counts as
    // finished once whitespace follows it (`/find `, or a pasted
    // `/find /table câu hỏi`), so the textarea keeps only the question
    // itself. A token still being typed (no trailing space yet) stays in
    // the text for the popup to complete.
    for (let i = 0; i < 3; i++) {
      const m = val.match(/^\s*\/(cite|explain|compare|find|table)\s+/i)
      if (!m) break
      addDraftCommand(m[1].toLowerCase())
      val = val.slice(m[0].length)
    }
    setText(val)

    // The popup applies while the cursor token is a slash token at the
    // draft head: completed commands already live in chip state, so the
    // remaining head tokens in the text are what count (stacked commands
    // like `/find /t…` keep offering the popup). Once a non-command word
    // follows (e.g. `/cite câu hỏi...`) it closes so Enter sends the
    // message instead of being swallowed by the popup.
    const lastSpace = val.lastIndexOf(' ')
    const lastToken = val.slice(lastSpace + 1)
    const headTokens = val.slice(0, lastSpace + 1).split(/\s+/).filter(Boolean)
    const headIsAllCommands = headTokens.every((t) =>
      /^\/(cite|explain|compare|find|table)$/i.test(t),
    )
    if (lastToken.startsWith('/') && headIsAllCommands) {
      setShowCommands(true)
      setCommandQuery(lastToken.slice(1))
    } else {
      setShowCommands(false)
    }
  }

  const handleSelectCommand = (cmd: CommandItem) => {
    if (!requireAuth()) return
    // Beta rows are locked in the popup already; guard here as well so a
    // locked command can never insert its prefix into the composer.
    if (cmd.available === false) return
    // The picked command becomes a chip, not text: drop only the current
    // (last) slash token from the textarea and keep whatever precedes it
    // (`/find /t…` picking /table keeps `/find`'s chip plus the token's
    // head text, and adds the /table chip).
    const lastSpace = text.lastIndexOf(' ')
    const headText = lastSpace >= 0 ? text.slice(0, lastSpace + 1) : ''
    if (cmd.id === 'cite') {
      // Unlike the decorative commands, /cite is a session toggle: turn
      // citation verification on and drop the `/cite` token (completed
      // command chips stay); the chip next to Plan mode shows it is
      // active.
      setCitationVerified(true)
      setText(headText)
      setShowCommands(false)
      textareaRef.current?.focus()
      return
    }
    addDraftCommand(cmd.id)
    setText(headText)
    setShowCommands(false)
    textareaRef.current?.focus()
  }

  // Remove one chip; the command simply stops applying to the next send.
  const removeDraftCommand = (id: string) => {
    setDraftCommands((prev) => prev.filter((c) => c !== id))
    textareaRef.current?.focus()
  }

  const handleSend = () => {
    if (!requireAuth()) return
    // Re-attach chip commands as head prefixes so the store parses the
    // exact same draft shape as when the tokens lived in the textarea.
    const effectiveText = draftCommands.length > 0
      ? [...draftCommands.map((id) => `/${id}`), text].filter(Boolean).join(' ')
      : text
    if ((!effectiveText.trim() && attachments.length === 0) || isStreaming) return
    if (isChatBlocked) return
    onSendMessage(effectiveText, attachments.length > 0 ? attachments : undefined)
    setText('')
    setDraftCommands([])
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
            commands={displayedSlashCommands}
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
                  : activeModeId === 'plan'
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

            {/* Hero (new chat) already carries the same mode dropdown in
                the workspace row above, so the pill would be a duplicate. */}
            {!hero && (
              <div className={css.modes}>
                <SelectDropdown
                  variant="pill"
                  placement="top"
                  value={activeModeId}
                  options={modeOptions}
                  onChange={(val) => {
                    // Unavailable (beta) modes never fire onChange.
                    setMode(val)
                  }}
                />
              </div>
            )}

            {citationVerified && (
              <span className={css.citeChip}>
                <IconInspectOutline12 size={12} />
                <span>Trích dẫn</span>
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

            {/* One-shot commands completed into chips: the textarea holds
                only the question, × drops that command from the next send. */}
            {draftCommands.map((id) => (
              <span key={id} className={`${css.citeChip} ${css.commandChip}`}>
                {COMMAND_ICONS[id]}
                <span>/{id}</span>
                <Tooltip label={`Gỡ lệnh /${id} khỏi tin nhắn`} delayMs={300}>
                  <button
                    type="button"
                    className={css.citeChipClose}
                    aria-label={`Gỡ lệnh /${id}`}
                    onClick={() => removeDraftCommand(id)}
                  >
                    <IconCloseOutline16 size={12} />
                  </button>
                </Tooltip>
              </span>
            ))}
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
                  disabled={(!text.trim() && draftCommands.length === 0 && attachments.length === 0) || isChatBlocked}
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
