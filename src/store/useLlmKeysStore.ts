import { create } from 'zustand'
import {
  createUserLLMKey,
  deleteUserLLMKey,
  fetchUsage,
  listUserLLMKeys,
  refreshDiscoveredUserLLMKey,
  updateUserLLMKey,
  type UsageSummary,
  type UserLLMKey,
} from '@/services/api'

interface LlmKeysStore {
  keys: UserLLMKey[]
  usage: UsageSummary | null
  isLoading: boolean
  error: string | null

  fetchKeys: () => Promise<void>
  fetchUsage: () => Promise<boolean>
  clearUsage: () => void
  addKey: (payload: {
    provider: string
    label: string
    api_key: string
    base_url?: string
    default_model?: string
    discovered_models?: string[]
  }) => Promise<void>
  editKey: (
    id: string,
    payload: {
      label?: string
      api_key?: string
      base_url?: string | null
      default_model?: string | null
      discovered_models?: string[]
      is_active?: boolean
    },
  ) => Promise<void>
  removeKey: (id: string) => Promise<void>
  /** Re-probe with the stored credential; returns the persisted model list. */
  refreshDiscovered: (id: string) => Promise<string[]>
}

export const useLlmKeysStore = create<LlmKeysStore>((set, get) => ({
  keys: [],
  usage: null,
  isLoading: false,
  error: null,

  fetchKeys: async () => {
    set({ isLoading: true, error: null })
    try {
      const keys = await listUserLLMKeys()
      set({ keys, isLoading: false })
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Không thể tải cấu hình API key.',
      })
    }
  },

  fetchUsage: async () => {
    try {
      set({ usage: await fetchUsage() })
      return true
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Không thể tải mức sử dụng.',
      })
      return false
    }
  },

  clearUsage: () => {
    set({ usage: null })
  },

  addKey: async (payload) => {
    await createUserLLMKey(payload)
    await get().fetchKeys()
    await get().fetchUsage()
  },

  editKey: async (id, payload) => {
    await updateUserLLMKey(id, payload)
    await get().fetchKeys()
    await get().fetchUsage()
  },

  removeKey: async (id) => {
    await deleteUserLLMKey(id)
    await get().fetchKeys()
    await get().fetchUsage()
  },

  refreshDiscovered: async (id) => {
    const updated = await refreshDiscoveredUserLLMKey(id)
    await get().fetchKeys()
    return updated.discovered_models ?? []
  },
}))
