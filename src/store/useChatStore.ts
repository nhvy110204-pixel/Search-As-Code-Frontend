import { create } from 'zustand'
import type { ChatMessage, ChatSession, ModelOption, AttachmentFile, WorkspaceFolder, CitationSource, MessageStats, PendingInteraction, SettledQuestionCard } from '@/types/chat'
import { PLATFORM_MODEL_ID } from '@/types/chat'
import { streamChatMessage, chatSessionApi, chatMessageApi, getLimitNotice, fetchUserPreferences, updateUserPreferences as updateUserPreferencesApi, answerChatInteraction, type ChatLimitCode, type CitationMode, type ChatCommandId, type UserPreferences, type UserPreferencesUpdate } from '@/services/api'
import { useAuthStore } from './useAuthStore'
import { useProjectStore } from './useProjectStore'
import { useLlmKeysStore } from './useLlmKeysStore'
import { useLlmCatalogStore } from './useLlmCatalogStore'
import { effortIdsForModel, defaultEffortId } from '@/components/model-selection/effort'

export interface ChatLimitNotice {
  code: ChatLimitCode
  message: string
}

const DEFAULT_MODELS: ModelOption[] = [
  // The default chat experience uses the project's platform model + quota;
  // BYOK models only become selectable once the user saves their own key
  // (see ModelSelect, which derives options from the user's keys).
  { id: PLATFORM_MODEL_ID, name: 'Mặc định của dự án', provider: 'openai', description: 'Dùng model mặc định của dự án kèm hạn mức gói, không cần API key riêng', reasoningEnabled: false },
  { id: 'deepseek-reasoner', name: 'DeepSeek-R1 (Reasoner)', provider: 'DeepSeek', description: 'Tư duy suy nghĩ từng bước chuyên sâu (CoT Reasoning) — cần thêm khóa DeepSeek', reasoningEnabled: true },
  { id: 'deepseek-chat', name: 'DeepSeek-V3 (Chat)', provider: 'DeepSeek', description: 'Mô hình trò chuyện tốc độ cao, xử lý đa tác vụ mạnh mẽ — cần thêm khóa DeepSeek' },
  { id: 'claude-3-7-sonnet', name: 'Claude 3.7 Sonnet', provider: 'Anthropic', description: 'Mô hình suy luận kết hợp tác vụ lập trình cao cấp — cần thêm khóa Anthropic', reasoningEnabled: true },
  { id: 'gpt-4o', name: 'GPT-4o', provider: 'OpenAI', description: 'Mô hình đa phương tiện toàn năng — cần thêm khóa OpenAI' },
]

interface ChatStore {
  sessions: ChatSession[]
  workspaces: WorkspaceFolder[]
  activeSessionId: string
  activeWorkspaceId: string | null
  isStreaming: boolean
  availableModels: ModelOption[]
  selectedModelId: string
  selectedEffort: string
  /** Backend mode id in effect for the next turn ('normal', 'plan', ...).
      The backend registry is the source of truth; an unknown id is ignored
      server-side and the turn falls back to the configured default. */
  selectedModeId: string
  // Slice F: session-level citation verification, toggled by the `/cite`
  // slash command in the composer. Off by default; never persisted.
  citationVerified: boolean
  abortController: AbortController | null
  limitNotice: ChatLimitNotice | null
  // Slice H: backend user preferences (tools/commands/modes + citation
  // default), shared by the settings tabs and the composer slash popup.
  userPreferences: UserPreferences | null
  /** Ids of registry-available commands the user disabled in settings. */
  disabledCommandIds: string[]
  /** True once a preferences load has had its one chance to seed the
      session citation toggle (Slice H, apply-once rule). */
  citationPreferenceApplied: boolean
  /** True once the user flips /cite themselves in this session; a later
      preferences load must never overwrite that choice. */
  citationVerifiedTouched: boolean
  /** Lát J: the running turn paused for this user (plan review / ask_user).
      Non-null means the composer is replaced by the takeover panel until the
      answer is delivered or the turn settles. */
  pendingInteraction: PendingInteraction | null
  /** Last failure while answering a pending interaction (retryable). */
  interactionError: string | null

