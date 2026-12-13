import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Button, Modal, ProviderIcon, SelectDropdown, Switch,
  IconCheckOutline16, IconChevronLeftOutline14, IconEditOutline16, IconEyeOffOutline16,
  IconEyeOutline16, IconLinkOutline16, IconPlusOutline16, IconRefreshOutline16,
  IconSearchOutline16, IconTrashOutline16,
} from '@/components/ui'
import { fetchProviderModels } from '@/services/api'
import type { UserLLMKey } from '@/services/api'
import { providerLabel } from '@/constants/providers'
import { useLlmKeysStore } from '@/store/useLlmKeysStore'
import { useLlmCatalogStore } from '@/store/useLlmCatalogStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { SettingsCard, SettingsSection } from '../SettingsPrimitives'
import css from './LLMKeysPanel.module.css'

/** Provider ids come from the backend catalog (GET /llm-providers). */
type Provider = string

/*
 * Live-discovery cache: models fetched for a typed credential are kept
 * per provider + credential fingerprint so reopening the form (or a later
 * session) restores them instead of losing the result. Only a SHA-256
 * hash of the key is stored — never the key itself.
 */
const DISCOVERY_CACHE_STORAGE_KEY = 'llm-discovered-models:v1'

interface DiscoveryCacheEntry {
  models: string[]
  fetchedAt: number
}

