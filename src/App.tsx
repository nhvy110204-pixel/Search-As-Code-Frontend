import { AppFrame } from '@/components/layout/AppFrame'

export function App() {
  // No global connection banner: transient network retries are surfaced
  // in-context by the active chat turn (countdown), not as an error strip.
  return <AppFrame />
}

export default App