  // Actions
  fetchSessionsForProject: (projectId: string) => Promise<void>
  sendMessage: (content: string, attachments?: AttachmentFile[]) => Promise<void>
  stopStreaming: () => void
  newSession: (projectId?: string | null) => Promise<string>
  selectSession: (sessionId: string) => Promise<void>
  deleteSession: (sessionId: string) => Promise<void>
  forkSession: (sessionId: string, upToMessageId?: string) => string
  archiveSession: (sessionId: string) => void
  togglePinSession: (sessionId: string) => void
  updateSessionTitle: (sessionId: string, title: string) => Promise<void>
  setSessionLlmKey: (sessionId: string, llmKeyId: string | null) => Promise<void>
  setMessageFeedback: (messageId: string, feedback: 'like' | 'dislike' | null) => void
  setSelectedModel: (modelId: string, effort?: string) => void
  dismissLimitNotice: () => void
  setMode: (modeId: string) => void
  /** Lát J: answer the pending interaction and let the paused turn continue.
      Resolves true when the backend accepted the answer. */
  answerInteraction: (answer: string, decision?: 'approved' | 'rejected') => Promise<boolean>
  /** Attach the settled Q&A record to the pending interaction's message.
      ``messageId`` defaults to the pending interaction's FE message; pass it
      explicitly after a successful answer cleared the pending state. */
  settleQuestionCard: (card: SettledQuestionCard, messageId?: string) => void
  clearPendingInteraction: () => void
  setInteractionError: (message: string | null) => void
  setCitationVerified: (v: boolean) => void
  loadUserPreferences: () => Promise<UserPreferences>
  updateUserPreferences: (patch: UserPreferencesUpdate) => Promise<UserPreferences>
  getActiveSession: () => ChatSession | undefined

  // Workspace Actions
  addWorkspace: (name: string, path: string) => WorkspaceFolder
  deleteWorkspace: (id: string) => void
  setActiveWorkspace: (id: string | null) => void
  clearAllSessions: () => void
}

const STORAGE_KEY = 'chatbot_sessions_data'

function loadSavedSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch { }

  const initialId = 'session-default'
  return [
    {
      id: initialId,
      title: 'Chào mừng bạn đến với RAGFlash AI',
      projectId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      modelId: PLATFORM_MODEL_ID,
      messages: [
        {
          id: 'welcome-msg',
          role: 'assistant',
          content: 'Xin chào! Tôi là trợ lý AI RAGFlash. Tôi hỗ trợ truy vấn thông minh từ các tài liệu bạn nạp vào Dự án, tư duy suy nghĩ từng bước (**Thinking CoT**), hiển thị trích dẫn nguồn (**Citations**) và định dạng **Markdown/Toán học (KaTeX)**. Hãy chọn một Dự án và đặt câu hỏi cho tôi nhé!',
          reasoning: 'Hệ thống RAGFlash đã sẵn sàng. Sẵn sàng phục vụ người dùng với đầy đủ UI/UX cao cấp.',
          isThinking: false,
          timestamp: Date.now(),
          stats: { durationMs: 380, tokens: 55, tps: 145 },
        },
      ],
    },
  ]
}

function saveSessions(sessions: ChatSession[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
  } catch { }
}

/** Only registry-available commands can be "disabled by the user": an
    unavailable (beta) command is locked by readiness, not by preference,
    and must keep its beta hint in the slash popup. */
function disabledCommandIdsFrom(prefs: UserPreferences): string[] {
  return (prefs.commands ?? [])
    .filter((c) => c.available && !c.enabled)
    .map((c) => c.id)
}