function readDiscoveryCache(): Record<string, DiscoveryCacheEntry> {
  try {
    const raw = localStorage.getItem(DISCOVERY_CACHE_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

async function hashApiKey(apiKey: string): Promise<string> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(apiKey))
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    // Non-secure-context fallback; cache keying only, never sent anywhere.
    let hash = 0x811c9dc5
    for (const ch of apiKey) {
      hash ^= ch.charCodeAt(0)
      hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return `fnv${hash.toString(16)}`
  }
}

async function loadDiscoveredModels(provider: string, apiKey: string): Promise<DiscoveryCacheEntry | null> {
  const key = `${provider}:${await hashApiKey(apiKey.trim())}`
  return readDiscoveryCache()[key] ?? null
}

async function saveDiscoveredModels(provider: string, apiKey: string, models: string[]): Promise<void> {
  try {
    const key = `${provider}:${await hashApiKey(apiKey.trim())}`
    const cache = readDiscoveryCache()
    cache[key] = { models, fetchedAt: Date.now() }
    localStorage.setItem(DISCOVERY_CACHE_STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // Cache is best-effort; a full/blocked storage must not break the form.
  }
}

export function LLMKeysPanel() {
  const { keys, fetchKeys, addKey, editKey, removeKey, refreshDiscovered } = useLlmKeysStore()
  const catalogProviders = useLlmCatalogStore((state) => state.providers)
  const fetchCatalog = useLlmCatalogStore((state) => state.fetchProviders)
  const catalogById = useMemo(
    () => new Map(catalogProviders.map((p) => [p.id, p])),
    [catalogProviders],
  )
  const providerOptions = catalogProviders.map((p) => ({ value: p.id, label: p.label }))
  const requiresModel = (providerId: string) => catalogById.get(providerId)?.requires_model ?? false
  const supportsBaseUrl = (providerId: string) => catalogById.get(providerId)?.supports_base_url ?? false
  const [label, setLabel] = useState('OpenAI cá nhân')
  const [provider, setProvider] = useState<Provider>('openai')
  const activeProviderCatalog = catalogById.get(provider)
  const [apiKey, setApiKey] = useState('')
  const [selectedModels, setSelectedModels] = useState<ReadonlySet<string>>(new Set())
  const [modelSearch, setModelSearch] = useState('')
  const [showApiKey, setShowApiKey] = useState(false)
  const [providerQuery, setProviderQuery] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Live ids returned for the typed key (provider order preserved, merged
  // ahead of the static catalog below); cleared whenever key/provider change
  // so a stale "Khóa hợp lệ" never outlives the credential it verified.
  const [liveModels, setLiveModels] = useState<string[]>([])
  const [discoveryBusy, setDiscoveryBusy] = useState(false)
  const [discoveryError, setDiscoveryError] = useState('')
  const [discoverySuccess, setDiscoverySuccess] = useState('')
  // Explicit connection test for the typed credential (separate from the
  // model-list fetch, same discovery endpoint underneath).
  const [testBusy, setTestBusy] = useState(false)
  const [testOkMsg, setTestOkMsg] = useState('')
  const [testErrMsg, setTestErrMsg] = useState('')
  // null = follow the default: expanded only while there are no keys yet.
  const [showAddForm, setShowAddForm] = useState<boolean | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editModel, setEditModel] = useState('')
  const [editBaseUrl, setEditBaseUrl] = useState('')
  const [editApiKey, setEditApiKey] = useState('')
  const [showEditApiKey, setShowEditApiKey] = useState(false)
  const editingItem = editingId ? keys.find((item) => item.id === editingId) ?? null : null
  const editOpen = editingItem !== null
  // Edit-page model picker state (single-select mirror of the add form's).
  const [editModelQuery, setEditModelQuery] = useState('')
  const [editLiveModels, setEditLiveModels] = useState<string[]>([])
  const [editFetchBusy, setEditFetchBusy] = useState(false)
  const [editFetchError, setEditFetchError] = useState('')
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  const pendingDelete = keys.find((item) => item.id === pendingDeleteId) ?? null
  const formOpen = showAddForm ?? keys.length === 0
  const providerCount = useMemo(
    () => new Set(keys.map((key) => key.provider)).size,
    [keys],
  )
  const visibleProviders = providerOptions.filter((option) =>
    option.label.toLowerCase().includes(providerQuery.trim().toLowerCase()),
  )

  useEffect(() => { void fetchKeys(); void fetchCatalog() }, [fetchKeys, fetchCatalog])

  // The add sub-page carries its own breadcrumb, so the modal-level
  // "API Keys" title is hidden while it is open (and restored on exit).
  const setHideContentTitle = useSettingsStore((state) => state.setHideContentTitle)
  useEffect(() => {
    setHideContentTitle(formOpen || editOpen)
  }, [formOpen, editOpen, setHideContentTitle])
  useEffect(() => () => setHideContentTitle(false), [setHideContentTitle])

  const pickProvider = (next: Provider) => {
    // Keep the auto-generated memo name in sync with the provider until the
    // user types a custom one.
    if (label === `${providerLabel(provider)} cá nhân`) {
      setLabel(`${providerLabel(next)} cá nhân`)
    }
    setProvider(next)
    setSelectedModels(new Set())
    setModelSearch('')
    setLiveModels([])
    setDiscoveryError('')
    setDiscoverySuccess('')
    setTestOkMsg('')
    setTestErrMsg('')
  }

  const handleApiKeyChange = (next: string) => {
    setApiKey(next)
    setDiscoveryError('')
    setDiscoverySuccess('')
    setTestOkMsg('')
    setTestErrMsg('')
    setLiveModels([])
  }

  // "Lấy danh sách model" doubles as a key check: the provider only returns
  // its list to a valid credential, so success also verifies the typed key.
  // The button stays clickable without a key so the requirement is explained
  // inline (and the key field focused) instead of a silent disabled state.
  const focusApiKeyInput = () => {
    document.getElementById('llm-api-key-input')?.focus()
  }

  const fetchLiveModels = async () => {
    if (!apiKey.trim()) {
      setDiscoveryError('Hãy nhập API key trước khi lấy danh sách model.')
      setDiscoverySuccess('')
      focusApiKeyInput()
      return
    }
    setDiscoveryBusy(true)
    setDiscoveryError('')
    setDiscoverySuccess('')
    try {
      const result = await fetchProviderModels({ provider, api_key: apiKey.trim() })
      setLiveModels(result.models)
      void saveDiscoveredModels(provider, apiKey, result.models)
      setDiscoverySuccess(`Khóa hợp lệ, tải được ${result.models.length} model`)
    } catch (err) {
      setDiscoveryError(err instanceof Error ? err.message : 'Không thể lấy danh sách model từ nhà cung cấp.')
    } finally {
      setDiscoveryBusy(false)
    }
  }

  // Test connection: the discovery endpoint authenticates against the
  // provider's model list, so a success proves reachability + credential.
  // The returned ids are reused as the live suggestion list.
  const testConnection = async () => {
    if (!apiKey.trim()) {
      setTestErrMsg('Hãy nhập API key trước khi kiểm tra kết nối.')
      setTestOkMsg('')
      focusApiKeyInput()
      return
    }
    setTestBusy(true)
    setTestErrMsg('')
    setTestOkMsg('')
    const started = performance.now()
    try {
      const result = await fetchProviderModels({ provider, api_key: apiKey.trim() })
      setLiveModels(result.models)
      void saveDiscoveredModels(provider, apiKey, result.models)
      setTestOkMsg(
        `Kết nối thành công (${Math.round(performance.now() - started)} ms) · tải được ${result.models.length} model`,
      )
    } catch (err) {
      setTestErrMsg(err instanceof Error ? err.message : 'Không thể kết nối tới nhà cung cấp.')
    } finally {
      setTestBusy(false)
    }
  }

  // Restore previously fetched models for this exact credential: the cache
  // is keyed by provider + key fingerprint, so a changed key misses cleanly.
  useEffect(() => {
    const key = apiKey.trim()
    if (!key) return
    let cancelled = false
    void loadDiscoveredModels(provider, key).then((entry) => {
      if (cancelled || !entry) return
      setLiveModels(entry.models)
      setDiscoverySuccess(`Đã dùng danh sách model đã tải trước đó (${entry.models.length} model)`)
    })
    return () => { cancelled = true }
  }, [apiKey, provider])

  useEffect(() => {
    const key = editApiKey.trim()
    if (!key || !editingItem) return
    let cancelled = false
    void loadDiscoveredModels(editingItem.provider, key).then((entry) => {
      if (cancelled || !entry) return
      setEditLiveModels(entry.models)
    })
    return () => { cancelled = true }
  }, [editApiKey, editingItem])

  const addKeyForm = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!apiKey.trim()) return
    setBusy(true)
    setError('')
    try {
      // One key entry per selected model (same credential); with nothing
      // selected, a single entry using the provider's default model.
      const modelsToCreate: (string | undefined)[] = selectedModels.size > 0
        ? [...selectedModels]
        : modelSuggestions.length === 0 && modelSearch.trim()
          ? [modelSearch.trim()]
          : [undefined]
      for (let i = 0; i < modelsToCreate.length; i += 1) {
        await addKey({
          provider, label: label.trim() || provider, api_key: apiKey.trim(),
          default_model: modelsToCreate[i],
          discovered_models: liveModels.length > 0 ? liveModels : undefined,
        })
      }
      setApiKey('')
      setSelectedModels(new Set())
      setModelSearch('')
      setLiveModels([])
      setDiscoveryError('')
      setDiscoverySuccess('')
      setShowAddForm(false)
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
    setShowEditApiKey(false)
    setEditModelQuery('')
    setEditLiveModels(item.discovered_models ?? [])
    setEditFetchError('')
    setError('')
  }

  const fetchEditLiveModels = async () => {
    if (!editingItem) return
    setEditFetchBusy(true)
    setEditFetchError('')
    try {
      if (editApiKey.trim()) {
        // New credential typed: probe it directly (draft key, not yet saved).
        const result = await fetchProviderModels({
          provider: editingItem.provider,
          api_key: editApiKey.trim(),
        })
        setEditLiveModels(result.models)
        void saveDiscoveredModels(editingItem.provider, editApiKey, result.models)
      } else {
        // No new key: refresh server-side with the stored credential; the
        // backend persists the result on the key record.
        const models = await refreshDiscovered(editingItem.id)
        setEditLiveModels(models)
      }
    } catch (err) {
      setEditFetchError(err instanceof Error ? err.message : 'Không thể lấy danh sách model từ nhà cung cấp.')
    } finally {
      setEditFetchBusy(false)
    }
  }

  const saveEdit = async (item: UserLLMKey) => {
    setBusy(true)
    setError('')
    try {
      const payload: Parameters<typeof editKey>[1] = {
        label: editLabel.trim() || item.label,
        default_model: editModel.trim() || null,
        discovered_models: editLiveModels,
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

  const toggleActive = async (item: UserLLMKey, active: boolean) => {
    setError('')
    try {
      await editKey(item.id, { is_active: active })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái API key.')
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

  const passwordField = (
    value: string,
    onChange: (next: string) => void,
    visible: boolean,
    onToggleVisible: () => void,
    placeholder: string,
    trailing?: ReactNode,
    inputId?: string,
  ) => (
    <span className={css.passwordWrap + (trailing ? ' ' + css.passwordWrapHasTrailing : '')}>
      <input
        id={inputId}
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {trailing}
      <button
        type="button"
        className={css.eyeButton}
        aria-label={visible ? 'Ẩn API key' : 'Hiện API key'}
        onClick={onToggleVisible}
      >
        {visible ? <IconEyeOffOutline16 size={16} /> : <IconEyeOutline16 size={16} />}
      </button>
    </span>
  )

  const testConnectionButton = (
    <button
      type="button"
      className={css.testButton}
      disabled={testBusy}
      onClick={() => void testConnection()}
      aria-label="Kiểm tra kết nối"
    >
      {testBusy ? <IconRefreshOutline16 size={16} spin /> : <IconLinkOutline16 size={16} />}
    </button>
  )

  const keyUrl = activeProviderCatalog?.api_keys_url ?? undefined

  // Typed-key live ids first, then models already fetched for this
  // provider's saved keys (persisted server-side per credential), then the
  // static catalog; deduped so a model is not offered twice.
  const providerDiscoveredModels = keys
    .filter((item) => item.provider === provider)
    .flatMap((item) => item.discovered_models ?? [])
  const modelSuggestions = [...new Set([...liveModels, ...providerDiscoveredModels, ...(activeProviderCatalog?.models ?? [])])]
  const modelQuery = modelSearch.trim()
  const filteredSuggestions = modelSuggestions.filter((suggestion) =>
    suggestion.toLowerCase().includes(modelQuery.toLowerCase()),
  )
  const showCustomModel = modelQuery !== ''
    && !modelSuggestions.some((suggestion) => suggestion.toLowerCase() === modelQuery.toLowerCase())

  const addForm = (
    <form className={css.addForm} onSubmit={addKeyForm}>
      <div className={css.formRow}>
        <div className={css.formText}>
          <span className={css.formLabel}>Nhà cung cấp</span>
          <span className={css.formHelp}>Dùng model của bạn với khóa riêng.</span>
        </div>
        <SelectDropdown
          ariaLabel="Nhà cung cấp"
          value={provider}
          onChange={(value) => pickProvider(value as Provider)}
          variant="form"
          fullWidth
          options={providerOptions.map((option) => ({
            value: option.value,
            label: option.label,
            icon: <ProviderIcon provider={option.value} />,
          }))}
        />
      </div>
      <div className={css.formRow}>
        <div className={css.formText}>
          <span className={css.formLabel}>Tên gợi nhớ</span>
          <span className={css.formHelp}>Để phân biệt khi bạn có nhiều khóa.</span>
        </div>
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} />
      </div>
      <div className={css.formRow}>
        <div className={css.formText}>
          <span className={css.formLabel}>API key</span>
          <span className={css.formHelp}>
            Được lưu mã hoá trên máy chủ.
            {keyUrl && (
              <>
                {' '}
                <a className={css.inlineLink} href={keyUrl} target="_blank" rel="noreferrer">
                  Lấy API key ↗
                </a>
              </>
            )}
          </span>
          {testErrMsg && <span className={css.error} role="alert">{testErrMsg}</span>}
          {testOkMsg && (
            <span
              style={{ color: 'var(--dsw-alias-state-success-primary, #22c55e)', fontSize: 12.5 }}
              role="status"
            >
              {testOkMsg}
            </span>
          )}
        </div>
        {passwordField(apiKey, handleApiKeyChange, showApiKey, () => setShowApiKey((v) => !v), 'Nhập API key', testConnectionButton, 'llm-api-key-input')}
      </div>
      <div className={css.formRowBlock}>
        <div className={css.formText}>
          <span className={css.formLabel}>Model{requiresModel(provider) ? '' : ' tùy chọn'}</span>
          <span className={css.formHelp}>
            {selectedModels.size > 0
              ? `Đã chọn ${selectedModels.size} model`
              : requiresModel(provider)
                ? 'Bắt buộc chọn ít nhất một model với nhà cung cấp này.'
                : 'Để trống để dùng model mặc định của nhà cung cấp.'}
          </span>
        </div>
        <div className={css.modelControls}>
          <span className={css.modelSearch}>
            <span className={css.modelSearchIcon} aria-hidden="true">
              <IconSearchOutline16 size={15} />
            </span>
            <input
              className={css.modelSearchInput}
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder={modelSuggestions.length > 0 ? `Tìm trong ${modelSuggestions.length} models` : (activeProviderCatalog?.model_placeholder ?? '')}
              aria-label="Tìm model"
            />
          </span>
          <span className={css.modelActions}>
            {/* No Tooltip here: its portal inflated the settings scroll area (see footer scroll bug). aria-label carries the name. */}
            <button
              type="button"
              className={css.modelActionIcon}
              disabled={discoveryBusy}
              onClick={() => void fetchLiveModels()}
              aria-label="Lấy danh sách model từ nhà cung cấp (cần nhập API key)"
            >
              <IconRefreshOutline16 size={15} spin={discoveryBusy} />
            </button>
            {modelSuggestions.length > 0 && (
              <>
                <button
                  type="button"
                  className={css.modelAction}
                  disabled={filteredSuggestions.length === 0}
                  onClick={() => setSelectedModels((prev) => new Set([...prev, ...filteredSuggestions]))}
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  className={css.modelAction}
                  disabled={selectedModels.size === 0}
                  onClick={() => setSelectedModels(new Set())}
                >
                  Xóa
                </button>
              </>
            )}
          </span>
        </div>
        {discoveryBusy && (
          <p className={css.formHelp} role="status">Đang truy vấn nhà cung cấp để lấy danh sách model…</p>
        )}
        {discoveryError && <p className={css.error} role="alert">{discoveryError}</p>}
        {discoverySuccess && (
          <p
            style={{ margin: 0, color: 'var(--dsw-alias-state-success-primary, #22c55e)', fontSize: 12.5 }}
            role="status"
          >
            {discoverySuccess}
          </p>
        )}
        {modelSuggestions.length > 0 && (
          <div className={css.modelCard}>
            <div className={css.modelList} role="listbox" aria-label="Danh sách model">
              {filteredSuggestions.map((suggestion) => {
                const selected = selectedModels.has(suggestion)
                return (
                  <button
                    key={suggestion}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={css.modelRow + (selected ? ' ' + css.modelRowSelected : '')}
                    onClick={() => setSelectedModels((prev) => {
                      const next = new Set(prev)
                      if (next.has(suggestion)) next.delete(suggestion)
                      else next.add(suggestion)
                      return next
                    })}
                  >
                    <span className={css.modelCheck} aria-hidden="true">
                      {selected && <IconCheckOutline16 size={12} />}
                    </span>
                    <span>{suggestion}</span>
                  </button>
                )
              })}
              {showCustomModel && (
                <button
                  type="button"
                  role="option"
                  aria-selected={selectedModels.has(modelQuery)}
                  className={css.modelRow + (selectedModels.has(modelQuery) ? ' ' + css.modelRowSelected : '')}
                  onClick={() => setSelectedModels((prev) => {
                    const next = new Set(prev)
                    if (next.has(modelQuery)) next.delete(modelQuery)
                    else next.add(modelQuery)
                    return next
                  })}
                >
                  <span className={css.modelCheck} aria-hidden="true">
                    {selectedModels.has(modelQuery) && <IconCheckOutline16 size={12} />}
                  </span>
                  <span>Dùng “{modelQuery}”</span>
                </button>
              )}
              {filteredSuggestions.length === 0 && !showCustomModel && (
                <div className={css.modelEmpty}>Không có model phù hợp</div>
              )}
            </div>
          </div>
        )}
      </div>
      {error && <p className={css.error} role="alert">{error}</p>}
      <div className={css.addFooter}>
        {keys.length > 0 && (
          <Button size="sm" variant="ghost" type="button" onClick={() => setShowAddForm(false)}>Hủy</Button>
        )}
        <Button size="sm" type="submit" variant="primary" disabled={busy || !apiKey.trim() || (requiresModel(provider) && selectedModels.size === 0)}>
          {busy ? 'Đang lưu…' : selectedModels.size > 1 ? `Thêm ${selectedModels.size} khóa` : 'Thêm khóa'}
        </Button>
      </div>
    </form>
  )

  // Edit sub-page: same layout and styles as the add form (own page reached
  // from the row's edit action instead of an inline panel expansion).
  const editModelSuggestions = editingItem
    ? [...new Set([...editLiveModels, ...(catalogById.get(editingItem.provider)?.models ?? [])])]
    : []
  const editFilteredSuggestions = editModelSuggestions.filter((suggestion) =>
    suggestion.toLowerCase().includes(editModelQuery.trim().toLowerCase()),
  )
  const editShowCustomModel = editModelQuery.trim() !== ''
    && !editModelSuggestions.some((suggestion) => suggestion.toLowerCase() === editModelQuery.trim().toLowerCase())

  const editForm = editingItem ? (
    <form
      className={css.addForm}
      onSubmit={(event) => {
        event.preventDefault()
        void saveEdit(editingItem)
      }}
    >
      <div className={css.formRow}>
        <div className={css.formText}>
          <span className={css.formLabel}>Tên gợi nhớ</span>
          <span className={css.formHelp}>Để phân biệt khi bạn có nhiều khóa.</span>
        </div>
        <input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} maxLength={100} />
      </div>
      <div className={css.formRow}>
        <div className={css.formText}>
          <span className={css.formLabel}>API key mới</span>
          <span className={css.formHelp}>Bỏ trống nếu không đổi khóa.</span>
        </div>
        {passwordField(editApiKey, (next) => { setEditApiKey(next); setEditLiveModels([]); setEditFetchError('') }, showEditApiKey, () => setShowEditApiKey((v) => !v), 'Để trống nếu không đổi', undefined, 'llm-edit-api-key-input')}
      </div>
      <div className={css.formRowBlock}>
        <div className={css.formText}>
          <span className={css.formLabel}>Model{requiresModel(editingItem.provider) ? '' : ' tùy chọn'}</span>
          <span className={css.formHelp}>
            {editModel
              ? `Đang dùng: ${editModel}`
              : requiresModel(editingItem.provider)
                ? 'Bắt buộc có model với nhà cung cấp này.'
                : 'Để trống để dùng model mặc định của nhà cung cấp.'}
          </span>
        </div>
        <div className={css.modelControls}>
          <span className={css.modelSearch}>
            <span className={css.modelSearchIcon} aria-hidden="true">
              <IconSearchOutline16 size={15} />
            </span>
            <input
              className={css.modelSearchInput}
              value={editModelQuery}
              onChange={(e) => setEditModelQuery(e.target.value)}
              placeholder={editModelSuggestions.length > 0 ? `Tìm trong ${editModelSuggestions.length} models` : (catalogById.get(editingItem.provider)?.model_placeholder ?? '')}
              aria-label="Tìm model"
            />
          </span>
          <span className={css.modelActions}>
            <button
              type="button"
              className={css.modelActionIcon}
              disabled={editFetchBusy}
              onClick={() => void fetchEditLiveModels()}
              aria-label="Lấy danh sách model từ nhà cung cấp"
            >
              <IconRefreshOutline16 size={15} spin={editFetchBusy} />
            </button>
            {editModel && (
              <button
                type="button"
                className={css.modelAction}
                onClick={() => setEditModel('')}
              >
                Xóa
              </button>
            )}
          </span>
        </div>
        {editFetchBusy && (
          <p className={css.formHelp} role="status">Đang truy vấn nhà cung cấp để lấy danh sách model…</p>
        )}
        {editFetchError && <p className={css.error} role="alert">{editFetchError}</p>}
        {editModelSuggestions.length > 0 && (
          <div className={css.modelCard}>
            <div className={css.modelList} role="listbox" aria-label="Danh sách model">
              {editFilteredSuggestions.map((suggestion) => {
                const selected = editModel === suggestion
                return (
                  <button
                    key={suggestion}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={css.modelRow + (selected ? ' ' + css.modelRowSelected : '')}
                    onClick={() => setEditModel(selected ? '' : suggestion)}
                  >
                    <span className={css.modelCheck} aria-hidden="true">
                      {selected && <IconCheckOutline16 size={12} />}
                    </span>
                    <span>{suggestion}</span>
                  </button>
                )
              })}
              {editShowCustomModel && (
                <button
                  type="button"
                  role="option"
                  aria-selected={editModel === editModelQuery.trim()}
                  className={css.modelRow + (editModel === editModelQuery.trim() ? ' ' + css.modelRowSelected : '')}
                  onClick={() => setEditModel(editModel === editModelQuery.trim() ? '' : editModelQuery.trim())}
                >
                  <span className={css.modelCheck} aria-hidden="true">
                    {editModel === editModelQuery.trim() && <IconCheckOutline16 size={12} />}
                  </span>
                  <span>Dùng “{editModelQuery.trim()}”</span>
                </button>
              )}
              {editFilteredSuggestions.length === 0 && !editShowCustomModel && (
                <div className={css.modelEmpty}>Không có model phù hợp</div>
              )}
            </div>
          </div>
        )}
      </div>
      {supportsBaseUrl(editingItem.provider as Provider) && (
        <div className={css.formRow}>
          <div className={css.formText}>
            <span className={css.formLabel}>Base URL</span>
            <span className={css.formHelp}>Địa chỉ API tùy chỉnh của nhà cung cấp.</span>
          </div>
          <input value={editBaseUrl} onChange={(e) => setEditBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" />
        </div>
      )}
      {error && <p className={css.error} role="alert">{error}</p>}
      <div className={css.addFooter + ' ' + css.editFooter}>
        <Button size="sm" variant="ghost" type="button" onClick={() => setEditingId(null)}>Hủy</Button>
        <Button size="sm" type="submit" variant="primary" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
        </Button>
      </div>
    </form>
  ) : null

  return (
    <SettingsSection className={css.root}>
      {editingItem ? (
        <div className={css.subHead}>
          <button
            type="button"
            className={css.backButton}
            aria-label="Quay lại danh sách khóa"
            onClick={() => setEditingId(null)}
          >
            <IconChevronLeftOutline14 size={16} />
          </button>
          <span className={css.breadcrumb}>
            API Keys <span aria-hidden="true">/</span>{' '}
            <span className={css.breadcrumbCurrent}>Chỉnh sửa {providerLabel(editingItem.provider)}</span>
          </span>
        </div>
      ) : formOpen ? (
        <div className={css.subHead}>
          <button
            type="button"
            className={css.backButton}
            aria-label="Quay lại danh sách khóa"
            onClick={() => setShowAddForm(false)}
          >
            <IconChevronLeftOutline14 size={16} />
          </button>
          <span className={css.breadcrumb}>
            API Keys <span aria-hidden="true">/</span>{' '}
            <span className={css.breadcrumbCurrent}>Thêm mới {providerLabel(provider)}</span>
          </span>
        </div>
      ) : (
        <>
          <div className={css.sectionHead}>
            <div>
              <div className={css.sectionTitle}>Khóa của bạn</div>
              <div className={css.sectionMeta}>
                {keys.length} khóa · {providerCount} nhà cung cấp
              </div>
            </div>
          </div>

          {keys.length > 0 && (
            <SettingsCard className={css.listCard} style={{ padding: 0 }}>
              <div className={css.list}>
                {keys.map((item) => (
                  <div className={css.row} key={item.id}>
                    <span className={css.rowIcon} aria-hidden="true">
                      <ProviderIcon provider={item.provider} size={22} />
                    </span>
                    <div className={css.rowMain}>
                      <div className={css.rowTitle}>
                        <strong>{item.label}</strong>
                      </div>
                      <div className={css.rowMeta}>
                        <span className={css.statusDot} data-on={item.is_active ? '' : undefined} aria-hidden="true" />
                        {item.is_active ? 'Đang bật' : 'Đã tắt'} · {providerLabel(item.provider)} · {item.key_hint}
                        {item.default_model ? ` · ${item.default_model}` : ''}
                      </div>
                      {item.base_url && <div className={css.rowUrl}>{item.base_url}</div>}
                    </div>
                    <div className={css.actions}>
                      {/* No tooltips here: inside the transformed settings modal a
                      fixed bubble anchors to the modal box and overflows it,
                      which made the content scrollbar appear on hover. The
                      aria-labels carry the accessible names instead. */}
                      <Switch
                        sm
                        checked={item.is_active}
                        onChange={(active) => toggleActive(item, active)}
                      />
                      <Button size="sm" variant="ghost" type="button" aria-label={`Sửa ${item.label}`} onClick={() => startEdit(item)}>
                        <IconEditOutline16 size={16} />
                      </Button>
                      <Button size="sm" variant="ghost" type="button" className={css.dangerAction} aria-label={`Xóa ${item.label}`} onClick={() => setPendingDeleteId(item.id)}>
                        <IconTrashOutline16 size={16} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </SettingsCard>
          )}

          <div className={css.sectionHead} style={{ marginTop: 24 }}>
            <div className={css.sectionTitle}>Thêm khóa mới</div>
            <span className={css.providerSearchWrap}>
              <span className={css.providerSearchIcon} aria-hidden="true">
                <IconSearchOutline16 size={15} />
              </span>
              <input
                className={css.providerSearch}
                value={providerQuery}
                onChange={(e) => setProviderQuery(e.target.value)}
                placeholder="Tìm nhà cung cấp"
                aria-label="Tìm nhà cung cấp"
              />
            </span>
          </div>
          <div className={css.providerGrid} role="group" aria-label="Nhà cung cấp">
            {visibleProviders.map((option) => (
              <button
                key={option.value}
                type="button"
                className={css.providerTile + (provider === option.value && formOpen ? ' ' + css.providerTileSelected : '')}
                aria-pressed={provider === option.value}
                onClick={() => {
                  pickProvider(option.value)
                  setShowAddForm(true)
                }}
              >
                <ProviderIcon provider={option.value} size={18} />
                <span>{option.label}</span>
                {provider === option.value && formOpen
                  ? <IconCheckOutline16 size={14} className={css.providerCheck} />
                  : <IconPlusOutline16 size={14} className={css.providerPlus} />}
              </button>
            ))}
            {visibleProviders.length === 0 && <div className={css.noProvider}>Không có nhà cung cấp phù hợp</div>}
          </div>

        </>
      )}
      {editingItem ? editForm : formOpen ? addForm : null}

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
