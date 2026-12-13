import type {
  ChatMessage,
  ToolStep,
  ProducedFile,
  BackendChatSession,
  BackendChatSessionListResponse,
  BackendChatMessage,
  CitationSource,
  MessageStats
} from '@/types/chat'
import type { UserProfile, TokenResponse, LoginCredentials, RegisterData, UserUpdateRequest } from '@/types/auth'
import type {
  ProjectResponse,
  ProjectCreateRequest,
  ProjectUpdateRequest,
  ProjectListResponse,
  DocumentResponse,
  DocumentListResponse,
  DocumentPreviewResponse,
  DocumentChunkListResponse,
  DocumentUploadResponse,
  BatchUploadResponse,
  IngestionTaskStatus,
  IngestionProgressEvent,
  BatchDeleteResponse,
  ReindexResponse,
  ProjectIngestionStats,
} from '@/types/project'

import { useAuthStore } from '@/store/useAuthStore'
import { createStreamCompletion } from './streamCompletion'

export interface StreamCallbacks {
  onMessageCreated?: (messageId: string) => void
  onThinkingChunk?: (chunk: string) => void
  onThinkingDone?: () => void
  onContentChunk?: (chunk: string) => void
  onContentReset?: () => void
  onCodeChunk?: (chunk: string) => void
  onStepUpdate?: (step: ToolStep) => void
  onCitation?: (citation: CitationSource) => void
  onProducedFiles?: (files: ProducedFile[]) => void
  onDone?: (stats?: MessageStats, citations?: CitationSource[], finalContent?: string, metadata?: { isFallback?: boolean; executionMode?: string }) => void
  onError?: (error: Error) => void
}

export interface UserLLMKey {
  id: string
  provider: string
  label: string
  base_url?: string | null
  default_model?: string | null
  key_hint: string
  is_active: boolean
  /** Model ids live-fetched for this credential, persisted server-side. */
  discovered_models: string[]
  discovered_at: string | null
}

export interface UsageSummary {
  plan_id: string
  plan_label: string
  used_percent: number
  resets_at: string
  storage_bytes: number
  storage_limit_bytes: number
  daily_messages: number
  daily_messages_limit: number
  daily_platform_tokens: number
  daily_platform_tokens_limit: number
  daily_platform_cost_usd: number
  daily_platform_cost_usd_limit: number
  projects: number
  projects_limit: number | null
  documents: number
  documents_limit: number | null
  byok_enabled: boolean
  byok_key_count: number
  byok_providers: string[]
  uses_user_key: boolean
  effective_provider: string | null
  effective_key_id: string | null
  effective_key_label: string | null
  effective_model: string | null
}

export async function listUserLLMKeys(): Promise<UserLLMKey[]> {
  const response = await fetchWithAuth('/llm-keys/')
  if (!response.ok) throw new Error('Không thể tải danh sách API key')
  return response.json()
}

export interface LlmProviderCatalog {
  id: string
  label: string
  default_model: string | null
  requires_model: boolean
  supports_base_url: boolean
  supports_reasoning_effort: boolean
  api_keys_url: string | null
  model_placeholder: string
  models: string[]
  /** Reasoning levels per model; models absent here accept none. */
  efforts_by_model: Record<string, string[]>
}

export async function listLlmProviders(): Promise<LlmProviderCatalog[]> {
  const response = await fetchWithAuth('/llm-providers/')
  if (!response.ok) throw new Error('Không thể tải danh mục nhà cung cấp model')
  return response.json()
}

export interface LlmModelDiscoveryResult {
  provider: string
  models: string[]
  source: 'live'
}

/**
 * Probe a not-yet-saved API key against the provider's live model list.
 * Doubles as key verification: a rejected/unknown key surfaces the
 * provider-facing error instead of models.
 */
export async function fetchProviderModels(payload: {
  provider: string
  api_key: string
  base_url?: string | null
}): Promise<LlmModelDiscoveryResult> {
  const response = await fetchWithAuth('/llm-discovery/models', {
    method: 'POST',
    body: JSON.stringify({
      provider: payload.provider,
      api_key: payload.api_key,
      ...(payload.base_url ? { base_url: payload.base_url } : {}),
    }),
  })
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(extractApiErrorMessage(errorData, 'Không thể lấy danh sách model từ nhà cung cấp'))
  }
  return response.json()
}

export async function createUserLLMKey(payload: {
  provider: string; label: string; api_key: string; base_url?: string; default_model?: string; discovered_models?: string[]
}): Promise<UserLLMKey> {
  const response = await fetchWithAuth('/llm-keys/', { method: 'POST', body: JSON.stringify(payload) })
  if (!response.ok) throw new Error('Không thể lưu API key')
  return response.json()
}