export const useChatStore = create<ChatStore>((set, get) => {
  const initialSessions = loadSavedSessions()

  return {
    sessions: initialSessions,
    workspaces: [],
    activeSessionId: initialSessions[0]?.id || 'session-default',
    activeWorkspaceId: null,
    isStreaming: false,
    availableModels: DEFAULT_MODELS,
    selectedModelId: PLATFORM_MODEL_ID,
    selectedEffort: 'high',
    selectedModeId: 'normal',
    citationVerified: false,
    abortController: null,
    limitNotice: null,
    userPreferences: null,
    disabledCommandIds: [],
    citationPreferenceApplied: false,
    citationVerifiedTouched: false,
    pendingInteraction: null,
    interactionError: null,

    getActiveSession: () => {
      const { sessions, activeSessionId } = get()
      return sessions.find((s) => s.id === activeSessionId) || sessions[0]
    },

    fetchSessionsForProject: async (projectId: string) => {
      if (!projectId) return
      const { isAuthenticated } = useAuthStore.getState()
      if (!isAuthenticated) return

      try {
        const res = await chatSessionApi.list(projectId, 1, 50)
        const backendItems = res.items || []

        const mapped: ChatSession[] = backendItems.map((b) => {
          const existing = get().sessions.find((s) => s.id === b.id)
          return {
            id: b.id,
            title: b.title || 'Cuộc trò chuyện mới',
            projectId: b.project_id,
            createdAt: new Date(b.created_at).getTime(),
            updatedAt: new Date(b.updated_at).getTime(),
            modelId: existing?.modelId || get().selectedModelId,
            llmKeyId: b.llm_key_id ?? null,
            modeId: existing?.modeId ?? get().selectedModeId,
            messages: existing?.messages || [],
          }
        })

        // Merge with existing sessions outside this project
        const otherSessions = get().sessions.filter((s) => s.projectId !== projectId)
        const combined = [...mapped, ...otherSessions]
        set({ sessions: combined })

        // Auto active first session if activeSession is not in this project
        const activeSess = combined.find((s) => s.id === get().activeSessionId)
        if (!activeSess || activeSess.projectId !== projectId) {
          if (mapped.length > 0) {
            set({ activeSessionId: mapped[0].id })
          }
        }
      } catch {
        // Fallback to local sessions
      }
    },

    newSession: async (projectId = null) => {
      const targetProjectId = projectId || useProjectStore.getState().activeProjectId
      const { isAuthenticated } = useAuthStore.getState()

      // New sessions start on the platform tier; attach a BYOK key from the
      // composer model dropdown when needed.
      let newId = `session-${Date.now()}`

      if (isAuthenticated && targetProjectId) {
        try {
          const created = await chatSessionApi.create(targetProjectId, 'Cuộc trò chuyện mới')
          newId = created.id
        } catch { }
      }

      const newSession: ChatSession = {
        id: newId,
        title: 'Cuộc trò chuyện mới',
        projectId: targetProjectId,
        llmKeyId: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelId: get().selectedModelId,
        modeId: get().selectedModeId,
        messages: [],
      }

      set((state) => {
        const nextSessions = [newSession, ...state.sessions]
        saveSessions(nextSessions)
        return {
          sessions: nextSessions,
          activeSessionId: newId,
          // A takeover panel belongs to the turn that opened it.
          pendingInteraction: null,
          interactionError: null,
        }
      })
      return newId
    },

    selectSession: async (sessionId: string) => {
      set({ activeSessionId: sessionId, pendingInteraction: null, interactionError: null })

      const active = get().sessions.find((s) => s.id === sessionId)
      // The mode is a session property: switching sessions restores the
      // mode that session was using.
      if (active?.modeId) {
        set({ selectedModeId: active.modeId })
      }
      if (active && active.messages.length === 0 && useAuthStore.getState().isAuthenticated) {
        try {
          const res = await chatMessageApi.list(sessionId, 1, 100)
          if (res.items && res.items.length > 0) {
            const mappedMsgs: ChatMessage[] = res.items.map((m) => ({
              id: m.id,
              backendMessageId: m.id,
              role: m.role as 'user' | 'assistant',
              content: m.content,
              reasoning: m.reasoning || undefined,
              timestamp: new Date(m.created_at).getTime(),
            }))

            set((state) => ({
              sessions: state.sessions.map((s) =>
                s.id === sessionId ? { ...s, messages: mappedMsgs } : s
              ),
            }))
          }
        } catch { }
      }
    },

    deleteSession: async (sessionId: string) => {
      const { isAuthenticated } = useAuthStore.getState()
      if (isAuthenticated) {
        try {
          await chatSessionApi.delete(sessionId)
        } catch { }
      }

      set((state) => {
        const nextSessions = state.sessions.filter((s) => s.id !== sessionId)
        const fallbackSessions = nextSessions.length > 0 ? nextSessions : loadSavedSessions()
        saveSessions(fallbackSessions)
        return {
          sessions: fallbackSessions,
          activeSessionId: fallbackSessions[0]?.id || 'session-default',
        }
      })
    },

    forkSession: (sessionId: string, upToMessageId?: string) => {
      const source = get().sessions.find((s) => s.id === sessionId)
      if (!source) return get().newSession() as any

      const cutIndex = upToMessageId
        ? source.messages.findIndex((m) => m.id === upToMessageId)
        : -1
      const nextMessages = cutIndex >= 0
        ? source.messages.slice(0, cutIndex + 1)
        : [...source.messages]

      const newId = `session-fork-${Date.now()}`
      const forkedSession: ChatSession = {
        id: newId,
        title: `Nhánh: ${source.title}`,
        projectId: source.projectId,
        forkedFromId: source.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelId: source.modelId,
        modeId: source.modeId ?? get().selectedModeId,
        messages: nextMessages,
      }

      set((state) => {
        const nextSessions = [forkedSession, ...state.sessions]
        saveSessions(nextSessions)
        return {
          sessions: nextSessions,
          activeSessionId: newId,
        }
      })
      return newId
    },

    archiveSession: (sessionId: string) => {
      set((state) => {
        const nextSessions = state.sessions.map((s) =>
          s.id === sessionId ? { ...s, isArchived: !s.isArchived, updatedAt: Date.now() } : s
        )
        saveSessions(nextSessions)
        return { sessions: nextSessions }
      })
    },

    togglePinSession: (sessionId: string) => {
      set((state) => {
        const nextSessions = state.sessions.map((s) =>
          s.id === sessionId ? { ...s, isPinned: !s.isPinned } : s
        )
        saveSessions(nextSessions)
        return { sessions: nextSessions }
      })
    },

    updateSessionTitle: async (sessionId: string, title: string) => {
      const { isAuthenticated } = useAuthStore.getState()
      if (isAuthenticated) {
        try {
          await chatSessionApi.update(sessionId, title)
        } catch { }
      }

      set((state) => {
        const nextSessions = state.sessions.map((s) =>
          s.id === sessionId ? { ...s, title, updatedAt: Date.now() } : s
        )
        saveSessions(nextSessions)
        return { sessions: nextSessions }
      })
    },

    setSessionLlmKey: async (sessionId: string, llmKeyId: string | null) => {
      const { isAuthenticated } = useAuthStore.getState()
      if (isAuthenticated) {
        try {
          await chatSessionApi.setLlmKey(sessionId, llmKeyId)
        } catch { }
      }

      set((state) => {
        // Model/key is a session preference, not conversation activity:
        // do not bump updatedAt (recency/order in the sidebar stays put).
        const nextSessions = state.sessions.map((s) =>
          s.id === sessionId ? { ...s, llmKeyId } : s
        )
        saveSessions(nextSessions)
        return { sessions: nextSessions }
      })
    },

    setMessageFeedback: (messageId: string, feedback: 'like' | 'dislike' | null) => {
      set((state) => {
        const nextSessions = state.sessions.map((s) => {
          if (s.id !== state.activeSessionId) return s
          return {
            ...s,
            messages: s.messages.map((m) =>
              m.id === messageId ? { ...m, feedback } : m
            ),
          }
        })
        saveSessions(nextSessions)
        return { sessions: nextSessions }
      })
    },

    setSelectedModel: (modelId: string, effort?: string) => {
      set((state) => {
        const nextSessions = state.sessions.map((s) =>
          s.id === state.activeSessionId ? { ...s, modelId } : s
        )
        saveSessions(nextSessions)
        return {
          selectedModelId: modelId,
          // '' is a real choice (Auto/provider default), not "unchanged".
          selectedEffort: effort !== undefined ? effort : state.selectedEffort,
          sessions: nextSessions,
        }
      })
    },

    dismissLimitNotice: () => set({ limitNotice: null }),

    setMode: (modeId: string) => {
      const nextMode = modeId || 'normal'
      set((state) => {
        const nextSessions = state.sessions.map((s) =>
          s.id === state.activeSessionId ? { ...s, modeId: nextMode } : s
        )
        saveSessions(nextSessions)
        return { selectedModeId: nextMode, sessions: nextSessions }
      })
    },

    clearPendingInteraction: () => set({ pendingInteraction: null, interactionError: null }),

    setInteractionError: (message: string | null) => set({ interactionError: message }),

    answerInteraction: async (answer: string, decision?: 'approved' | 'rejected') => {
      const pending = get().pendingInteraction
      if (!pending) return false
      try {
        await answerChatInteraction(pending.interactionId, {
          answer: answer.trim(),
          ...(decision ? { decision } : {}),
        })
        // The panel is a one-shot control; the run resumes behind it on the
        // same SSE stream. Callers settle the transcript card from here.
        set({ pendingInteraction: null, interactionError: null })
        return true
      } catch (error) {
        // A failed answer leaves the turn waiting server-side: keep the
        // panel open so the user can send it again.
        set({
          interactionError:
            error instanceof Error
              ? error.message
              : 'Không gửi được câu trả lời cho hệ thống',
        })
        return false
      }
    },

    settleQuestionCard: (card: SettledQuestionCard, messageId?: string) => {
      const targetId = messageId ?? get().pendingInteraction?.assistantMessageId
      if (!targetId) return
      set((state) => {
        const nextSessions = state.sessions.map((session) => {
          if (!session.messages.some((m) => m.id === targetId)) return session
          return {
            ...session,
            messages: session.messages.map((m) =>
              m.id === targetId ? { ...m, questionCard: card } : m,
            ),
          }
        })
        saveSessions(nextSessions)
        return { sessions: nextSessions }
      })
    },

    setCitationVerified: (v: boolean) => {
      // A user flip in this session wins over any later preferences load.
      set({ citationVerified: v, citationVerifiedTouched: true })
    },

    loadUserPreferences: async () => {
      const prefs = await fetchUserPreferences()
      set((state) => {
        // Slice H: seed the session citation toggle from the stored
        // default exactly once, and never over a choice the user already
        // made in this session. Later loads (e.g. reopening Settings)
        // refresh the catalog but leave `citationVerified` alone.
        const shouldApplyCitationDefault =
          !state.citationPreferenceApplied &&
          !state.citationVerifiedTouched &&
          prefs.citation_mode_default != null
        return {
          userPreferences: prefs,
          disabledCommandIds: disabledCommandIdsFrom(prefs),
          citationPreferenceApplied: true,
          ...(shouldApplyCitationDefault
            ? { citationVerified: prefs.citation_mode_default === 'verified' }
            : {}),
        }
      })
      return prefs
    },

    updateUserPreferences: async (patch: UserPreferencesUpdate) => {
      const prefs = await updateUserPreferencesApi(patch)
      // Deliberately no citation-toggle seeding here: saving a new default
      // in Settings applies from the next load, it does not flip the
      // current session's /cite chip.
      set({
        userPreferences: prefs,
        disabledCommandIds: disabledCommandIdsFrom(prefs),
      })
      return prefs
    },

    addWorkspace: (name: string, path: string) => {
      const newWs: WorkspaceFolder = {
        id: `ws-${Date.now()}`,
        name,
        path,
        createdAt: Date.now(),
      }
      set((state) => ({ workspaces: [...state.workspaces, newWs] }))
      return newWs
    },

    deleteWorkspace: (id: string) => {
      set((state) => ({
        workspaces: state.workspaces.filter((w) => w.id !== id),
      }))
    },

    setActiveWorkspace: (id: string | null) => {
      set({ activeWorkspaceId: id })
    },

    clearAllSessions: () => {
      const fresh = loadSavedSessions()
      saveSessions(fresh)
      set({ sessions: fresh, activeSessionId: fresh[0].id })
    },

    stopStreaming: () => {
      const { abortController } = get()
      if (abortController) {
        abortController.abort()
      }
      // Stopping a turn also dismisses its takeover panel: the paused run
      // is cancelled server-side, so the panel has nobody to answer to.
      set({
        isStreaming: false,
        abortController: null,
        pendingInteraction: null,
        interactionError: null,
      })
    },

    sendMessage: async (content: string, attachments?: AttachmentFile[]) => {
      // Typed command prefixes at the start of the message (Slices F+G):
      // `/cite` is a one-shot verified-citation turn; `/explain`,
      // `/compare`, `/find` and `/table` are one-shot structured commands
      // sent as `commands` (up to 3 consecutive prefixes are recognised
      // and merged server-side in registry order). Matched prefixes are
      // stripped from both the displayed user message and what is sent
      // upstream. Prefixes of unavailable commands
      // (goal/plan/browser/debug/terminal) are NOT in this lookup, so
      // they stay verbatim and send no `commands`.
      // (`/cite` picked from the slash popup instead flips
      // citationVerified via setCitationVerified and never reaches here.)
      let effectiveContent = content
      let oneShotCite = false
      const turnCommands: ChatCommandId[] = []
      for (let i = 0; i < 3; i++) {
        const m = effectiveContent.match(/^\s*\/(cite|explain|compare|find|table)(?:\s+|$)/i)
        if (!m) break
        const id = m[1].toLowerCase()
        if (id === 'cite') {
          oneShotCite = true
        } else if (!turnCommands.includes(id as ChatCommandId)) {
          turnCommands.push(id as ChatCommandId)
        }
        effectiveContent = effectiveContent.slice(m[0].length)
      }

      if (!effectiveContent.trim() && (!attachments || attachments.length === 0)) return
      if (get().isStreaming) return

      const authState = useAuthStore.getState()
      if (!authState.isAuthenticated) {
        authState.openLoginModal('login')
        return
      }

      const activeSession = get().getActiveSession()
      if (!activeSession) return

      // Backstop for the composer's document gate: a project with no
      // documents yet cannot be chatted against (attachments still can).
      if (!attachments?.length) {
        const projState = useProjectStore.getState()
        const effectiveId = activeSession.projectId || projState.activeProjectId
        const proj = effectiveId ? projState.projects.find((p) => p.id === effectiveId) : undefined
        if (proj && proj.document_count === 0) return
      }

      const userMsgId = `msg-user-${Date.now()}`
      const userMessage: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: effectiveContent,
        attachments,
        timestamp: Date.now(),
      }

      const assistantMsgId = `msg-assistant-${Date.now() + 1}`
      const assistantMessage: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        reasoning: '',
        isThinking: true,
        steps: [],
        producedFiles: [],
        timestamp: Date.now(),
      }

      const currentTitle = activeSession.title
      const newTitle =
        activeSession.messages.length === 0 || currentTitle === 'Cuộc trò chuyện mới'
          ? effectiveContent.slice(0, 30) + (effectiveContent.length > 30 ? '...' : '')
          : currentTitle

      let realSessionId = activeSession.id
      const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(realSessionId)

      if (!isValidUuid && authState.isAuthenticated) {
        let targetProjectId = useProjectStore.getState().activeProjectId
        if (!targetProjectId) {
          const currentProjects = useProjectStore.getState().projects
          if (currentProjects && currentProjects.length > 0) {
            targetProjectId = currentProjects[0].id
            useProjectStore.getState().setActiveProject(targetProjectId)
          } else {
            try {
              await useProjectStore.getState().fetchProjects()
              const fetched = useProjectStore.getState().projects
              if (fetched && fetched.length > 0) {
                targetProjectId = fetched[0].id
                useProjectStore.getState().setActiveProject(targetProjectId)
              }
            } catch (pErr) {
              console.error('Failed to fetch projects:', pErr)
            }
          }
        }

        if (targetProjectId) {
          try {
            const created = await chatSessionApi.create(targetProjectId, newTitle)
            if (created && created.id) {
              realSessionId = created.id
            }
          } catch (e: any) {
            console.error('Failed to create backend chat session:', e)
            set((state) => {
              const nextSessions = state.sessions.map((s) =>
                s.id === activeSession.id
                  ? {
                    ...s,
                    messages: [
                      ...s.messages,
                      userMessage,
                      {
                        ...assistantMessage,
                        isThinking: false,
                        content: `**Không thể khởi tạo phiên trò chuyện trên hệ thống:** ${e.message || 'Lỗi kết nối máy chủ'}. Vui lòng thử lại.`,
                      },
                    ],
                  }
                  : s
              )
              saveSessions(nextSessions)
              return { sessions: nextSessions, isStreaming: false }
            })
            return
          }
        } else {
          set((state) => {
            const nextSessions = state.sessions.map((s) =>
              s.id === activeSession.id
                ? {
                  ...s,
                  messages: [
                    ...s.messages,
                    userMessage,
                    {
                      ...assistantMessage,
                      isThinking: false,
                      content: '**Chưa có dự án nào được chọn:** Vui lòng tạo hoặc chọn một dự án trong thanh bên trước khi bắt đầu trò chuyện.',
                    },
                  ],
                }
                : s
            )
            saveSessions(nextSessions)
            return { sessions: nextSessions, isStreaming: false }
          })
          return
        }
      }

      const updatedMessages = [...activeSession.messages, userMessage, assistantMessage]

      if (isValidUuid && newTitle !== activeSession.title) {
        chatSessionApi.update(realSessionId, newTitle).catch(() => { })
      }

      set((state) => {
        const nextSessions = state.sessions.map((s) =>
          s.id === activeSession.id
            ? { ...s, id: realSessionId, title: newTitle, updatedAt: Date.now(), messages: updatedMessages }
            : s
        )
        saveSessions(nextSessions)
        return { sessions: nextSessions, activeSessionId: realSessionId, isStreaming: true, limitNotice: null }
      })

      const controller = new AbortController()
      set({ abortController: controller })

      // Frame-coalesced live stream buffer (DeepTutor EventCoalescer pattern):
      // Flushes all received backend tokens immediately on the next animation frame
      // (<=16ms) with zero artificial typewriter delay, while coalescing same-frame bursts.
      let pendingContent = ''
      let revealRafId: number | null = null
      let isAborted = false

      const cancelReveal = () => {
        if (revealRafId !== null) {
          cancelAnimationFrame(revealRafId)
          revealRafId = null
        }
      }

      const flushPendingContent = () => {
        revealRafId = null
        if (isAborted || !pendingContent) return
        const chunkToAppend = pendingContent
        pendingContent = ''
        set((state) => ({
          sessions: state.sessions.map((s) => {
            if (s.id !== realSessionId && s.id !== activeSession.id) return s
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: m.content + chunkToAppend, isThinking: false }
                  : m
              ),
            }
          }),
        }))
      }

      const scheduleReveal = () => {
        if (revealRafId === null && !isAborted) {
          revealRafId = requestAnimationFrame(flushPendingContent)
        }
      }

      controller.signal.addEventListener(
        'abort',
        () => {
          isAborted = true
          pendingContent = ''
          cancelReveal()
        },
        { once: true }
      )

      const startTime = performance.now()

      const finalizeDone = (
        stats?: MessageStats,
        citations?: CitationSource[],
        finalContent?: string,
        metadata?: { isFallback?: boolean; executionMode?: string; isReplay?: boolean }
      ) => {
        const elapsedSec = (performance.now() - startTime) / 1000
        set((state) => {
          const currentActive = state.sessions.find((s) => s.id === realSessionId || s.id === activeSession.id)
          const finalMsg = currentActive?.messages.find((m) => m.id === assistantMsgId)
          const approxTokens = Math.ceil((finalMsg?.content || finalContent || '').length / 3.5)
          const finalStats = {
            durationMs: stats?.durationMs || Math.round(elapsedSec * 1000),
            tokens: stats?.tokens || approxTokens,
            promptTokens: stats?.promptTokens,
            tps: stats?.tps || Math.round(approxTokens / (elapsedSec || 1)),
            stageTimingsMs: stats?.stageTimingsMs,
          }

          const nextSessions = state.sessions.map((s) => {
            if (s.id !== realSessionId && s.id !== activeSession.id) return s
            return {
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                    ...m,
                    // Replay after a lost stream carries the full answer; it
                    // wins over the partial content streamed before the drop.
                    content: metadata?.isReplay ? (finalContent || m.content || '') : (m.content || finalContent || ''),
                    reasoning: undefined,
                    isThinking: false,
                    citations: citations && citations.length > 0 ? citations : m.citations,
                    stats: finalStats,
                    isFallback: metadata?.isFallback,
                    executionMode: metadata?.executionMode,
                  }
                  : m
              ),
            }
          })
          saveSessions(nextSessions)
          return { sessions: nextSessions, isStreaming: false, abortController: null }
        })
      }
      const previousAssistant = [...activeSession.messages]
        .reverse()
        .find((message) => message.role === 'assistant')
      const parentMessageId = isValidUuid
        ? previousAssistant?.backendMessageId ||
          (previousAssistant &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(previousAssistant.id)
            ? previousAssistant.id
            : undefined)
        : undefined

      // Send only a level the selected key's model actually accepts;
      // anything else (platform tier, non-reasoning model, Auto) sends
      // nothing and the provider default applies.
      let reasoningEffortToSend: string | null = null
      const sendKeyId = activeSession.llmKeyId ?? null
      if (sendKeyId) {
        const sendKey = useLlmKeysStore.getState().keys.find((k) => k.id === sendKeyId)
        if (sendKey) {
          const catalogProviders = useLlmCatalogStore.getState().providers
          const sendModel = sendKey.default_model
            || catalogProviders.find((p) => p.id === sendKey.provider)?.default_model
            || null
          const ids = effortIdsForModel(catalogProviders, sendKey.provider, sendModel ?? undefined)
          if (ids.length > 0) {
            const wanted = get().selectedEffort
            reasoningEffortToSend = wanted && ids.includes(wanted) ? wanted : (defaultEffortId(ids) ?? null)
          }
        }
      }

      // Slice F: always send an explicit citation mode — 'verified' when
      // this turn carries a one-shot `/cite` prefix or the session toggle
      // is on, otherwise 'off' (markers/sources kept, no verify loop).
      const citationMode: CitationMode = (oneShotCite || get().citationVerified) ? 'verified' : 'off'

      await streamChatMessage(
        updatedMessages,
        get().selectedModelId,
        {
          onMessageCreated: (backendMessageId) => {
            set((state) => ({
              sessions: state.sessions.map((session) =>
                session.id === realSessionId || session.id === activeSession.id
                  ? {
                    ...session,
                    messages: session.messages.map((message) =>
                      message.id === assistantMsgId
                        ? { ...message, backendMessageId }
                        : message
                    ),
                  }
                  : session
              ),
            }))
          },
          onThinkingChunk: (chunk) => {
            set((state) => {
              const nextSessions = state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, reasoning: (m.reasoning || '') + chunk, isThinking: true }
                      : m
                  ),
                }
              })
              return { sessions: nextSessions }
            })
          },
          onThinkingDone: () => {
            set((state) => {
              const nextSessions = state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, isThinking: false } : m
                  ),
                }
              })
              return { sessions: nextSessions }
            })
          },
          onContentChunk: (chunk) => {
            if (!chunk || isAborted) return
            pendingContent += chunk
            scheduleReveal()
          },
          onContentReset: () => {
            pendingContent = ''
            cancelReveal()
            set((state) => ({
              sessions: state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: '' } : m
                  ),
                }
              }),
            }))
          },
          onCodeChunk: (chunk) => {
            set((state) => ({
              sessions: state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id !== assistantMsgId
                      ? m
                      : {
                        ...m,
                        steps: (m.steps || []).map((step) =>
                          step.id.startsWith('step-code-')
                            ? { ...step, output: step.output + chunk }
                            : step
                        ),
                      }
                  ),
                }
              }),
            }))
          },
          onStepUpdate: (step) => {
            set((state) => {
              const nextSessions = state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) => {
                    if (m.id !== assistantMsgId) return m
                    const existing = m.steps || []
                    const filtered = existing.filter((st) => st.id !== step.id)
                    return { ...m, steps: [...filtered, step] }
                  }),
                }
              })
              return { sessions: nextSessions }
            })
          },
          onCitation: (citation: CitationSource) => {
            set((state) => {
              const nextSessions = state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) => {
                    if (m.id !== assistantMsgId) return m
                    const citations = m.citations || []
                    if (citations.some((existing) => existing.evidenceId === citation.evidenceId)) {
                      return m
                    }
                    return {
                      ...m,
                      citations: [...citations, citation].sort((left, right) => left.index - right.index),
                    }
                  }),
                }
              })
              return { sessions: nextSessions }
            })
          },
          onProducedFiles: (files) => {
            set((state) => {
              const nextSessions = state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, producedFiles: files } : m
                  ),
                }
              })
              return { sessions: nextSessions }
            })
          },
          // Lát J: a paused turn. The composer seat hands over to the
          // takeover panel (plan review / ask_user) while the SSE stream
          // stays open.
          onInteraction: (interaction) => {
            set({
              pendingInteraction: { ...interaction, assistantMessageId: assistantMsgId },
              interactionError: null,
            })
          },
          onInteractionEnd: (interactionId, status) => {
            const pendingNow = get().pendingInteraction
            if (
              pendingNow?.interactionId === interactionId &&
              status === 'timeout'
            ) {
              // Settled by expiry: leave the read-only record in the
              // transcript (skipped questions / undecided plan).
              if (pendingNow.kind === 'question') {
                get().settleQuestionCard({
                  kind: 'question',
                  items: pendingNow.questions.map((q) => ({
                    question: q.question,
                    answer: '',
                    skipped: true,
                  })),
                })
              } else {
                get().settleQuestionCard({
                  kind: 'plan_review',
                  items: [],
                  planContent: pendingNow.planContent,
                  decision: 'timeout',
                })
              }
            }
            set((state) => ({
              pendingInteraction:
                state.pendingInteraction?.interactionId === interactionId
                  ? null
                  : state.pendingInteraction,
              interactionError:
                state.pendingInteraction?.interactionId === interactionId
                  ? null
                  : state.interactionError,
            }))
          },
          onDone: (stats, citations, finalContent, metadata) => {
            if (isAborted) return
            cancelReveal()
            flushPendingContent()
            finalizeDone(stats, citations, finalContent, metadata)
            // The turn is over: settle any still-open panel as unanswered
            // (plan review timed out / stream ended) so the transcript
            // keeps its record, then clear the takeover.
            const pendingNow = get().pendingInteraction
            if (pendingNow?.kind === 'plan_review') {
              get().settleQuestionCard({
                kind: 'plan_review',
                items: [],
                planContent: pendingNow.planContent,
                decision: 'timeout',
              })
            } else if (pendingNow?.kind === 'question') {
              get().settleQuestionCard({
                kind: 'question',
                items: pendingNow.questions.map((q) => ({
                  question: q.question,
                  answer: '',
                  skipped: true,
                })),
              })
            }
            set({ pendingInteraction: null, interactionError: null })
          },
          onError: (err) => {
            cancelReveal()
            flushPendingContent()
            const pendingNow = get().pendingInteraction
            if (pendingNow?.kind === 'plan_review') {
              get().settleQuestionCard({
                kind: 'plan_review',
                items: [],
                planContent: pendingNow.planContent,
                decision: 'timeout',
              })
            } else if (pendingNow?.kind === 'question') {
              get().settleQuestionCard({
                kind: 'question',
                items: pendingNow.questions.map((q) => ({
                  question: q.question,
                  answer: '',
                  skipped: true,
                })),
              })
            }
            set({ pendingInteraction: null, interactionError: null })
            const limitNotice = getLimitNotice(err)
            if (limitNotice) {
              const code = (err as { code?: ChatLimitCode }).code
              if (code) set({ limitNotice: { code, message: limitNotice } })
            }
            set((state) => {
              const nextSessions = state.sessions.map((s) => {
                if (s.id !== realSessionId && s.id !== activeSession.id) return s
                return {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                        ...m,
                        isThinking: false,
                        content: limitNotice ?? (m.content || '') + `\n\n>  **Lỗi xử lý:** ${err.message}`,
                      }
                      : m
                  ),
                }
              })
              saveSessions(nextSessions)
              return { sessions: nextSessions, isStreaming: false, abortController: null }
            })
          },
        },
        controller.signal,
        realSessionId,
        parentMessageId,
        activeSession.llmKeyId ?? null,
        reasoningEffortToSend,
        citationMode,
        turnCommands[0] ?? null,
        turnCommands.length > 0 ? turnCommands : null,
        // Per-turn mode: the session's mode wins, the composer selection is
        // the fallback for a session created before the choice was made.
        activeSession.modeId ?? get().selectedModeId
      )
    },
  }
})
