import { useEffect, useState } from 'react'
import { Button, Modal, Pill, ProviderIcon, SelectDropdown, Tooltip } from '@/components/ui'
import type { UserLLMKey } from '@/services/api'
import { providerLabel } from '@/constants/providers'
import { useLlmKeysStore } from '@/store/useLlmKeysStore'
import { SettingsCard, SettingsSection } from '../SettingsPrimitives'
import css from './LLMKeysPanel.module.css'

type Provider = 'openai' | 'openai_compat' | 'anthropic' | 'google'

const PROVIDER_OPTIONS: { value: Provider; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'google', label: 'Google Gemini' },
  { value: 'openai_compat', label: 'OpenAI tương thích' },
]

const MODEL_PLACEHOLDER: Record<Provider, string> = {
  openai: 'gpt-4o-mini',
  openai_compat: 'tên model của nhà cung cấp',
  anthropic: 'claude-3-5-sonnet-latest',
  google: 'gemini-2.5-flash',
}

function requiresModel(provider: Provider) {
  return provider === 'anthropic' || provider === 'google'
}

function supportsBaseUrl(provider: Provider) {
  return provider === 'openai' || provider === 'openai_compat'
}

export function LLMKeysPanel() {
  const { keys, fetchKeys, addKey, editKey, removeKey, makeDefault } = useLlmKeysStore()
  const [label, setLabel] = useState('OpenAI cá nhân')
  const [provider, setProvider] = useState<Provider>('openai')
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editModel, setEditModel] = useState('')
  const [editBaseUrl, setEditBaseUrl] = useState('')
  const [editApiKey, setEditApiKey] = useState('')
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  const pendingDelete = keys.find((item) => item.id === pendingDeleteId) ?? null

  useEffect(() => { void fetchKeys() }, [fetchKeys])

  const addKeyForm = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!apiKey.trim()) return
    setBusy(true)
    setError('')
    try {
      await addKey({
        provider, label: label.trim() || provider, api_key: apiKey.trim(),
        base_url: supportsBaseUrl(provider) ? baseUrl.trim() || undefined : undefined,
        default_model: model.trim() || undefined,
        is_default: keys.length === 0,
      })
      setApiKey('')
      setModel('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu API key.')
    } finally {
      setBusy(false)
    }
  }

  const startEdit = (item: UserLLMKey) => {
    setEditingId(item.id)
    setEditLabel(item.label)
    setEditModel(item.default_model || '')
    setEditBaseUrl(item.base_url || '')
    setEditApiKey('')
    setError('')
  }

  const saveEdit = async (item: UserLLMKey) => {
    setBusy(true)
    setError('')
    try {
      const payload: Parameters<typeof editKey>[1] = {
        label: editLabel.trim() || item.label,
        default_model: editModel.trim() || null,
      }
      if (supportsBaseUrl(item.provider as Provider)) payload.base_url = editBaseUrl.trim() || null
      if (editApiKey.trim()) payload.api_key = editApiKey.trim()
      await editKey(item.id, payload)
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật API key.')
    } finally {
      setBusy(false)
    }
  }

  const toggleActive = async (item: UserLLMKey) => {
    setError('')
    try {
      await editKey(item.id, { is_active: !item.is_active })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái API key.')
    }
  }

  const makeDefaultKey = async (item: UserLLMKey) => {
    setError('')
    try {
      await makeDefault(item.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đặt khóa mặc định.')
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setBusy(true)
    setError('')
    try {
      await removeKey(pendingDelete.id)
      setPendingDeleteId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa API key.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsSection title="API key cá nhân (BYOK)" className={css.root}>
      <p className={css.description}>
        Khóa được mã hóa trên máy chủ; sau khi lưu chỉ hiển thị phần đuôi. Khi dùng khóa của bạn,
        hạn mức token của nền tảng không áp dụng cho các lượt trò chuyện đó.
      </p>
      <SettingsCard className={css.card} style={{ padding: 0 }}>
        <form className={css.form} onSubmit={addKeyForm}>
          <div className={css.fields}>
            <label>Tên gợi nhớ<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} /></label>
            <div className={css.providerField}>
              <span>Nhà cung cấp</span>
              <SelectDropdown
                ariaLabel="Nhà cung cấp"
                value={provider}
                onChange={(value) => setProvider(value as Provider)}
                variant="form"
                fullWidth
                options={PROVIDER_OPTIONS.map((option) => ({
                  value: option.value,
                  label: option.label,
                  icon: <ProviderIcon provider={option.value} />,
                }))}
              />
            </div>
            <label className={css.apiKeyField}>API key<input type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} /></label>
            {supportsBaseUrl(provider) && <label>Base URL tùy chọn<input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" /></label>}
            <label>Model{requiresModel(provider) ? '' : ' tùy chọn'}<input value={model} onChange={(e) => setModel(e.target.value)} placeholder={MODEL_PLACEHOLDER[provider]} /></label>
          </div>
          <div className={css.formFooter}>
            {error ? <p className={css.error} role="alert">{error}</p> : <span className={css.formHint}>Thông tin được lưu an toàn trong tài khoản của bạn.</span>}
            <Button type="submit" variant="primary" disabled={busy || !apiKey.trim() || (requiresModel(provider) && !model.trim())}>{busy ? 'Đang lưu…' : 'Lưu khóa'}</Button>
          </div>
        </form>
        {keys.length > 0 && <div className={css.list}>
          {keys.map((item) => (
            <div className={css.row} key={item.id}>
              <div className={css.rowMain}>
                <div className={css.rowTitle}>
                  <strong>{item.label}</strong>
                  {item.is_default && <Pill className={css.badge}>Mặc định</Pill>}
                  {!item.is_active && <Pill className={css.badgeMuted}>Đã tắt</Pill>}
                </div>
                <small>
                  <span className={css.providerMeta}><ProviderIcon provider={item.provider} size={14} />{providerLabel(item.provider)}</span>
                  {' · '}{item.key_hint}
                  {item.default_model ? ` · ${item.default_model}` : ''}
                  {item.base_url ? ` · ${item.base_url}` : ''}
                </small>
              </div>
              <div className={css.actions}>
                {!item.is_default && item.is_active && (
                  <Button size="sm" variant="outline" type="button" onClick={() => makeDefaultKey(item)}>Đặt mặc định</Button>
                )}
                <Tooltip label={item.is_active ? 'Tạm ngưng khóa này' : 'Kích hoạt lại khóa này'} delayMs={300}>
                  <Button size="sm" variant="ghost" type="button" onClick={() => toggleActive(item)}>
                    {item.is_active ? 'Tắt' : 'Bật'}
                  </Button>
                </Tooltip>
                <Button size="sm" variant="ghost" type="button" onClick={() => startEdit(item)}>Sửa</Button>
                <Button size="sm" variant="ghost" type="button" onClick={() => setPendingDeleteId(item.id)}>Xóa</Button>
              </div>
              {editingId === item.id && (
                <div className={css.editForm}>
                  <div className={css.editFields}>
                    <label>Tên<input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} maxLength={100} /></label>
                    <label>Model<input value={editModel} onChange={(e) => setEditModel(e.target.value)} placeholder={MODEL_PLACEHOLDER[item.provider as Provider]} /></label>
                    {supportsBaseUrl(item.provider as Provider) && (
                      <label>Base URL<input value={editBaseUrl} onChange={(e) => setEditBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" /></label>
                    )}
                    <label>API key mới (bỏ trống nếu không đổi)<input type="password" autoComplete="new-password" value={editApiKey} onChange={(e) => setEditApiKey(e.target.value)} /></label>
                  </div>
                  <div className={css.editActions}>
                    <Button size="sm" variant="ghost" type="button" onClick={() => setEditingId(null)}>Hủy</Button>
                    <Button size="sm" variant="primary" type="button" disabled={busy} onClick={() => saveEdit(item)}>Lưu thay đổi</Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>}
      </SettingsCard>

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDeleteId(null)}
        title="Xóa API key"
        closeLabel="Đóng"
        description={`Khóa "${pendingDelete?.label ?? ''}" sẽ bị xóa vĩnh viễn. Các phiên chat đang dùng khóa này sẽ trở về khóa nền tảng.`}
        footer={(
          <>
            <Button variant="ghost" type="button" onClick={() => setPendingDeleteId(null)}>Hủy</Button>
            <Button variant="primary" type="button" disabled={busy} onClick={confirmDelete}>Xóa khóa</Button>
          </>
        )}
      >
        <p className={css.modalHint}>Thao tác này không thể hoàn tác.</p>
      </Modal>
    </SettingsSection>
  )
}
