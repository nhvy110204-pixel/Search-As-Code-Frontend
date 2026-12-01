import { useEffect, useState } from 'react'
import { createUserLLMKey, deleteUserLLMKey, listUserLLMKeys, setUserLLMKeyDefault } from '@/services/api'
import type { UserLLMKey } from '@/services/api'
import css from './LLMKeysPanel.module.css'

export function LLMKeysPanel() {
  const [keys, setKeys] = useState<UserLLMKey[]>([])
  const [label, setLabel] = useState('OpenAI cá nhân')
  const [provider, setProvider] = useState<'openai' | 'openai_compat' | 'anthropic' | 'google'>('openai')
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = async () => setKeys(await listUserLLMKeys())
  useEffect(() => { void refresh().catch(() => setError('Không thể tải cấu hình API key.')) }, [])

  const addKey = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!apiKey.trim()) return
    setBusy(true)
    setError('')
    try {
      await createUserLLMKey({
        provider, label: label.trim() || provider, api_key: apiKey,
        base_url: provider === 'openai_compat' || provider === 'openai' ? baseUrl.trim() || undefined : undefined,
        default_model: model.trim() || undefined,
        is_default: keys.length === 0,
      })
      setApiKey('')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu API key.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={css.root} aria-label="API key cá nhân">
      <div className={css.heading}>
        <h4>API key cá nhân</h4>
        <p>Khóa được mã hóa ở máy chủ. Giao diện chỉ giữ khóa trong bộ nhớ khi bạn nhập và chỉ hiển thị phần đuôi.</p>
      </div>
      <form className={css.form} onSubmit={addKey}>
        <label>Tên gợi nhớ<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} /></label>
        <label>Nhà cung cấp<select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
          <option value="google">Google Gemini</option>
          <option value="openai_compat">OpenAI tương thích</option>
        </select></label>
        <label>API key<input type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} /></label>
        {(provider === 'openai_compat' || provider === 'openai') && <label>Base URL tùy chọn<input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" /></label>}
        <label>Model{provider === 'anthropic' || provider === 'google' ? '' : ' tùy chọn'}<input value={model} onChange={(e) => setModel(e.target.value)} placeholder={provider === 'anthropic' ? 'claude-3-5-sonnet-latest' : provider === 'google' ? 'gemini-2.5-flash' : 'gpt-4o-mini'} /></label>
        <button type="submit" disabled={busy || !apiKey.trim() || ((provider === 'anthropic' || provider === 'google') && !model.trim())}>{busy ? 'Đang lưu…' : 'Lưu khóa'}</button>
      </form>
      {error && <p className={css.error} role="alert">{error}</p>}
      <div className={css.list}>
        {keys.map((item) => (
          <div className={css.row} key={item.id}>
            <div><strong>{item.label}</strong><small>{item.provider} · {item.key_hint}{item.is_default ? ' · Mặc định' : ''}</small></div>
            <div className={css.actions}>
              {!item.is_default && <button type="button" onClick={async () => { await setUserLLMKeyDefault(item.id, true); await refresh() }}>Đặt mặc định</button>}
              <button type="button" onClick={async () => { await deleteUserLLMKey(item.id); await refresh() }}>Xóa</button>
            </div>
          </div>
        ))}
        {keys.length === 0 && <p className={css.empty}>Chưa có API key cá nhân.</p>}
      </div>
    </section>
  )
}
