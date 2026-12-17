import { create } from 'zustand'
import { listLlmProviders, type LlmProviderCatalog } from '@/services/api'

/**
 * Offline snapshot used only when the catalog endpoint is unreachable, so
 * the key forms and model pickers keep working. The backend catalog
 * (GET /llm-providers) is the source of truth once it loads.
 */
const FALLBACK_PROVIDERS: LlmProviderCatalog[] = [
  {
    id: 'openai', label: 'OpenAI', default_model: 'gpt-4o-mini', requires_model: false,
    supports_base_url: true, supports_reasoning_effort: false,
    api_keys_url: 'https://platform.openai.com/api-keys', model_placeholder: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
    efforts_by_model: {},
  },
  {
    id: 'anthropic', label: 'Anthropic', default_model: 'claude-3-5-sonnet-latest', requires_model: true,
    supports_base_url: false, supports_reasoning_effort: true,
    api_keys_url: 'https://console.anthropic.com/settings/keys', model_placeholder: 'claude-3-5-sonnet-latest',
    models: ['claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest', 'claude-sonnet-4-5'],
    efforts_by_model: {
      'claude-3-7-sonnet-latest': ['none', 'low', 'medium', 'high'],
      'claude-sonnet-4-5': ['none', 'low', 'medium', 'high'],
    },
  },
  {
    id: 'google', label: 'Google Gemini', default_model: 'gemini-2.5-flash', requires_model: true,
    supports_base_url: false, supports_reasoning_effort: true,
    api_keys_url: 'https://aistudio.google.com/apikey', model_placeholder: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    efforts_by_model: {
      'gemini-2.5-flash': ['none', 'low', 'medium', 'high'],
      'gemini-2.5-pro': ['minimal', 'low', 'medium', 'high'],
      'gemini-2.0-flash': ['low', 'medium', 'high'],
    },
  },
  {
    id: 'deepseek', label: 'DeepSeek', default_model: 'deepseek-chat', requires_model: true,
    supports_base_url: true, supports_reasoning_effort: true,
    api_keys_url: 'https://platform.deepseek.com/api_keys', model_placeholder: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    efforts_by_model: {
      'deepseek-reasoner': ['minimal', 'high'],
    },
  },
  {
    id: 'nvidia', label: 'NVIDIA NIM', default_model: 'meta/llama-3.3-70b-instruct', requires_model: true,
    supports_base_url: true, supports_reasoning_effort: false,
    api_keys_url: 'https://build.nvidia.com/settings/api-keys', model_placeholder: 'meta/llama-3.3-70b-instruct',
    models: [
      'meta/llama-3.3-70b-instruct',
      'meta/llama-3.1-405b-instruct',
      'meta/llama-3.1-8b-instruct',
      'nvidia/llama-3.1-nemotron-70b-instruct',
      'deepseek-ai/deepseek-r1',
      'qwen/qwen2.5-coder-32b-instruct',
      'mistralai/mistral-large-2-instruct',
    ],
    efforts_by_model: {},
  },
]

interface LlmCatalogStore {
  providers: LlmProviderCatalog[]
  loaded: boolean
  fetchProviders: () => Promise<void>
}

export const useLlmCatalogStore = create<LlmCatalogStore>((set, get) => ({
  providers: [],
  loaded: false,

  fetchProviders: async () => {
    if (get().loaded) return
    try {
      const providers = await listLlmProviders()
      set({ providers, loaded: true })
    } catch {
      set({ providers: FALLBACK_PROVIDERS, loaded: true })
    }
  },
}))
