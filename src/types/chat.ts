export interface ToolStep {
  id: string
  title: string
  type: 'terminal' | 'diff' | 'read' | 'search' | 'web'
  output: string
  status?: 'running' | 'ok' | 'error'
}

export interface AttachmentFile {
  id: string
  name: string
  size: number
  url: string
  type: string
}

export interface ProducedFile {
  artifact_id: string
  download_url: string
  name: string
  size?: string
}

export interface MessageStats {
  durationMs?: number
  tokens?: number
  promptTokens?: number
  completionTokens?: number
  cachedTokens?: number
  cacheHitRate?: number
  tps?: number
  stageTimingsMs?: Record<string, number>
}

export interface SessionStats {
  turns: number
  steps: number
  llmMs: number
  toolMs: number
  ttftMs: number
  ttftSteps: number
  decodeMs: number
  decodeTokens: number
  cacheReadTokens?: number
  uncachedInputTokens?: number
  cacheWriteTokens?: number
  outputTokens?: number
}

export interface CitationSource {
  index: number
  documentId: string
  evidenceId?: string
  chunkId?: string
  fileName: string
  pageNumber?: number
  pageIndex?: number
  crop?: [number, number, number, number] | null
  previewUrl?: string
  sourceDigest?: string
  assetType?: 'text' | 'table' | 'diagram_image'
  score?: number
  snippet: string
}

/** One settled Q&A pair rendered back into the transcript (harness
    AskQuestionCard / DeepTutor resolved card): the question as asked and
    what the user answered (or that it was skipped). */
export interface SettledQuestionItem {
  question: string
  answer: string
  skipped?: boolean
}

/** Read-only record of a paused turn, attached to its assistant message. */
export interface SettledQuestionCard {
  kind: 'question' | 'plan_review'
  items: SettledQuestionItem[]
  planContent?: string
  decision?: 'approved' | 'rejected' | 'timeout'
}

export interface ChatMessage {
  id: string
  backendMessageId?: string
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  isThinking?: boolean
  steps?: ToolStep[]
  citations?: CitationSource[]
  attachments?: AttachmentFile[]
  producedFiles?: ProducedFile[]
  isFallback?: boolean
  executionMode?: string
  feedback?: 'like' | 'dislike' | null
  timestamp: number
  stats?: MessageStats
  /** Settled ask_user / plan-review record for this turn (transcript). */
  questionCard?: SettledQuestionCard
}

/** One question of a batch ask (harness AskUserQuestionItem shape). */
export interface PendingQuestionItem {
  question: string
  options: Array<{ label: string; description?: string }>
  context?: string
}

/** A turn paused for the user (plan review / ask_user), Lát J.
    The run keeps its state and this SSE connection open; the answer is
    delivered on POST /chat/interactions/{id}/answer. */
export type PendingInteraction =
  | {
      kind: 'plan_review'
      interactionId: string
      question: string
      planContent: string
      runId: string
      /** Epoch ms when the review wait expires (client countdown). */
      expiresAt?: number
      /** FE message this interaction belongs to (stamped by the store). */
      assistantMessageId?: string
    }
  | {
      kind: 'question'
      interactionId: string
      question: string
      /** Suggested answers (harness AskUserQuestionOption shape): the label
          is the answer value, the description is context shown under it. */
      options: Array<{ label: string; description?: string }>
      context?: string
      /** Full batch (DeepTutor/harness multi-question card); the legacy
          single fields above mirror the first entry. */
      questions: PendingQuestionItem[]
      runId: string
      /** Epoch ms when the wait expires (client countdown). */
      expiresAt?: number
      /** FE message this interaction belongs to (stamped by the store). */
      assistantMessageId?: string
    }

export interface InteractionAnswerRequest {
  answer: string
  decision?: 'approved' | 'rejected'
}

export interface WorkspaceFolder {
  id: string
  name: string
  path: string
  createdAt: number
}

export interface ChatSession {
  id: string
  title: string
  projectId?: string | null
  workspaceId?: string | null
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
  modelId: string
  llmKeyId?: string | null
  /** Backend mode id in effect for this session ('normal', 'plan', ...).
      Mirrors the backend mode registry; unknown ids are ignored server-side. */
  modeId?: string
  isArchived?: boolean
  isPinned?: boolean
  forkedFromId?: string | null
  stats?: SessionStats
}

export interface BackendChatSession {
  id: string
  user_id: string
  project_id: string
  title: string | null
  llm_key_id?: string | null
  created_at: string
  updated_at: string
}

export interface BackendChatSessionListResponse {
  items: BackendChatSession[]
  total: number
  page: number
  page_size: number
}

export interface BackendChatMessage {
  id: string
  session_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  reasoning?: string | null
  tokens?: number
  created_at: string
}

export interface ModelOption {
  id: string
  name: string
  provider: string
  description?: string
  reasoningEnabled?: boolean
}

/** Id of the built-in project-default model option (no BYOK key attached). */
export const PLATFORM_MODEL_ID = 'platform-default'

export interface AppSettings {
  apiKey: string
  systemPrompt: string
  language: 'vi' | 'en' | 'zh'
  enableWebSearch: boolean
  enableCodeExecution: boolean
  mcpServers: Array<{ name: string; url: string; enabled: boolean }>
}