export async function updateUserLLMKey(
  id: string,
  payload: {
    label?: string
    api_key?: string
    base_url?: string | null
    default_model?: string | null
    discovered_models?: string[]
    is_active?: boolean
  },
): Promise<UserLLMKey> {
  const response = await fetchWithAuth(`/llm-keys/${id}`, {
    method: 'PATCH', body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error('Không thể cập nhật API key')
  return response.json()
}

/** Re-probe the provider with the stored credential and persist its model list. */
export async function refreshDiscoveredUserLLMKey(id: string): Promise<UserLLMKey> {
  const response = await fetchWithAuth(`/llm-keys/${id}/discover-models`, { method: 'POST' })
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(extractApiErrorMessage(errorData, 'Không thể lấy danh sách model từ nhà cung cấp'))
  }
  return response.json()
}

export async function deleteUserLLMKey(id: string): Promise<void> {
  const response = await fetchWithAuth(`/llm-keys/${id}`, { method: 'DELETE' })
  if (!response.ok) throw new Error('Không thể xóa API key')
}

export async function fetchUsage(): Promise<UsageSummary> {
  const response = await fetchWithAuth('/usage/')
  if (!response.ok) throw new Error('Không thể tải mức sử dụng')
  return response.json()
}

const RAW_API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '')
const API_V1_URL = `${API_BASE_URL}/api/v1`
const IS_MOCK = import.meta.env.VITE_ENABLE_MOCK === 'true'

/**
 * Extract human-readable error from FastAPI response (handles 422 array details, strings, etc.)
 */
function extractApiErrorMessage(errorData: any, fallbackMessage: string): string {
  if (!errorData) return fallbackMessage
  if (typeof errorData.detail === 'string') return errorData.detail
  if (Array.isArray(errorData.detail)) {
    return errorData.detail
      .map((item: any) => {
        const field = item.loc ? item.loc[item.loc.length - 1] : 'Trường'
        return `${field}: ${item.msg}`
      })
      .join(', ')
  }
  if (errorData.message) return String(errorData.message)
  return fallbackMessage
}

/** Mã lỗi giới hạn do backend trả về (header X-Error-Code hoặc code của SSE event). */
export type ChatLimitCode =
  | 'daily_quota_exceeded'
  | 'rate_limit_exceeded'
  | 'too_many_streams'
  | 'budget_exceeded'

const LIMIT_NOTICES: Record<ChatLimitCode, string> = {
  daily_quota_exceeded:
    '**Bạn đã dùng hết lượt tin nhắn hôm nay.** Hạn mức được làm mới mỗi ngày. Thêm khóa API của riêng bạn trong Cài đặt để tăng hạn mức.',
  rate_limit_exceeded:
    '**Bạn đang gửi tin nhắn quá nhanh.** Vui lòng chờ một chút rồi thử lại.',
  too_many_streams:
    '**Bạn đang có quá nhiều phiên trò chuyện chạy đồng thời.** Hãy dừng một phiên hoặc thử lại sau.',
  budget_exceeded:
    '**Bạn đã dùng hết hạn mức token của nền tảng hôm nay.** Hạn mức được làm mới mỗi ngày. Thêm khóa API của riêng bạn trong Cài đặt để không bị tính vào hạn mức này.',
}

const TASK_BUDGET_NOTICE =
  '**Tác vụ này đã vượt hạn mức token cho phép.** Hãy chia nhỏ yêu cầu hoặc bắt đầu một cuộc trò chuyện mới.'

/** Lỗi giới hạn: nội dung thông báo được viết lại theo kiểu chatbot, không phải lỗi kỹ thuật. */
export class ChatLimitError extends Error {
  readonly code: ChatLimitCode
  constructor(code: ChatLimitCode, message: string) {
    super(message)
    this.name = 'ChatLimitError'
    this.code = code
  }
}

function isChatLimitCode(code: unknown): code is ChatLimitCode {
  return typeof code === 'string' && code in LIMIT_NOTICES
}

/** Thông báo hạn mức để hiển thị trong khung chat, hoặc null nếu lỗi không liên quan hạn mức. */
export function getLimitNotice(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null
  const code = (error as { code?: unknown }).code
  if (!isChatLimitCode(code)) return null
  if (code === 'budget_exceeded') {
    const reason = (error as { reason?: unknown }).reason
    return reason === 'task_budget' ? TASK_BUDGET_NOTICE : LIMIT_NOTICES.budget_exceeded
  }
  return LIMIT_NOTICES[code]
}

/**
 * Handle network error with clear actionable Vietnamese feedback
 */
function handleNetworkError(error: any): never {
  if (error instanceof TypeError && error.message.includes('fetch')) {
    throw new Error(
      `Không thể kết nối đến máy chủ Backend (${API_BASE_URL}). Vui lòng đảm bảo Backend đã khởi động`
    )
  }
  throw error
}

/**
 * Fetch wrapper with automatic Bearer token injection and 401 Auto-Refresh Token Interceptor
 */
export async function fetchWithAuth(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = endpoint.startsWith('http') ? endpoint : `${API_V1_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`

  const token = useAuthStore.getState().accessToken
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  }

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  try {
    let response = await fetch(url, {
      ...options,
      headers,
    })

    // Handle 401 Unauthorized: Attempt token refresh & retry once
    if (response.status === 401 && token) {
      const newToken = await useAuthStore.getState().refreshAuthToken()
      if (newToken) {
        headers['Authorization'] = `Bearer ${newToken}`
        response = await fetch(url, {
          ...options,
          headers,
        })
      } else {
        useAuthStore.getState().logout()
        useAuthStore.getState().openLoginModal()
      }
    }

    return response
  } catch (error) {
    return handleNetworkError(error)
  }
}

