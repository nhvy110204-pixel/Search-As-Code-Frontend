import { create } from 'zustand'
import type { AppSettings } from '@/types/chat'

interface SettingsStore extends AppSettings {
  isSettingsOpen: boolean
  activeSettingsTab: string
  /** Hide the modal content title (sub-pages that carry their own breadcrumb). */
  hideContentTitle: boolean

  // Actions
  openSettings: (tab?: string) => void
  closeSettings: () => void
  setSettingsTab: (tab: string) => void
  setTab: (tab: string) => void
  setHideContentTitle: (hidden: boolean) => void

  // Backward compatibility aliases
  isNewSettingsOpen?: boolean
  activeNewSettingsTab?: string
  openNewSettings: (tab?: string) => void
  closeNewSettings: () => void
  setNewSettingsTab: (tab: string) => void

  isHybridSettingsOpen?: boolean
  activeHybridTab?: string
  openHybridSettings: (tab?: string) => void
  closeHybridSettings: () => void
  setHybridTab: (tab: string) => void

  isNewHybridSettingsOpen?: boolean
  activeNewHybridTab?: string
  openNewHybridSettings: (tab?: string) => void
  closeNewHybridSettings: () => void
  setNewHybridTab: (tab: string) => void

  updateSettings: (partial: Partial<AppSettings>) => void
  resetToDefaults: () => void
}

const SETTINGS_STORAGE_KEY = 'chatbot_app_settings'

const defaultSettings: AppSettings = {
  apiKey: '',
  systemPrompt: 'Bạn là trợ lý AI thông minh, thân thiện và chính xác.',
  language: 'vi',
  enableWebSearch: true,
  enableCodeExecution: true,
  mcpServers: [
    { name: 'Filesystem Server', url: 'http://localhost:3001/mcp', enabled: true },
    { name: 'Web Fetch Server', url: 'http://localhost:3002/mcp', enabled: true },
  ],
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (raw) {
      const stored = JSON.parse(raw)
      // Migrate old locally stored provider keys to the server-side encrypted key vault.
      delete stored.apiKey
      const safeSettings = { ...defaultSettings, ...stored, apiKey: '' }
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(safeSettings))
      return safeSettings
    }
  } catch {}
  return defaultSettings
}

export const useSettingsStore = create<SettingsStore>((set) => {
  const initial = loadSettings()

  return {
    ...initial,
    isSettingsOpen: false,
    activeSettingsTab: 'general',
    isNewSettingsOpen: false,
    activeNewSettingsTab: 'chung',
    isHybridSettingsOpen: false,
    activeHybridTab: 'general',
    isNewHybridSettingsOpen: false,
    activeNewHybridTab: 'general',
    hideContentTitle: false,

    openSettings: (tab = 'general') => set({ isSettingsOpen: true, activeSettingsTab: tab }),
    closeSettings: () => set({ isSettingsOpen: false, hideContentTitle: false }),
    setHideContentTitle: (hidden) => set({ hideContentTitle: hidden }),
    setSettingsTab: (tab) => set({ activeSettingsTab: tab }),
    setTab: (tab) => set({ activeSettingsTab: tab }),

    // Aliases forwarding to the unified settings modal
    openNewSettings: (tab = 'general') => set({ isSettingsOpen: true, activeSettingsTab: tab }),
    closeNewSettings: () => set({ isSettingsOpen: false }),
    setNewSettingsTab: (tab) => set({ activeSettingsTab: tab }),

    openHybridSettings: (tab = 'general') => set({ isSettingsOpen: true, activeSettingsTab: tab }),
    closeHybridSettings: () => set({ isSettingsOpen: false }),
    setHybridTab: (tab) => set({ activeSettingsTab: tab }),

    openNewHybridSettings: (tab = 'general') => set({ isSettingsOpen: true, activeSettingsTab: tab }),
    closeNewHybridSettings: () => set({ isSettingsOpen: false }),
    setNewHybridTab: (tab) => set({ activeSettingsTab: tab }),

    updateSettings: (partial) => {
      set((state) => {
        const next = { ...state, ...partial, apiKey: '' }
        const toSave: AppSettings = {
          apiKey: '',
          systemPrompt: next.systemPrompt,
          language: next.language,
          enableWebSearch: next.enableWebSearch,
          enableCodeExecution: next.enableCodeExecution,
          mcpServers: next.mcpServers,
        }
        try {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(toSave))
        } catch {}
        return next
      })
    },

    resetToDefaults: () => {
      try {
        localStorage.removeItem(SETTINGS_STORAGE_KEY)
      } catch {}
      set({ ...defaultSettings })
    },
  }
})
