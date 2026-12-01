import { useEffect, useState } from 'react'
import { createUserLLMKey, deleteUserLLMKey, listUserLLMKeys, setUserLLMKeyDefault } from '@/services/api'
import type { UserLLMKey } from '@/services/api'
import { Button, ProviderIcon, SelectDropdown } from '@/components/ui'
import { SettingsCard, SettingsSection } from '../SettingsPrimitives'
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
    <SettingsSection title="API key cá nhân" className={css.root}>
      <p className={css.description}>Khóa được mã hóa trên máy chủ; sau khi lưu chỉ hiển thị phần đuôi.</p>
      <SettingsCard className={css.card} style={{ padding: 0 }}>
      <form className={css.form} onSubmit={addKey}>
        <div className={css.fields}>
          <label>Tên gợi nhớ<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} /></label>
          <div className={css.providerField}>
            <span>Nhà cung cấp</span>
            <SelectDropdown
              ariaLabel="Nhà cung cấp"
              value={provider}
              onChange={(value) => setProvider(value as typeof provider)}
              variant="form"
              fullWidth
              options={[
                { value: 'openai', label: 'OpenAI', icon: <ProviderIcon provider="openai" /> },
                { value: 'anthropic', label: 'Anthropic', icon: <ProviderIcon provider="anthropic" /> },
                { value: 'google', label: 'Google Gemini', icon: <ProviderIcon provider="google" /> },
                { value: 'openai_compat', label: 'OpenAI tương thích', icon: <ProviderIcon provider="openai_compat" /> },
              ]}
            />
          </div>
          <label className={css.apiKeyField}>API key<input type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} /></label>
          {(provider === 'openai_compat' || provider === 'openai') && <label>Base URL tùy chọn<input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" /></label>}
          <label>Model{provider === 'anthropic' || provider === 'google' ? '' : ' tùy chọn'}<input value={model} onChange={(e) => setModel(e.target.value)} placeholder={provider === 'anthropic' ? 'claude-3-5-sonnet-latest' : provider === 'google' ? 'gemini-2.5-flash' : 'gpt-4o-mini'} /></label>
        </div>
        <div className={css.formFooter}>
          {error ? <p className={css.error} role="alert">{error}</p> : <span className={css.formHint}>Thông tin được lưu an toàn trong tài khoản của bạn.</span>}
          <Button type="submit" variant="primary" disabled={busy || !apiKey.trim() || ((provider === 'anthropic' || provider === 'google') && !model.trim())}>{busy ? 'Đang lưu…' : 'Lưu khóa'}</Button>
        </div>
      </form>
      {keys.length > 0 && <div className={css.list}>
        {keys.map((item) => (
          <div className={css.row} key={item.id}>
            <div>
              <strong>{item.label}</strong>
              <small>
                <span className={css.providerMeta}><ProviderIcon provider={item.provider} size={14} />{item.provider}</span>
                {' · '}{item.key_hint}{item.is_default ? ' · Mặc định' : ''}
              </small>
            </div>
            <div className={css.actions}>
              {!item.is_default && <Button size="sm" variant="outline" type="button" onClick={async () => { await setUserLLMKeyDefault(item.id, true); await refresh() }}>Đặt mặc định</Button>}
              <Button size="sm" variant="ghost" type="button" onClick={async () => { await deleteUserLLMKey(item.id); await refresh() }}>Xóa</Button>
            </div>
          </div>
        ))}
      </div>}
      </SettingsCard>
    </SettingsSection>
  )
}