// -------------------------------------------------------------
// Authentication & User APIs
// -------------------------------------------------------------

export const authApi = {
  async login(credentials: LoginCredentials): Promise<TokenResponse> {
    if (IS_MOCK) {
      await new Promise((r) => setTimeout(r, 600))
      if (credentials.password === 'wrong') {
        throw new Error('Tài khoản hoặc mật khẩu không chính xác')
      }
      return createMockTokenResponse(credentials.identifier)
    }

    try {
      const response = await fetch(`${API_V1_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(extractApiErrorMessage(errorData, `Đăng nhập thất bại (${response.status})`))
      }

      return response.json()
    } catch (error) {
      return handleNetworkError(error)
    }
  },

  async register(data: RegisterData): Promise<UserProfile> {
    if (IS_MOCK) {
      await new Promise((r) => setTimeout(r, 700))
      return {
        id: `user-${Date.now()}`,
        email: data.email,
        username: data.username,
        full_name: data.full_name || data.username,
        avatar_url: data.avatar_url || null,
        is_active: true,
        created_at: new Date().toISOString(),
      }
    }

    try {
      const response = await fetch(`${API_V1_URL}/users/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: data.email,
          username: data.username,
          full_name: data.full_name || null,
          avatar_url: data.avatar_url || null,
          password: data.password,
          is_active: true,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(extractApiErrorMessage(errorData, `Đăng ký thất bại (${response.status})`))
      }

      return response.json()
    } catch (error) {
      return handleNetworkError(error)
    }
  },

  async refresh(refreshToken: string): Promise<TokenResponse> {
    if (IS_MOCK) {
      await new Promise((r) => setTimeout(r, 400))
      return createMockTokenResponse('demo_user')
    }

    try {
      const response = await fetch(`${API_V1_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(extractApiErrorMessage(errorData, 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.'))
      }

      return response.json()
    } catch (error) {
      return handleNetworkError(error)
    }
  },

  async getMe(): Promise<UserProfile> {
    if (IS_MOCK) {
      const current = useAuthStore.getState().user
      if (current) return current
      return createMockUserProfile('demo_user')
    }

    const response = await fetchWithAuth('/auth/me')
    if (!response.ok) {
      throw new Error(`Không thể lấy thông tin người dùng (${response.status})`)
    }
    return response.json()
  },
}

export const userApi = {
  async updateProfile(userId: string, data: UserUpdateRequest): Promise<UserProfile> {
    if (IS_MOCK) {
      await new Promise((r) => setTimeout(r, 500))
      const current = useAuthStore.getState().user
      return {
        ...current!,
        full_name: data.full_name !== undefined ? data.full_name : current?.full_name ?? null,
        avatar_url: data.avatar_url !== undefined ? data.avatar_url : current?.avatar_url ?? null,
        username: data.username || current?.username || 'user',
        email: data.email || current?.email || 'user@example.com',
        updated_at: new Date().toISOString(),
      }
    }

    const response = await fetchWithAuth(`/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(errorData, `Cập nhật hồ sơ thất bại (${response.status})`))
    }

    return response.json()
  },
}

// -------------------------------------------------------------
// Projects API
// -------------------------------------------------------------

export const projectApi = {
  async list(page = 1, pageSize = 50, name?: string): Promise<ProjectListResponse> {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    })
    if (name) params.append('name', name)

    const response = await fetchWithAuth(`/projects/?${params.toString()}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải danh sách dự án'))
    }
    return response.json()
  },

  async get(id: string): Promise<ProjectResponse> {
    const response = await fetchWithAuth(`/projects/${id}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải thông tin dự án'))
    }
    return response.json()
  },

  async create(data: ProjectCreateRequest): Promise<ProjectResponse> {
    const response = await fetchWithAuth('/projects/', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Tạo dự án thất bại'))
    }
    return response.json()
  },

  async update(id: string, data: ProjectUpdateRequest): Promise<ProjectResponse> {
    const response = await fetchWithAuth(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Cập nhật dự án thất bại'))
    }
    return response.json()
  },

  async delete(id: string): Promise<void> {
    const response = await fetchWithAuth(`/projects/${id}`, {
      method: 'DELETE',
    })
    if (!response.ok && response.status !== 204) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Xóa dự án thất bại'))
    }
  },
}

// -------------------------------------------------------------
// Documents & Ingestion API
// -------------------------------------------------------------

