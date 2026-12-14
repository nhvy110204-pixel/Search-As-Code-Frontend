import { create } from 'zustand'

/**
 * Browser network + retry state for in-context retry feedback.
 * `offline` tracks navigator online/offline events; `retryCount` tracks
 * in-flight backoff waits in the API layer (see services/api.ts). The
 * attempt/deadline fields let the active chat turn render a live
 * countdown ("Retrying in N seconds…") instead of a global error banner,
 * and `retryStartedAt` drives the continuously increasing elapsed-wait
 * shown while the retry is suspended waiting for the network (there is
 * no fixed retry instant to count down to in that phase).
 */
interface NetworkState {
  offline: boolean
  retryCount: number
  retryAttempt: number
  retryNextAt: number | null
  retryWaitingForOnline: boolean
  retryStartedAt: number | null
  setOffline: (offline: boolean) => void
  beginRetry: (info: { attempt: number; waitingForOnline: boolean }) => void
  scheduleRetry: (attempt: number, nextRetryAt: number, waitingForOnline?: boolean) => void
  endRetry: () => void
}

export const useNetworkStore = create<NetworkState>((set) => ({
  offline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
  retryCount: 0,
  retryAttempt: 0,
  retryNextAt: null,
  retryWaitingForOnline: false,
  retryStartedAt: null,
  setOffline: (offline) => set({ offline }),
  beginRetry: ({ attempt, waitingForOnline }) => set((state) => ({
    retryCount: state.retryCount + 1,
    retryAttempt: attempt,
    retryNextAt: null,
    retryWaitingForOnline: waitingForOnline,
    retryStartedAt: state.retryStartedAt ?? Date.now(),
  })),
  scheduleRetry: (attempt, nextRetryAt, waitingForOnline = false) => set({
    retryAttempt: attempt,
    retryNextAt: nextRetryAt,
    retryWaitingForOnline: waitingForOnline,
  }),
  endRetry: () => set((state) => {
    const retryCount = Math.max(0, state.retryCount - 1)
    return retryCount > 0
      ? { retryCount }
      : {
          retryCount,
          retryAttempt: 0,
          retryNextAt: null,
          retryWaitingForOnline: false,
          retryStartedAt: null,
        }
  }),
}))

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => useNetworkStore.getState().setOffline(false))
  window.addEventListener('offline', () => useNetworkStore.getState().setOffline(true))
}
