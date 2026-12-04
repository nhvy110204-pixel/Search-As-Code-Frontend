import { create } from 'zustand'
import type { CitationSource } from '@/types/chat'

export type RightPanelTab =
  | {
      id: string
      kind: 'pdf-page'
      title: string
      citation: CitationSource
    }
  | {
      id: string
      kind: 'code'
      title: string
      code: string
      language?: string
    }

interface RightPanelSessionState {
  isOpen: boolean
  isFullscreen: boolean
  tabs: RightPanelTab[]
  activeTabId: string | null
}

interface RightPanelState {
  bySession: Record<string, RightPanelSessionState>
  openPdfPage: (sessionId: string, citation: CitationSource) => void
  openCode: (sessionId: string, input: { id?: string; title: string; code: string; language?: string }) => void
  togglePanel: (sessionId: string) => void
  toggleFullscreen: (sessionId: string) => void
  selectTab: (sessionId: string, id: string) => void
  closeTab: (sessionId: string, id: string) => void
  closePanel: (sessionId: string) => void
}

const EMPTY_SESSION: RightPanelSessionState = {
  isOpen: false,
  isFullscreen: false,
  tabs: [],
  activeTabId: null,
}

function openTab(state: RightPanelSessionState, tab: RightPanelTab): RightPanelSessionState {
  const existingIndex = state.tabs.findIndex((item) => item.id === tab.id)
  const tabs = existingIndex < 0
    ? [...state.tabs, tab]
    : state.tabs.map((item) => item.id === tab.id ? tab : item)
  return { ...state, isOpen: true, tabs, activeTabId: tab.id }
}

export const useRightPanelStore = create<RightPanelState>((set) => ({
  bySession: {},

  openPdfPage: (sessionId, citation) => set((state) => {
    const pageIndex = citation.pageIndex ?? (citation.pageNumber ? citation.pageNumber - 1 : -1)
    const id = `pdf:${encodeURIComponent(citation.documentId)}:${pageIndex}:${citation.sourceDigest || ''}`
    const session = state.bySession[sessionId] ?? EMPTY_SESSION
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: openTab(session, {
          id,
          kind: 'pdf-page',
          title: citation.fileName || 'Tài liệu PDF',
          citation,
        }),
      },
    }
  }),

  openCode: (sessionId, { id, title, code, language }) => set((state) => {
    const tabId = id || `code:${encodeURIComponent(title)}`
    const session = state.bySession[sessionId] ?? EMPTY_SESSION
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: openTab(session, { id: tabId, kind: 'code', title, code, language }),
      },
    }
  }),

  togglePanel: (sessionId) => set((state) => {
    const session = state.bySession[sessionId] ?? EMPTY_SESSION
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: { ...session, isOpen: !session.isOpen },
      },
    }
  }),

  toggleFullscreen: (sessionId) => set((state) => {
    const session = state.bySession[sessionId] ?? EMPTY_SESSION
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: { ...session, isFullscreen: !session.isFullscreen },
      },
    }
  }),

  selectTab: (sessionId, id) => set((state) => {
    const session = state.bySession[sessionId]
    if (!session?.tabs.some((tab) => tab.id === id)) return {}
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: { ...session, isOpen: true, activeTabId: id },
      },
    }
  }),

  closeTab: (sessionId, id) => set((state) => {
    const session = state.bySession[sessionId]
    const index = session?.tabs.findIndex((tab) => tab.id === id) ?? -1
    if (!session || index < 0) return {}
    const tabs = session.tabs.filter((tab) => tab.id !== id)
    const activeTabId = session.activeTabId === id
      ? tabs[Math.min(index, tabs.length - 1)]?.id ?? null
      : session.activeTabId
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: { ...session, tabs, activeTabId },
      },
    }
  }),

  closePanel: (sessionId) => set((state) => {
    const session = state.bySession[sessionId]
    if (!session || !session.isOpen) return {}
    return {
      bySession: {
        ...state.bySession,
        [sessionId]: { ...session, isOpen: false },
      },
    }
  }),
}))