export const documentApi = {
  async list(projectId?: string, page = 1, pageSize = 50, fileName?: string): Promise<DocumentListResponse> {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    })
    if (projectId) params.append('project_id', projectId)
    if (fileName) params.append('file_name', fileName)

    const response = await fetchWithAuth(`/documents/?${params.toString()}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải danh sách tài liệu'))
    }
    return response.json()
  },

  async get(id: string): Promise<DocumentResponse> {
    const response = await fetchWithAuth(`/documents/${id}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể lấy thông tin tài liệu'))
    }
    return response.json()
  },

  async getPreview(id: string): Promise<DocumentPreviewResponse> {
    const response = await fetchWithAuth(`/documents/${id}/preview`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể xem trước nội dung tài liệu'))
    }
    return response.json()
  },

  async checkFilename(filename: string, projectId?: string): Promise<{ exists: boolean }> {
    const params = new URLSearchParams({ filename })
    if (projectId) params.append('project_id', projectId)

    const response = await fetchWithAuth(`/documents/check-filename?${params.toString()}`)
    if (!response.ok) {
      return { exists: false }
    }
    return response.json()
  },

  async listChunks(documentId: string, page = 1, pageSize = 50): Promise<DocumentChunkListResponse> {
    const params = new URLSearchParams({
      document_id: documentId,
      page: String(page),
      page_size: String(pageSize),
    })
    const response = await fetchWithAuth(`/document-chunks/?${params.toString()}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải danh sách chunks'))
    }
    return response.json()
  },

  async delete(id: string): Promise<void> {
    const response = await fetchWithAuth(`/documents/${id}`, {
      method: 'DELETE',
    })
    // 204 No Content or 404 (already deleted from DB) is considered successfully deleted
    if (!response.ok && response.status !== 204 && response.status !== 404) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Xóa tài liệu thất bại'))
    }
  },


  async batchDelete(documentIds: string[], hard = false): Promise<BatchDeleteResponse> {
    const response = await fetchWithAuth('/documents/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ document_ids: documentIds, hard }),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Xóa hàng loạt thất bại'))
    }
    return response.json()
  },
}

export const ingestionApi = {
  async upload(projectId: string, file: File, description?: string): Promise<DocumentUploadResponse> {
    const formData = new FormData()
    formData.append('project_id', projectId)
    formData.append('file', file)
    if (description) formData.append('description', description)

    const response = await fetchWithAuth('/ingestion/upload', {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, `Upload file ${file.name} thất bại`))
    }

    const json = await response.json()
    return json.data
  },

  async uploadBatch(projectId: string, files: File[]): Promise<BatchUploadResponse> {
    const formData = new FormData()
    formData.append('project_id', projectId)
    for (const f of files) {
      formData.append('files', f)
    }

    const response = await fetchWithAuth('/ingestion/upload-batch', {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Upload hàng loạt thất bại'))
    }

    return response.json()
  },

  async getStatus(taskId: string): Promise<IngestionTaskStatus> {
    const response = await fetchWithAuth(`/ingestion/status/${taskId}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể kiểm tra trạng thái ingestion'))
    }
    const json = await response.json()
    return json.data
  },

  async cancelTask(taskId: string): Promise<void> {
    await fetchWithAuth(`/ingestion/cancel/${taskId}`, {
      method: 'POST',
    })
  },

  async reindexDocument(documentId: string): Promise<ReindexResponse> {
    const response = await fetchWithAuth(`/ingestion/reindex/${documentId}`, {
      method: 'POST',
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Đồng bộ lại tài liệu thất bại'))
    }
    const json = await response.json()
    return json.data
  },

  async reindexProject(projectId: string): Promise<ReindexResponse> {
    const response = await fetchWithAuth(`/ingestion/reindex-project/${projectId}`, {
      method: 'POST',
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Đồng bộ lại toàn bộ dự án thất bại'))
    }
    const json = await response.json()
    return json.data
  },

  async getStats(projectId: string): Promise<ProjectIngestionStats> {
    const response = await fetchWithAuth(`/ingestion/stats/${projectId}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể lấy thống kê tri thức dự án'))
    }
    const json = await response.json()
    return json.data
  },

  subscribeToEvents(
    projectId: string,
    onEvent: (event: IngestionProgressEvent) => void,
    onError?: (error: Error) => void
  ): () => void {
    const abortController = new AbortController()

    const connect = async () => {
      const token = useAuthStore.getState().accessToken
      if (!token) return

      try {
        const url = `${API_V1_URL}/ingestion/events?project_id=${projectId}`
        const headers: Record<string, string> = {
          'Accept': 'text/event-stream',
          'Authorization': `Bearer ${token}`,
        }

        const response = await fetch(url, {
          headers,
          signal: abortController.signal,
        })

        if (!response.ok) {
          throw new Error(`SSE connection failed (${response.status})`)
        }

        const reader = response.body?.getReader()
        if (!reader) return

        const decoder = new TextDecoder()
        let buffer = ''

        while (!abortController.signal.aborted) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed || trimmed.startsWith(':')) continue

            if (trimmed.startsWith('data: ')) {
              const dataStr = trimmed.slice(6)
              try {
                const event: IngestionProgressEvent = JSON.parse(dataStr)
                onEvent(event)
              } catch {
                // Ignore parsing errors on non-json frames
              }
            }
          }
        }
      } catch (err: any) {
        if (abortController.signal.aborted) return
        onError?.(err instanceof Error ? err : new Error(String(err)))
      }
    }

    connect()

    return () => {
      abortController.abort()
    }
  },
}

export class SourcePreviewRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'SourcePreviewRequestError'
  }
}

export const sourcePreviewApi = {
  async getPage(citation: CitationSource, signal?: AbortSignal): Promise<Blob> {
    const pageIndex = citation.pageIndex ?? (citation.pageNumber ? citation.pageNumber - 1 : -1)
    if (
      !citation.documentId ||
      !/^[0-9a-f]{64}$/.test(citation.sourceDigest || '') ||
      !Number.isInteger(pageIndex) ||
      pageIndex < 0 ||
      (citation.pageNumber !== undefined && citation.pageNumber !== pageIndex + 1)
    ) {
      throw new SourcePreviewRequestError('Citation không có locator trang hợp lệ.', 400)
    }

    const params = new URLSearchParams({
      source_digest: citation.sourceDigest!,
      dpi: '144',
    })
    if (citation.crop) {
      if (
        citation.crop.length !== 4 ||
        citation.crop.some((coordinate) => !Number.isFinite(coordinate)) ||
        !(0 <= citation.crop[0] && citation.crop[0] < citation.crop[2] && citation.crop[2] <= 1) ||
        !(0 <= citation.crop[1] && citation.crop[1] < citation.crop[3] && citation.crop[3] <= 1)
      ) {
        throw new SourcePreviewRequestError('Citation có vùng xem trước không hợp lệ.', 400)
      }
      params.set('crop', citation.crop.join(','))
    }

    const response = await fetchWithAuth(
      `/source-preview/documents/${encodeURIComponent(citation.documentId)}/pages/${pageIndex}?${params}`,
      { method: 'GET', signal },
    )
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      const message = extractApiErrorMessage(errorData, 'Không thể tải trang tài liệu.')
      throw new SourcePreviewRequestError(message, response.status)
    }

    const mimeType = response.headers.get('content-type')?.split(';', 1)[0].trim()
    if (mimeType !== 'image/png' && mimeType !== 'image/jpeg') {
      throw new SourcePreviewRequestError('Máy chủ trả về định dạng xem trước không được hỗ trợ.', 502)
    }
    return response.blob()
  },
}


// -------------------------------------------------------------
// Chat Sessions & Messages API
// -------------------------------------------------------------

export const chatSessionApi = {
  async list(projectId?: string, page = 1, pageSize = 50): Promise<BackendChatSessionListResponse> {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    })
    if (projectId) params.append('project_id', projectId)

    const response = await fetchWithAuth(`/chat-sessions/?${params.toString()}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải danh sách phiên trò chuyện'))
    }
    return response.json()
  },

  async get(id: string): Promise<BackendChatSession> {
    const response = await fetchWithAuth(`/chat-sessions/${id}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải phiên trò chuyện'))
    }
    return response.json()
  },

  async create(projectId: string, title?: string): Promise<BackendChatSession> {
    const response = await fetchWithAuth('/chat-sessions/', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        title: title || 'Cuộc trò chuyện mới',
      }),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Tạo phiên trò chuyện thất bại'))
    }
    return response.json()
  },

  async update(id: string, title: string): Promise<BackendChatSession> {
    const response = await fetchWithAuth(`/chat-sessions/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ title }),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Đổi tên phiên trò chuyện thất bại'))
    }
    return response.json()
  },

  async setLlmKey(id: string, llmKeyId: string | null): Promise<BackendChatSession> {
    const response = await fetchWithAuth(`/chat-sessions/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ llm_key_id: llmKeyId }),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Chọn khóa API thất bại'))
    }
    return response.json()
  },

  async delete(id: string): Promise<void> {
    const response = await fetchWithAuth(`/chat-sessions/${id}`, {
      method: 'DELETE',
    })
    if (!response.ok && response.status !== 204) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Xóa phiên trò chuyện thất bại'))
    }
  },
}

export const chatMessageApi = {
  async list(sessionId: string, page = 1, pageSize = 100): Promise<{ items: BackendChatMessage[]; total: number }> {
    const params = new URLSearchParams({
      session_id: sessionId,
      page: String(page),
      page_size: String(pageSize),
    })
    const response = await fetchWithAuth(`/chat-messages/?${params.toString()}`)
    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, 'Không thể tải lịch sử tin nhắn'))
    }
    return response.json()
  },
}

// -------------------------------------------------------------
// Chat Streaming API
// -------------------------------------------------------------

/**
 * Send chat message and handle streaming updates with Bearer Token
 */
export async function streamChatMessage(
  messages: ChatMessage[],
  modelId: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
  sessionId?: string,
  parentId?: string,
  llmKeyId?: string | null,
  reasoningEffort?: string | null,
): Promise<void> {
  const completion = createStreamCompletion(callbacks.onDone)
  if (IS_MOCK) {
    return runMockStreamingEngine(
      messages,
      modelId,
      {
        ...callbacks,
        onDone: (...args) => {
          completion.messageDone(...args)
          completion.finish(signal?.aborted ? 'abort' : 'eof')
        },
      },
      signal,
    )
  }

  try {
    const token = useAuthStore.getState().accessToken
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    const lastUserMessage =
      [...messages].reverse().find((m) => m.role === 'user')?.content?.trim() ||
      messages[messages.length - 1]?.content?.trim() ||
      ''

    if (!lastUserMessage) {
      throw new Error('Nội dung tin nhắn không được để trống')
    }

    const targetSessionId = sessionId || '00000000-0000-0000-0000-000000000000'

    const response = await fetch(`${API_V1_URL}/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        session_id: targetSessionId,
        message: lastUserMessage,
        ...(parentId ? { parent_id: parentId } : {}),
        ...(llmKeyId ? { llm_key_id: llmKeyId } : {}),
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
        client_request_id: `req-${Date.now()}`,
      }),
      signal,
    }).catch(handleNetworkError)

    if (!response.ok) {
      if (response.status === 401) {
        useAuthStore.getState().openLoginModal()
        throw new Error('Vui lòng đăng nhập để gửi tin nhắn')
      }
      const errorCode = response.headers.get('X-Error-Code')
      if (isChatLimitCode(errorCode)) {
        throw new ChatLimitError(errorCode, LIMIT_NOTICES[errorCode])
      }
      const err = await response.json().catch(() => ({}))
      throw new Error(extractApiErrorMessage(err, `Lỗi gửi tin nhắn (${response.status})`))
    }

    if (!response.body) {
      throw new Error('Response body is null')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let currentEventName = ''
    let currentDataStr = ''
    let streamFailed = false

    const processSseFrame = (eventName: string, dataStr: string) => {
      if (!dataStr) return
      if (dataStr === '[DONE]') {
        return
      }

      try {
        const data = JSON.parse(dataStr)

        if (eventName === 'message.created' && typeof data.message_id === 'string') {
          callbacks.onMessageCreated?.(data.message_id)
          return
        }

        // 1. Error Event
        if (eventName === 'error' || data.event === 'error' || data.code === 'agent_failure' || data.code === 'cancelled') {
          streamFailed = true
          if (isChatLimitCode(data.code)) {
            const limitError = new ChatLimitError(
              data.code as ChatLimitCode,
              LIMIT_NOTICES[data.code as ChatLimitCode],
            )
            ;(limitError as { reason?: string }).reason = data.reason
            callbacks.onError?.(limitError)
            return
          }
          callbacks.onError?.(new Error(data.message || data.code || 'Lỗi xử lý từ hệ thống'))
          return
        }

        if (eventName === 'message.reset') {
          callbacks.onContentReset?.()
          return
        }

        // 2. Safe progress updates
        if (eventName === 'agent.plan' || eventName === 'agent.thinking') {
          if (typeof data.content === 'string' && data.content) {
            callbacks.onThinkingChunk?.(`${data.content}\n`)
          } else if (eventName === 'agent.plan' && data.status === 'started') {
            callbacks.onThinkingChunk?.('Đang phân tích câu hỏi và lập kế hoạch truy vấn...\n')
          } else if (eventName === 'agent.plan' && data.status === 'completed') {
            callbacks.onThinkingChunk?.('Đang tìm và đối chiếu tài liệu...\n')
          }
          return
        }

        // 3. Vector Retrieval / Search Visualizer Event
        if (eventName === 'agent.retrieval' || eventName === 'agent.search') {
          const sourceTitle = data.title || data.file_name || 'Tra cứu Qdrant'
          const outputSnippet = data.snippet || data.content || data.output || 'Đã đối soát khớp đoạn trích liên quan.'
          // Preview events arrive as soon as evidence is selected (before
          // citation validation): render a progress chip only, and let the
          // later validated citation event (same chunk-keyed step id)
          // replace it and register the citation.
          const isPreview = data.preview === true
          const firstLine = outputSnippet
            .split('\n')[0]
            .replace(/^#+\s*/, '')
            .replace(/[*_]/g, '')
            .trim()
            .slice(0, 64)
          const pageLabel = data.page_number ? `Trang ${data.page_number}` : sourceTitle
          const fullTitle = firstLine ? `${pageLabel} · ${firstLine}` : pageLabel

          callbacks.onStepUpdate?.({
            id: `step-retrieval-${data.chunk_id || data.evidence_id || data.id || Date.now()}`,
            title: fullTitle,
            type: 'search',
            output: outputSnippet,
            status: 'ok',
          })
          if (data.document_id && !isPreview) {
            callbacks.onCitation?.({
              index: Number.isInteger(data.evidence_index) && data.evidence_index > 0
                ? data.evidence_index
                : 1,
              documentId: data.document_id,
              evidenceId: data.evidence_id || data.id,
              chunkId: data.chunk_id,
              fileName: sourceTitle,
              pageNumber: data.page_number,
              pageIndex: data.page_index,
              crop: data.crop ?? null,
              previewUrl: data.preview_url,
              sourceDigest: data.source_digest,
              assetType: data.asset_type,
              score: data.score,
              snippet: data.snippet || data.content || '',
            })
          }
          return
        }

        // 4. Code Generation / Reasoner Event
        if (eventName === 'agent.code.delta') {
          if (typeof data.delta === 'string' && data.delta) callbacks.onCodeChunk?.(data.delta)
          return
        }

        if (eventName === 'agent.code') {
          const isDone = data.status === 'completed'
          callbacks.onStepUpdate?.({
            id: `step-code-${data.message_id || 'code'}`,
            title: 'Search-as-Code (Python Script)',
            type: 'terminal',
            output: data.status === 'started' ? '' : data.code || '',
            status: isDone ? 'ok' : 'running',
          })
          return
        }

        // 5. Sandbox Execution Output Event
        if (eventName === 'agent.sandbox_output' || eventName === 'agent.executing') {
          const stdoutText = data.stdout ? `STDOUT:\n${data.stdout}` : ''
          const stderrText = data.stderr ? `STDERR:\n${data.stderr}` : ''
          const combinedOutput = [stdoutText, stderrText].filter(Boolean).join('\n\n') || 'Thực thi thành công (Exit Code 0)'
          const exitCode = data.exit_code ?? 0
          const dur = data.duration_ms ? ` (${data.duration_ms}ms)` : ''

          callbacks.onStepUpdate?.({
            id: `step-exec-${data.message_id || 'exec'}`,
            title: `Thực thi Sandbox${dur}`,
            type: 'terminal',
            output: combinedOutput,
            status: exitCode === 0 ? 'ok' : 'error',
          })
          return
        }

        // 6. Debugging / Self-Correction Event
        if (eventName === 'agent.debugging' || eventName === 'agent.validating_citations') {
          const progress = eventName === 'agent.debugging'
            ? 'Đang điều chỉnh câu trả lời để bám sát nguồn...'
            : data.status === 'completed'
              ? 'Nguồn đã được đối chiếu; đang hoàn thiện câu trả lời...'
              : 'Đang đối chiếu câu trả lời với nguồn...'
          callbacks.onThinkingChunk?.(`\n${progress}\n`)
          return
        }

        // 7. Produced Files Event
        if (eventName === 'agent.produced_files' || data.produced_files) {
          const files = data.files || data.produced_files || []
          callbacks.onProducedFiles?.(files)
          return
        }

        // 8. Token Streaming: message.delta or delta
        if (eventName === 'message.delta' || eventName === 'delta' || (!eventName && data.content && !data.citations)) {
          const contentDelta: string = data.content ?? data.choices?.[0]?.delta?.content ?? ''

          if (contentDelta) {
            callbacks.onContentChunk?.(contentDelta)
          }
          return
        }

        // 9. Completion Event: message.done
        if (eventName === 'message.done' || data.event === 'message.done' || (data.content && data.citations !== undefined)) {
          if (typeof data.message_id === 'string') {
            callbacks.onMessageCreated?.(data.message_id)
          }
          callbacks.onThinkingDone?.()

          const stageTimingsMs: Record<string, number> = {}
          const rawStageTimings = data.stage_timings_ms
          if (rawStageTimings && typeof rawStageTimings === 'object' && !Array.isArray(rawStageTimings)) {
            for (const [stage, durationMs] of Object.entries(rawStageTimings)) {
              if (typeof durationMs === 'number' && Number.isFinite(durationMs)) {
                stageTimingsMs[stage] = durationMs
              }
            }
          }

          const stats: MessageStats = {
            durationMs: data.duration_ms,
            tokens: data.prompt_tokens && data.completion_tokens
              ? data.prompt_tokens + data.completion_tokens
              : data.total_tokens || 0,
            promptTokens: typeof data.prompt_tokens === 'number' ? data.prompt_tokens : undefined,
            tps: data.tps,
            stageTimingsMs: Object.keys(stageTimingsMs).length > 0 ? stageTimingsMs : undefined,
          }

          const rawCitations = data.citations || []
          const mappedCitations: CitationSource[] = rawCitations.map((c: any, idx: number) => ({
            index: Number.isInteger(c.evidence_index) && c.evidence_index > 0
              ? c.evidence_index
              : idx + 1,
            documentId: c.document_id || c.id || '',
            evidenceId: c.evidence_id,
            chunkId: c.chunk_id,
            fileName: c.title || c.file_name || `Nguồn [${idx + 1}]`,
            pageNumber: c.page_number || c.metadata?.page_number,
            pageIndex: c.page_index ?? c.metadata?.page_index,
            crop: c.crop ?? c.metadata?.crop ?? null,
            previewUrl: c.preview_url,
            sourceDigest: c.source_digest || c.metadata?.source_digest,
            assetType: c.asset_type || c.metadata?.asset_type,
            score: c.score,
            snippet: c.content || c.snippet || '',
          }))

          completion.messageDone(stats, mappedCitations, data.content, {
            isFallback: Boolean(data.is_fallback),
            executionMode: typeof data.execution_mode === 'string' ? data.execution_mode : undefined,
          })
          return
        }

        // Fallback for OpenAI direct stream
        if (data.choices?.[0]?.delta?.content) {
          callbacks.onContentChunk?.(data.choices[0].delta.content)
        } else if (data.content) {
          callbacks.onContentChunk?.(data.content)
        }
      } catch {
        // If string is raw text
        callbacks.onContentChunk?.(dataStr)
      }
    }

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) {
          if (currentDataStr) {
            processSseFrame(currentEventName, currentDataStr)
          }
          currentEventName = ''
          currentDataStr = ''
          continue
        }

        if (trimmed.startsWith(':')) continue

        if (trimmed.startsWith('event:')) {
          currentEventName = trimmed.slice(6).trim()
        } else if (trimmed.startsWith('data:')) {
          const d = trimmed.slice(5).trim()
          currentDataStr = currentDataStr ? `${currentDataStr}\n${d}` : d
        }
      }
    }

    if (currentDataStr) {
      processSseFrame(currentEventName, currentDataStr)
    }

    completion.finish(signal?.aborted ? 'abort' : streamFailed ? 'error' : 'eof')
  } catch (error: any) {
    if (signal?.aborted) return
    callbacks.onError?.(error instanceof Error ? error : new Error(String(error)))
  }
}

// -------------------------------------------------------------
// Mock Helpers
// -------------------------------------------------------------

function createMockUserProfile(identifier: string): UserProfile {
  const username = identifier.includes('@') ? identifier.split('@')[0] : identifier
  return {
    id: 'usr-9a8b7c6d-5e4f-3a2b-1c0d-e1f2a3b4c5d6',
    email: identifier.includes('@') ? identifier : `${identifier}@deepseek.chat`,
    username,
    full_name: username.charAt(0).toUpperCase() + username.slice(1),
    avatar_url: null,
    is_active: true,
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
    metadata_: { role: 'developer', tier: 'pro' },
  }
}

function createMockTokenResponse(identifier: string): TokenResponse {
  return {
    access_token: `mock_jwt_access_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    refresh_token: `mock_jwt_refresh_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    token_type: 'bearer',
    expires_in_seconds: 604800,
    refresh_expires_in_seconds: 2419200,
    user: createMockUserProfile(identifier),
  }
}

async function runMockStreamingEngine(
  messages: ChatMessage[],
  _modelId: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const lastUserMsg = messages[messages.length - 1]?.content || ''

  const thinkingSnippets = [
    `Phân tích câu hỏi: "${lastUserMsg.slice(0, 30)}..."\n`,
    "Truy vấn tài liệu nguồn trong dự án Qdrant...\n",
    "Trích xuất văn bản và bảng biểu tương thích...\n",
    "Xây dựng câu trả lời kèm trích dẫn chính xác (Citations)...\n",
  ]

  for (const snippet of thinkingSnippets) {
    if (signal?.aborted) return
    for (const char of snippet) {
      if (signal?.aborted) return
      callbacks.onThinkingChunk?.(char)
      await new Promise(r => setTimeout(r, 10))
    }
    await new Promise(r => setTimeout(r, 60))
  }
  const sampleStep: ToolStep = {
    id: 'step-rag',
    title: 'Vector Retrieval: Tìm thấy 3 đoạn văn bản liên quan trong Project',
    type: 'search',
    output: '✓ Document: Ke_hoach_kinh_doanh.pdf (Chunk #12, Score 0.94)\n✓ Document: Bao_cao_Q3.pdf (Chunk #4, Score 0.88)',
    status: 'ok',
  }
  callbacks.onStepUpdate?.(sampleStep)
  await new Promise(r => setTimeout(r, 150))

  const markdownResponse = `Dưới đây là câu trả lời được trích xuất từ tài liệu dự án của bạn:

### 1. Phân Tích Thông Tin
Dựa trên tài liệu bạn đã nạp vào **Dự án RAGFlash**, hệ thống đã tổng hợp được các thông tin quan trọng sau:

- **Nguồn tài liệu:** Đã đối soát chính xác với các chunks trong vector database.
- **Tốc độ xử lý:** 140 Tokens/s
- **Công thức tính toán liên quan:**
  $$RAG_{accuracy} = \\frac{\\text{Evidence Hits}}{\\text{Total Queries}} \\times 100\\%$$

### 2. Trích dẫn (Citations)
> [1] *Bao_cao_Q3.pdf - Trang 14, Đoạn 2:* Kế hoạch tăng trưởng đạt 125% so với cùng kỳ.

Bạn có thể tiếp tục hỏi thêm về các tài liệu khác trong dự án này!`

  for (let i = 0; i < markdownResponse.length; i += 2) {
    if (signal?.aborted) return
    const chunk = markdownResponse.slice(i, i + 2)
    callbacks.onContentChunk?.(chunk)
    await new Promise(r => setTimeout(r, 12))
  }

  callbacks.onThinkingDone?.()
  callbacks.onDone?.()
}
